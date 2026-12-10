import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import HelpTask from "./components/HelpTask";
import { RobotAvatar } from "./components/Robot";
import { IconAssistant, IconBell, IconBellOff, IconCheck, IconClose, IconDay, IconSettings, IconWeek } from "./components/icons";
import { api, type Settings, type Task } from "./lib/api";
import { addDays, fmtIn, fromIso, minutesUntil, todayIso, weekStart } from "./lib/dates";
import { audioReady, playSound, unlockAudio } from "./lib/sound";
import { useTasks } from "./lib/store";
import DayPage from "./pages/DayPage";
import SettingsPage from "./pages/SettingsPage";
import WeekPage from "./pages/WeekPage";

type Page = "week" | "day" | "settings";
const NAV: { page: Page | "help"; label: string; Icon: ComponentType<{ size?: number }> }[] = [
  { page: "week", label: "השבוע", Icon: IconWeek },
  { page: "day", label: "לפי שעות", Icon: IconDay },
  { page: "help", label: "HelpTask", Icon: IconAssistant },
  { page: "settings", label: "הגדרות", Icon: IconSettings },
];
const DEFAULTS: Settings = { name: "", sound: "chime", volume: 0.7, remind_before: 0, notifications: true };

function pageFromHash(): Page {
  const v = window.location.hash.replace("#/", "");
  return v === "day" || v === "settings" ? v : "week";
}

/** מפתח התראה: משתנה אם משנים תאריך או שעה, כך שהתראה תישמע שוב בזמן החדש. */
const alertKey = (t: Task) => `${t.id}@${t.date}T${t.time}`;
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

  useEffect(() => {
    api.settings().then(setSettings).catch(() => {});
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
    const check = () => {
      const { tasks, settings: s } = latest.current;
      const fired = loadFired();
      const due = tasks.filter((t) => {
        if (t.done || !t.time || t.date !== todayIso() || fired[alertKey(t)]) return false;
        const m = minutesUntil(t.date, t.time) - s.remind_before;
        return m <= 0 && m > -15; // לא מצלצלים על משהו שעבר לפני יותר מרבע שעה
      });
      if (!due.length) return;
      const now = Date.now();
      due.forEach((t) => { fired[alertKey(t)] = now; });
      // שומרים רק את היומיים האחרונים
      Object.keys(fired).forEach((k) => { if (now - fired[k] > 2 * 86_400_000) delete fired[k]; });
      localStorage.setItem(FIRED, JSON.stringify(fired));
      setAlerts((a) => [...a.filter((x) => !due.some((d) => d.id === x.id)), ...due]);
      playSound(s.sound, s.volume);
      if (s.notifications && typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
        due.forEach((t) => new Notification(`הגיע הזמן: ${t.title}`, { body: `${t.time} · Quick Tasks`, icon: "/favicon.png", tag: alertKey(t) }));
      }
    };
    check();
    const id = window.setInterval(check, 15_000);
    return () => window.clearInterval(id);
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
    // נודניק: עוד 5 דקות. משנים את שעת המשימה, וכך ההתראה תישמע שוב.
    const d = new Date(Date.now() + 5 * 60_000);
    const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    void store.update(t, { time });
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
          {page === "week" && <WeekPage store={store} start={start} setStart={setStart} name={settings.name} openHelp={openHelp} openDay={openDay} />}
          {page === "day" && <DayPage store={store} day={day} setDay={setDay} />}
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

      <HelpTask open={helpOpen} onClose={() => setHelpOpen(false)} draft={helpDraft} store={store} />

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
        {NAV.map(({ page: p, label, Icon }) => {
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
