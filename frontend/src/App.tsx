import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import HelpTask, { type Ask } from "./components/HelpTask";
import { RobotAvatar } from "./components/Robot";
import { IconAssistant, IconBell, IconBellOff, IconCheck, IconClose, IconDay, IconSettings, IconShield, IconStar, IconWeek } from "./components/icons";
import { api, type Proposal, type Settings, type Task } from "./lib/api";
import { addDays, dueAlertKey, fmtIn, fromIso, inShabbat, minutesUntil, snoozeIso, todayIso, weekStart } from "./lib/dates";
import { audioReady, playSound, unlockAudio } from "./lib/sound";
import { useProposals } from "./lib/proposals";
import { useTasks } from "./lib/store";
import DayPage from "./pages/DayPage";
import DecisionsPage from "./pages/DecisionsPage";
import NicePage from "./pages/NicePage";
import SettingsPage from "./pages/SettingsPage";
import WeekPage from "./pages/WeekPage";

type Page = "week" | "day" | "nice" | "decisions" | "settings";
const NAV: { page: Page | "help"; label: string; Icon: ComponentType<{ size?: number }> }[] = [
  { page: "week", label: "השבוע", Icon: IconWeek },
  { page: "day", label: "לפי שעות", Icon: IconDay },
  { page: "nice", label: "משימות נחמדות", Icon: IconStar },
  { page: "help", label: "HelpTask", Icon: IconAssistant },
  { page: "decisions", label: "יומן החלטות", Icon: IconShield },
  { page: "settings", label: "הגדרות", Icon: IconSettings },
];
const DEFAULTS: Settings = { name: "", sound: "chime", volume: 0.7, remind_before: 0, notifications: true, background_alerts: true, shabbat_mode: true, shabbat_start: "15:30", shabbat_end: "21:00" };

function pageFromHash(): Page {
  const v = window.location.hash.replace("#/", "");
  return v === "day" || v === "nice" || v === "decisions" || v === "settings" ? v : "week";
}

const TAB_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
const FIRED = "quick-tasks:fired";
const loadFired = (): Record<string, number> => {
  try { return JSON.parse(localStorage.getItem(FIRED) || "{}"); } catch { return {}; }
};

export default function App() {
  const [page, setPage] = useState<Page>(pageFromHash());
  const [start, setStart] = useState(() => weekStart(new Date()));
  const [day, setDay] = useState(todayIso());
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpDraft, setHelpDraft] = useState("");
  const [alerts, setAlerts] = useState<Task[]>([]);
  const [soundOn, setSoundOn] = useState(false);

  const rangeEnd = useMemo(() => {
    const weekEnd = addDays(start, 6);
    const d = fromIso(day);
    return d > weekEnd ? d : weekEnd;
  }, [start, day]);
  const rangeStart = useMemo(() => { const d = fromIso(day); return d < start ? d : start; }, [start, day]);
  const store = useTasks(rangeStart, rangeEnd);
  const proposals = useProposals(store.reload);
  const waiting = proposals.all.filter((p) => p.status === "pending").length;
  const [ask, setAsk] = useState<Ask | null>(null);
  const [demo, setDemo] = useState(false);
  const revise = (p: Proposal, reason: string) => {
    setHelpDraft(""); setHelpOpen(true);
    setAsk((a) => ({ text: `דחיתי את "${(p.after ?? p.before)?.title}": ${reason}. מה אפשר במקום?`, revises: p.id, n: (a?.n ?? 0) + 1 }));
  };

  useEffect(() => {
    api.settings().then(setSettings).catch(() => {});
    api.health().then((h) => setDemo(Boolean(h.demo))).catch(() => {});
    const onHash = () => { setPage(pageFromHash()); setHelpOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setHelpOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", onHash);
    // דפדפנים מאפשרים צליל רק אחרי לחיצה בעמוד
    const unlock = () => setSoundOn(unlockAudio());
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // ---------- בדיקת התראות: כל 15 שניות ----------
  const latest = useRef({ tasks: store.tasks, settings });
  latest.current = { tasks: store.tasks, settings };
  useEffect(() => {
    let running = false;
    const check = async () => {
      if (running) return;
      running = true;
      try { await ringDue(); } finally { running = false; }
    };
    const ringDue = async () => {
      // מדווחים לשרת שהלשונית פתוחה. כל עוד היא יכולה לצלצל, השרת שותק.
      const ready = audioReady();
      const server = await api.heartbeat(TAB_ID, ready, []).catch(() => ({ background: false, rung: [] as string[] }));
      const { tasks, settings: s } = latest.current;
      if (inShabbat(new Date(), s)) { setAlerts((a) => (a.length ? [] : a)); return; } // גם התראה שנשארה פתוחה נסגרת
      const fired = loadFired();
      const keys = new Map<string, string>();
      const due = tasks.filter((t) => {
        const key = dueAlertKey(t, s.remind_before, fired);
        if (key) keys.set(t.id, key);
        return key !== null;
      });
      if (!due.length) return;
      const now = Date.now();
      keys.forEach((key) => { fired[key] = now; });
      // שומרים רק את היומיים האחרונים
      Object.keys(fired).forEach((k) => { if (now - fired[k] > 2 * 86_400_000) delete fired[k]; });
      localStorage.setItem(FIRED, JSON.stringify(fired));
      setAlerts((a) => [...a.filter((x) => !due.some((d) => d.id === x.id)), ...due]);
      // מצלצלים רק על מה שעוד לא צלצל. לשונית שהדפדפן משתיק משאירה את הצליל לשרת.
      const fresh = due.filter((t) => !server.rung.includes(keys.get(t.id)!));
      if (!fresh.length || (!ready && server.background)) return;
      void api.heartbeat(TAB_ID, ready, fresh.map((t) => keys.get(t.id)!)).catch(() => {});
      playSound(s.sound, s.volume);
      if (s.notifications && typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
        fresh.forEach((t) => new Notification(`הגיע הזמן: ${t.title}`, { body: `${t.time} · Quick Tasks`, icon: "/favicon.png", tag: keys.get(t.id) }));
      }
    };
    void check();
    const id = window.setInterval(() => void check(), 15_000);
    // בסגירת הלשונית השרת מתחיל לצלצל במקומה מיד
    const bye = () => navigator.sendBeacon("/api/heartbeat", new Blob([JSON.stringify({ tab: TAB_ID, ready: false, rung: [] })], { type: "application/json" }));
    window.addEventListener("pagehide", bye);
    return () => { window.clearInterval(id); window.removeEventListener("pagehide", bye); };
  }, []);

  // כותרת הלשונית מהבהבת כשיש התראה פתוחה
  useEffect(() => {
    if (!alerts.length) { document.title = "Quick Tasks"; return; }
    let on = false;
    const id = window.setInterval(() => { on = !on; document.title = on ? `(${alerts.length}) הגיע הזמן!` : "Quick Tasks"; }, 1000);
    return () => { window.clearInterval(id); document.title = "Quick Tasks"; };
  }, [alerts.length]);

  const navigate = (p: Page | "help") => {
    if (p === "help") { setHelpDraft(""); setHelpOpen(true); return; }
    window.location.hash = `#/${p}`;
    setPage(p);
    setHelpOpen(false);
  };
  const openHelp = (draft = "") => { setHelpDraft(draft); setHelpOpen(true); };
  const openDay = (d: string) => { setDay(d); navigate("day"); };
  const snooze = (t: Task) => {
    // נודניק: עוד 5 דקות. שעת המשימה עצמה לא משתנה.
    void store.update(t, { snoozed_until: snoozeIso(5) });
    setAlerts((a) => a.filter((x) => x.id !== t.id));
  };
  const testAlert = () => {
    unlockAudio();
    playSound(settings.sound === "none" ? "chime" : settings.sound, settings.volume);
    setAlerts((a) => [...a, { id: "demo", title: "ככה נראית התראה", date: todayIso(), time: new Date().toTimeString().slice(0, 5), done: false, color: 0, created: "" }]);
  };

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col p-4 md:flex">
        <div className="flex h-full flex-col rounded-(--radius-card) bg-surface p-4 shadow-(--shadow-soft) ring-1 ring-line/60">
          <div className="mb-8 flex items-center gap-3 px-1 pt-1">
            <RobotAvatar size={44} />
            <div>
              <div className="text-lg font-semibold tracking-tight text-ink">Quick Tasks</div>
              <div className="text-xs text-ink-faint">מהיר, פשוט, בזמן</div>
            </div>
          </div>
          <nav className="flex flex-col gap-1">
            {NAV.map(({ page: p, label, Icon }) => {
              const active = p === "help" ? helpOpen : page === p && !helpOpen;
              return (
                <button key={p} onClick={() => navigate(p)} aria-current={active ? "page" : undefined}
                  className={`group flex items-center gap-3 rounded-(--radius-control) px-3 py-2.5 text-start text-sm font-medium transition duration-200 ${
                    active ? "bg-turquoise-soft text-teal-deep" : "text-ink-soft hover:bg-cream hover:text-ink"}`}>
                  <span className={`transition ${active ? "text-teal" : "text-ink-faint group-hover:text-teal"}`}><Icon size={20} /></span>
                  {label}
                  {p === "decisions" && waiting > 0 && <span className="ms-auto rounded-full bg-sand px-2 text-xs text-white" title="ממתינות להחלטה">{waiting}</span>}
                </button>
              );
            })}
          </nav>
          <div className="mt-auto">
            <button
              onClick={() => { setSoundOn(unlockAudio()); if (!soundOn) playSound("pop", settings.volume); }}
              className={`flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-xs font-medium transition ${
                soundOn || audioReady() ? "bg-success-soft text-success" : "bg-sand-soft text-warning ring-1 ring-sand"}`}
            >
              {soundOn || audioReady() ? <IconBell size={16} /> : <IconBellOff size={16} />}
              {soundOn || audioReady() ? "הצלילים פעילים" : "לחיצה כאן מפעילה צלילים"}
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-8 md:ps-4">
          {page === "week" && <WeekPage store={store} start={start} setStart={setStart} settings={settings} openHelp={openHelp} openDay={openDay} />}
          {page === "day" && <DayPage store={store} day={day} setDay={setDay} />}
          {page === "nice" && <NicePage />}
          {page === "decisions" && <DecisionsPage store={proposals} onRevise={revise} />}
          {page === "settings" && (
            <SettingsPage settings={settings} testAlert={testAlert}
              save={async (s) => { setSettings(s); await api.saveSettings(s).catch(() => {}); }} />
          )}
        </main>
      </div>

      {/* כפתור HelpTask צף */}
      {!helpOpen && (
        <button onClick={() => openHelp()} aria-label="HelpTask"
          className="fixed bottom-6 end-5 z-20 hidden rounded-full md:block shadow-(--shadow-lift) transition hover:-translate-y-0.5 md:bottom-6">
          <span className="float-soft block"><RobotAvatar size={58} /></span>
        </button>
      )}

      <HelpTask open={helpOpen} onClose={() => setHelpOpen(false)} draft={helpDraft} proposals={proposals} ask={ask} onRevise={revise} openLog={() => navigate("decisions")} demo={demo} />

      {/* ---------- התראות ---------- */}
      <div className="fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4">
        {alerts.map((t) => (
          <div key={t.id} role="alert" className="pop-in flex w-full max-w-md items-center gap-3 rounded-(--radius-card) bg-surface p-4 shadow-(--shadow-lift) ring-2 ring-turquoise">
            <span className="relative">
              <RobotAvatar size={48} />
              <span className="ring-bell absolute -top-1 -end-1 flex h-6 w-6 items-center justify-center rounded-full bg-sand text-white"><IconBell size={14} /></span>
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-teal">
                {t.time && minutesUntil(t.date, t.time) > 0 ? `תזכורת · ${fmtIn(minutesUntil(t.date, t.time))}` : "הגיע הזמן!"}
              </div>
              <div className="truncate font-semibold text-ink">{t.title}</div>
              <div className="text-xs text-ink-faint" dir="ltr">{t.time}</div>
            </div>
            <div className="flex flex-col gap-1">
              {t.id !== "demo" && (
                <button className="btn-primary !px-3 !py-1.5 text-xs" onClick={() => { void store.update(t, { done: true }); setAlerts((a) => a.filter((x) => x.id !== t.id)); }}>
                  <IconCheck size={14} />בוצע
                </button>
              )}
              {t.id !== "demo" && <button className="btn-soft !px-3 !py-1.5 text-xs" onClick={() => snooze(t)}>עוד 5 דק'</button>}
            </div>
            <button onClick={() => setAlerts((a) => a.filter((x) => x.id !== t.id))} className="self-start rounded-full p-1 text-ink-faint hover:bg-cream" aria-label="סגירה">
              <IconClose size={16} />
            </button>
          </div>
        ))}
      </div>

      {/* ניווט תחתון במסך צר */}
      <nav className="fixed inset-x-3 bottom-3 z-20 flex justify-around rounded-(--radius-card) bg-surface/95 p-1.5 shadow-(--shadow-lift) ring-1 ring-line/60 backdrop-blur md:hidden">
        {NAV.filter((n) => n.page !== "decisions").map(({ page: p, label, Icon }) => {
          const active = p === "help" ? helpOpen : page === p && !helpOpen;
          return (
            <button key={p} onClick={() => navigate(p)} aria-current={active ? "page" : undefined}
              className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[0.65rem] font-medium transition ${
                active ? "bg-turquoise-soft text-teal-deep" : "text-ink-faint"}`}>
              <Icon size={20} />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
