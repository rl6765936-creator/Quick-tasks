// חלון שיעורי בית: כותבים מה נתנו היום, והמשימה נכנסת באדום ליום שלפני השיעור הבא.
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { Settings } from "../lib/api";
import { DAY_NAMES, fmtDayMonth, fromIso, homeworkDay, lessonDays, todayIso } from "../lib/dates";
import { playSound } from "../lib/sound";
import type { Store } from "../lib/store";
import { RobotAvatar } from "./Robot";
import { IconBook, IconCheck, IconClose, IconPlus, IconTrash } from "./icons";

interface Row { key: number; text: string; lesson: string }
interface Saved { text: string; target: string }

const dayLabel = (isoDate: string) => { const d = fromIso(isoDate); return `יום ${DAY_NAMES[d.getDay()]}, ${fmtDayMonth(d)}`; };

export default function HomeworkDialog({ day, store, settings, onClose }: {
  day: string; store: Store; settings: Settings; onClose: () => void;
}) {
  const today = todayIso();
  const lessons = lessonDays(day, today, settings.shabbat_mode);
  const weekday = fromIso(day).getDay();
  const newRow = (key: number): Row => ({ key, text: "", lesson: lessons.standard });
  const [rows, setRows] = useState<Row[]>(() => [newRow(0)]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const filled = rows.filter((r) => r.text.trim());
  // לחיצה בחוץ או Escape סוגרות רק כשאין טקסט שעלול ללכת לאיבוד
  const softClose = () => { if (!filled.length && !busy) onClose(); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") softClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const patch = (key: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const addRow = () => setRows((rs) => [...rs, newRow(Math.max(-1, ...rs.map((r) => r.key)) + 1)]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!filled.length || busy) return;
    setBusy(true); setErr(null);
    const done: Saved[] = [];
    const failed: Row[] = [];
    for (const r of filled) {
      const target = homeworkDay(r.lesson, today, settings.shabbat_mode);
      const ok = await store.add(target, `שיעורי בית: ${r.text.trim()}`, null, { important: true, homework_for: r.lesson });
      if (ok) done.push({ text: r.text.trim(), target }); else failed.push(r);
    }
    setBusy(false);
    setSaved((s) => [...s, ...done]);
    setRows(failed);
    if (failed.length) setErr("מה שנשאר כאן לא נשמר. אפשר לנסות שוב.");
    else playSound("pop", 0.4);
  };

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div onClick={softClose} className="absolute inset-0 bg-charcoal/20 backdrop-blur-[2px]" />
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-label="שיעורי בית"
        className="pop-in relative flex max-h-[90vh] w-full max-w-lg flex-col rounded-(--radius-card) bg-canvas shadow-(--shadow-lift)">
        <header className="flex items-center gap-3 rounded-t-(--radius-card) border-b border-line bg-surface px-5 py-4">
          <RobotAvatar size={42} />
          <div className="flex-1">
            <div className="font-semibold text-ink">שיעורי בית</div>
            <div className="text-xs text-ink-faint">מה נתנו ב{dayLabel(day)}?</div>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-ink-soft hover:bg-cream" aria-label="סגירה"><IconClose size={20} /></button>
        </header>

        <div className="flex flex-col gap-3 overflow-y-auto p-5">
          {saved.length > 0 && (
            <ul className="fade-in flex flex-col gap-1.5" role="status">
              {saved.map((s, i) => (
                <li key={i} className="flex items-start gap-2 rounded-2xl bg-mint-soft px-3 py-2 text-sm ring-1 ring-mint">
                  <IconCheck size={16} className="mt-0.5 shrink-0 text-success" />
                  <span className="min-w-0 break-words text-ink"><b className="font-medium">{s.text}</b> נכנס ל{dayLabel(s.target)}</span>
                </li>
              ))}
            </ul>
          )}
          {rows.map((r) => (
            <div key={r.key} className="fade-in flex flex-col gap-2 rounded-2xl bg-surface p-3 ring-1 ring-line">
              <div className="flex items-center gap-1.5">
                <input autoFocus className="input" value={r.text} maxLength={180} placeholder="מקצוע ומה צריך, למשל: חשבון עמ' 12" aria-label="שיעורי בית"
                  onChange={(e) => patch(r.key, { text: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (r.text.trim() && r === rows[rows.length - 1]) addRow(); } }} />
                {rows.length > 1 && (
                  <button type="button" aria-label="הסרת השורה" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                    className="shrink-0 rounded-full p-1.5 text-ink-faint transition hover:bg-danger-soft hover:text-danger"><IconTrash size={16} /></button>
                )}
              </div>
              <label className="flex items-center gap-2 text-xs text-ink-soft">
                <span className="shrink-0">השיעור הבא</span>
                <select className="input !py-1.5 !text-xs" value={r.lesson} onChange={(e) => patch(r.key, { lesson: e.target.value })}>
                  {lessons.options.map((o) => (
                    <option key={o} value={o}>{o === lessons.standard && fromIso(o).getDay() === weekday ? `אותו יום בשבוע הבא · ${dayLabel(o)}` : dayLabel(o)}</option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-ink-faint">יופיע באדום ב<span className="font-medium text-must">{dayLabel(homeworkDay(r.lesson, today, settings.shabbat_mode))}</span></p>
            </div>
          ))}
          {err && <div className="rounded-2xl bg-danger-soft px-4 py-2.5 text-sm text-danger">{err}</div>}
          <button type="button" onClick={addRow} className="btn-soft self-start !py-1.5 text-xs"><IconPlus size={14} />עוד מקצוע</button>
        </div>

        <footer className="flex justify-end gap-2 rounded-b-(--radius-card) border-t border-line bg-surface p-3">
          <button type="button" className="btn-ghost" onClick={onClose}>{saved.length && !filled.length ? "סיימתי" : "ביטול"}</button>
          <button type="submit" className="btn-primary" disabled={!filled.length || busy}><IconBook size={16} />שמירה</button>
        </footer>
      </form>
    </div>,
    document.body,
  );
}
