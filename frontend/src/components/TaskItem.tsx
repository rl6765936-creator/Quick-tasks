// שורת משימה, ושדה "הוספה מהירה". משותפים לתצוגת השבוע ולתצוגה לפי שעות.
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Task } from "../lib/api";
import { DAY_NAMES, addDays, fromIso, iso, minutesUntil, parseQuick, todayIso } from "../lib/dates";
import { playSound } from "../lib/sound";
import type { Store } from "../lib/store";
import { IconBell, IconCalendar, IconCheck, IconClose, IconClock, IconFlag, IconPlus, IconTrash } from "./icons";
import { colorOf } from "./ui";

export function TaskItem({ task, store, compact = false, dateless = false, onMove }: {
  task: Task; store: Store; compact?: boolean; dateless?: boolean; onMove?: (date: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [editTime, setEditTime] = useState(false);
  const [moving, setMoving] = useState(false);
  const [moveDate, setMoveDate] = useState("");
  const tomorrow = addDays(new Date(), 1);
  const late = !task.done && task.time !== null && task.date === todayIso() && minutesUntil(task.date, task.time) < 0;
  const past = !dateless && !task.done && task.date < todayIso();

  const toggle = () => {
    if (!task.done) playSound("pop", 0.4);
    void store.update(task, { done: !task.done });
  };
  const saveTitle = async () => {
    setEditing(false);
    const t = title.trim();
    if (!t || t === task.title) setTitle(task.title);
    else if (!(await store.update(task, { title: t }))) setTitle(task.title);
  };

  return (
    <li
      draggable={!editing && !editTime && !dateless}
      onDragStart={(e) => { e.dataTransfer.setData("text/task-id", task.id); e.dataTransfer.effectAllowed = "move"; }}
      className={`group pop-in relative flex flex-wrap items-center gap-2 rounded-2xl px-2 py-1.5 transition duration-200 hover:bg-cream ${
        task.done ? "opacity-70" : ""
      } ${late || past ? "bg-sand-soft/70" : ""}`}
    >
      <span className="h-6 w-1 shrink-0 rounded-full" style={{ background: task.important ? "var(--color-must)" : colorOf(task.color) }} aria-hidden />
      <button
        onClick={toggle}
        aria-label={task.done ? "סמן כלא בוצע" : "סמן כבוצע"}
        className={`flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full ring-2 transition ${
          task.done ? "bg-teal text-white ring-teal" : "bg-surface text-transparent ring-line hover:ring-accent"
        }`}
      >
        {task.done && <IconCheck size={13} className="check-pop" strokeWidth={3} />}
      </button>

      <div className="min-w-0 flex-1">
        {editing ? (
          <input
            autoFocus
            className="input !px-2 !py-1"
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => void saveTitle()}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setTitle(task.title); setEditing(false); } }}
          />
        ) : (
          <button
            onClick={() => setEditing(true)}
            title={dateless ? "לחיצה לעריכה" : "לחיצה לעריכה · גרירה ליום אחר"}
            className={`block w-full break-words text-start text-sm leading-5 ${
              task.done ? "text-ink-soft line-through decoration-ink-faint/50" : task.important ? "text-must" : "text-ink"
            } ${task.important && !task.done ? "font-bold" : compact ? "" : "font-medium"}`}
          >
            {task.title}
            {task.homework_for && !task.done && (
              <span className="ms-1.5 inline-block rounded-full bg-danger-soft px-1.5 py-px align-middle text-[0.65rem] font-medium text-must">
                {lessonLabel(task.homework_for)}
              </span>
            )}
            {task.moved_from && !task.done && (
              <span title={`הועברה אוטומטית מ-${task.moved_from}`} className="ms-1.5 rounded-full bg-sand-soft px-1.5 py-px align-middle text-[0.65rem] font-medium text-warning">
                {movedLabel(task.moved_from)}
              </span>
            )}
          </button>
        )}
      </div>

      <button
        onClick={() => void store.update(task, { important: !task.important })}
        aria-label="משימת חובה"
        aria-pressed={Boolean(task.important)}
        title={task.important ? "ביטול הסימון האדום" : "לסמן באדום: חובה"}
        className={`shrink-0 rounded-full p-1 transition hover:bg-danger-soft hover:text-must ${
          task.important ? "text-must" : "hidden text-ink-faint group-hover:inline-flex focus:inline-flex"}`}
      >
        <IconFlag size={15} fill={task.important ? "currentColor" : "none"} />
      </button>
      {onMove && !task.done && (
        <button onClick={() => setMoving(!moving)} aria-expanded={moving} aria-label="העברה ליום" title="להעביר ליום בלוח"
          className="shrink-0 rounded-full p-1 text-teal transition hover:bg-turquoise-soft"><IconCalendar size={16} /></button>
      )}
      {dateless ? null : editTime ? (
        <input
          type="time"
          autoFocus
          defaultValue={task.time ?? ""}
          className="input !w-28 !px-2 !py-1"
          onBlur={(e) => {
            setEditTime(false);
            const v = e.target.value;
            if (v !== (task.time ?? "")) void store.update(task, v ? { time: v } : { clear_time: true });
          }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") (e.target as HTMLInputElement).blur(); }}
        />
      ) : task.time ? (
        <button
          onClick={() => setEditTime(true)}
          title="שינוי שעה"
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
            late ? "bg-warning-soft text-warning" : task.done ? "bg-cream text-ink-faint" : "bg-turquoise-soft text-teal-deep"
          }`}
        >
          <IconBell size={12} />
          <span dir="ltr">{task.time}</span>
        </button>
      ) : (
        <button
          onClick={() => setEditTime(true)}
          title="הוספת שעה וצליל"
          className="hidden shrink-0 rounded-full p-1 text-ink-faint transition hover:bg-turquoise-soft hover:text-teal group-hover:inline-flex focus:inline-flex"
        >
          <IconClock size={15} />
        </button>
      )}
      <button
        onClick={() => void store.remove(task)}
        aria-label="מחיקה"
        className="hidden shrink-0 rounded-full p-1 text-ink-faint transition hover:bg-danger-soft hover:text-danger group-hover:inline-flex focus:inline-flex"
      >
        <IconTrash size={15} />
      </button>
      {onMove && moving && (
        <div className="fade-in flex w-full flex-wrap items-center gap-1.5 pb-1 ps-9">
          <button className="btn-soft !px-3 !py-1.5 text-xs" onClick={() => onMove(todayIso())}>היום</button>
          {tomorrow.getDay() !== 6 && <button className="btn-soft !px-3 !py-1.5 text-xs" onClick={() => onMove(iso(tomorrow))}>מחר</button>}
          <input type="date" aria-label="יום אחר" className="input !w-36 !px-2 !py-1 !text-xs" value={moveDate} min={todayIso()} onChange={(e) => setMoveDate(e.target.value)} />
          <button className="btn-primary !px-3 !py-1.5 text-xs" disabled={moveDate < todayIso()} onClick={() => onMove(moveDate)}>העברה</button>
          <button className="rounded-full p-1 text-ink-faint hover:bg-cream-deep" aria-label="ביטול העברה" onClick={() => setMoving(false)}><IconClose size={14} /></button>
        </div>
      )}
    </li>
  );
}

function lessonLabel(lesson: string) {
  const days = Math.round((fromIso(lesson).getTime() - fromIso(todayIso()).getTime()) / 86_400_000);
  if (days === 0) return "השיעור היום";
  if (days === 1) return "השיעור מחר";
  return days < 0 ? "השיעור כבר היה" : `לשיעור ביום ${DAY_NAMES[fromIso(lesson).getDay()]}`;
}

function movedLabel(from: string) {
  const days = Math.round((fromIso(todayIso()).getTime() - fromIso(from).getTime()) / 86_400_000);
  return days <= 1 ? "מאתמול" : `עברה ${days} ימים`;
}

/** שדה הוספה: כותבים ולוחצים Enter. שעה בטקסט ("14:30 ...") או בשעון הקטן. */
export function QuickAdd({ date, store, presetTime = null, placeholder, autoFocus = false, dateless = false, onDone }: {
  date: string; store: Store; presetTime?: string | null; placeholder?: string; autoFocus?: boolean; dateless?: boolean; onDone?: () => void;
}) {
  const [text, setText] = useState("");
  const [time, setTime] = useState(presetTime ?? "");
  const [showTime, setShowTime] = useState(Boolean(presetTime));
  const [important, setImportant] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { setTime(presetTime ?? ""); setShowTime(Boolean(presetTime)); }, [presetTime]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = dateless ? { title: text.trim(), time: null } : parseQuick(text);
    if (!parsed.title) return;
    const before = { text, time, showTime, important };
    setText(""); setImportant(false);
    if (!presetTime) { setTime(""); setShowTime(false); }
    ref.current?.focus();
    if (await store.add(date, parsed.title, parsed.time ?? (time || null), { important })) { onDone?.(); return; }
    // לא נשמר: מחזירים את מה שנכתב, אלא אם כבר התחילו לכתוב משהו חדש
    setText((cur) => cur || before.text);
    setImportant(before.important);
    if (!presetTime) { setTime(before.time); setShowTime(before.showTime); }
  };

  return (
    <form onSubmit={submit} className="flex items-center gap-1.5">
      <div className="relative min-w-0 flex-1">
        <span className="pointer-events-none absolute inset-y-0 start-2.5 flex items-center text-teal"><IconPlus size={16} /></span>
        <input
          ref={ref}
          autoFocus={autoFocus}
          maxLength={200}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Escape") { setText(""); onDone?.(); } }}
          placeholder={placeholder ?? "משימה חדשה…"}
          className={`input !rounded-xl !bg-cream/60 !py-2 !ps-8 !pe-9 focus:!bg-surface ${important ? "!font-bold !text-must" : ""}`}
        />
        <button
          type="button" onClick={() => { setImportant(!important); ref.current?.focus(); }}
          aria-label="משימת חובה" aria-pressed={important} title={important ? "ביטול הסימון האדום" : "לצבוע באדום: חובה"}
          className={`absolute inset-y-0 end-1.5 my-auto h-7 rounded-full px-1.5 transition hover:bg-danger-soft hover:text-must ${important ? "text-must" : "text-ink-faint"}`}
        >
          <IconFlag size={15} fill={important ? "currentColor" : "none"} />
        </button>
      </div>
      {dateless ? null : showTime ? (
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="input !w-[6.5rem] !rounded-xl !px-2 !py-2" aria-label="שעה" />
      ) : (
        <button type="button" onClick={() => setShowTime(true)} title="להוסיף שעה (עם צליל)" className="btn-ghost !rounded-xl !px-2.5 !py-2 text-ink-soft">
          <IconClock size={16} />
        </button>
      )}
    </form>
  );
}
