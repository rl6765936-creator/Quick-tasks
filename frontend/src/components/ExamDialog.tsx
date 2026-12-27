// חלון מבחן: בוחרים תאריך וכמה ימי חזרה, והימים שלפני המבחן מתמלאים לבד.
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { Settings } from "../lib/api";
import { DAY_NAMES, addDays, fmtDayMonth, fromIso, iso, reviewDays, todayIso } from "../lib/dates";
import { playSound } from "../lib/sound";
import type { Store } from "../lib/store";
import { RobotAvatar } from "./Robot";
import { IconCalendar, IconCheck, IconClose } from "./icons";

const label = (d: string) => `יום ${DAY_NAMES[fromIso(d).getDay()]}, ${fmtDayMonth(fromIso(d))}`;

export default function ExamDialog({ store, settings, onClose }: { store: Store; settings: Settings; onClose: () => void }) {
  const today = todayIso();
  const [subject, setSubject] = useState("");
  const [date, setDate] = useState("");
  const [count, setCount] = useState("3");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // מה שעוד לא נשמר מניסיון קודם שנכשל באמצע, כדי שניסיון חוזר לא יכפיל משימות
  const [pending, setPending] = useState<{ date: string; title: string; important: boolean }[] | null>(null);
  const [saved, setSaved] = useState(false);

  const onShabbat = settings.shabbat_mode && date !== "" && fromIso(date).getDay() === 6;
  const valid = date > today && !onShabbat;
  const wanted = Math.max(0, Math.min(30, Math.floor(Number(count) || 0)));
  const days = valid ? reviewDays(date, wanted, today, settings.shabbat_mode) : [];

  const softClose = () => { if (!busy && (saved || (!subject.trim() && !pending))) onClose(); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") softClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = subject.trim();
    if (!name || !valid || busy) return;
    setBusy(true); setErr(null);
    const color = Math.floor(Math.random() * 8);
    const items = pending ?? [
      ...days.map((d, i) => ({ date: d, title: `חזרה למבחן: ${name} (${i + 1} מתוך ${days.length})`, important: false })),
      { date, title: `מבחן: ${name}`, important: true },
    ];
    const failed = [];
    for (const it of items) if (!(await store.add(it.date, it.title, null, { important: it.important, color }))) failed.push(it);
    setBusy(false);
    if (failed.length) { setPending(failed); setErr("חלק מהמשימות לא נשמרו. לחיצה על שמירה תנסה שוב רק אותן."); return; }
    setPending(null); setSaved(true); playSound("pop", 0.4);
  };

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div onClick={softClose} className="absolute inset-0 bg-charcoal/20 backdrop-blur-[2px]" />
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-label="מבחן חדש"
        className="pop-in relative flex max-h-[90vh] w-full max-w-lg flex-col rounded-(--radius-card) bg-canvas shadow-(--shadow-lift)">
        <header className="flex items-center gap-3 rounded-t-(--radius-card) border-b border-line bg-surface px-5 py-4">
          <RobotAvatar size={42} />
          <div className="flex-1">
            <div className="font-semibold text-ink">מבחן חדש</div>
            <div className="text-xs text-ink-faint">ימי החזרה נכנסים ללוח לבד</div>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-ink-soft hover:bg-cream" aria-label="סגירה"><IconClose size={20} /></button>
        </header>

        <fieldset disabled={busy || pending !== null || saved} className="flex flex-col gap-4 overflow-y-auto p-5">
          <label className="flex flex-col gap-1.5 text-xs text-ink-soft">באיזה מקצוע?
            <input autoFocus className="input" value={subject} maxLength={150} placeholder="למשל: היסטוריה, פרקים 1-3" onChange={(e) => setSubject(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs text-ink-soft">מתי המבחן?
              <input type="date" className="input" value={date} min={iso(addDays(fromIso(today), 1))} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-ink-soft">כמה ימי חזרה?
              <input type="number" className="input" value={count} min={0} max={30} onChange={(e) => setCount(e.target.value)} />
            </label>
          </div>
          {date && !valid && <p className="rounded-2xl bg-danger-soft px-4 py-2.5 text-sm text-danger">{onShabbat ? "התאריך הזה הוא שבת. בחרי יום אחר." : "צריך לבחור תאריך ממחר והלאה."}</p>}
          {valid && (
            <div className={`fade-in rounded-2xl p-3 text-sm ring-1 ${saved ? "bg-mint-soft ring-mint" : "bg-surface ring-line"}`} role="status">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-soft">{saved && <IconCheck size={15} className="text-success" />}{saved ? "נכנס ללוח. בהצלחה!" : "מה ייכנס ללוח"}</div>
              <ol className="flex flex-col gap-1 text-ink">
                {days.map((d, i) => <li key={d}>{label(d)} · חזרה {i + 1} מתוך {days.length}</li>)}
                <li className="font-bold text-must">{label(date)} · המבחן</li>
              </ol>
              {days.length < wanted && <p className="mt-2 text-xs text-warning">נשארו רק {days.length} ימים פנויים לחזרה עד המבחן.</p>}
            </div>
          )}
        </fieldset>
        {err && <div className="mx-5 mb-4 rounded-2xl bg-danger-soft px-4 py-2.5 text-sm text-danger">{err}</div>}

        <footer className="flex justify-end gap-2 rounded-b-(--radius-card) border-t border-line bg-surface p-3">
          <button type="button" className="btn-ghost" onClick={onClose}>{saved ? "סיימתי" : "ביטול"}</button>
          {!saved && <button type="submit" className="btn-primary" disabled={!subject.trim() || !valid || busy}><IconCalendar size={16} />שמירה</button>}
        </footer>
      </form>
    </div>,
    document.body,
  );
}
