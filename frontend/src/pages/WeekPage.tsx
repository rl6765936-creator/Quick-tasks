// תצוגת השבוע: כרטיס לכל יום. כותבים משימה בכרטיס של היום ולוחצים Enter. שעה = צליל.
import { useEffect, useRef, useState } from "react";
import officeScene from "../assets/robot/robot-office.webp";
import ExamDialog from "../components/ExamDialog";
import HomeworkDialog from "../components/HomeworkDialog";
import { RobotAvatar } from "../components/Robot";
import { QuickAdd, TaskItem } from "../components/TaskItem";
import { IconArrow, IconBell, IconBook, IconCalendar, IconCheck, IconChevron, IconSparkle } from "../components/icons";
import { Chip, ErrorBox, ProgressRing } from "../components/ui";
import type { Settings, Task } from "../lib/api";
import {
  DAY_NAMES, addDays, atTime, fmtDayMonth, fmtIn, hebrewDate, hebrewDay, inShabbat, iso, minutesUntil, todayIso,
} from "../lib/dates";
import { byTime, type Store } from "../lib/store";

function greeting(now = new Date()) {
  const h = now.getHours();
  if (h >= 5 && h < 12) return "בוקר טוב";
  if (h >= 12 && h < 17) return "צהריים טובים";
  if (h >= 17 && h < 22) return "ערב טוב";
  return "לילה טוב";
}

export function nextAlert(tasks: Task[], settings: Settings) {
  return tasks
    .filter((t) => !t.done && t.time && minutesUntil(t.date, t.time) >= 0 && !inShabbat(atTime(t.date, t.time), settings))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
}

export default function WeekPage({ store, start, setStart, settings, openHelp, openDay }: {
  store: Store; start: Date; setStart: (d: Date) => void; settings: Settings;
  openHelp: (draft?: string) => void; openDay: (date: string) => void;
}) {
  const { name } = settings;
  const today = todayIso();
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const weekIsos = days.map(iso);
  const inWeek = store.tasks.filter((t) => t.date >= weekIsos[0] && t.date <= weekIsos[6]);
  const done = inWeek.filter((t) => t.done).length;
  const todayTasks = store.tasks.filter((t) => t.date === today);
  const todayLeft = todayTasks.filter((t) => !t.done).length;
  const next = nextAlert(store.tasks, settings);
  const isThisWeek = weekIsos.includes(today);
  const [homework, setHomework] = useState<string | null>(null);
  const [exam, setExam] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 30_000); return () => clearInterval(id); }, []);

  const todayRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.innerWidth < 768) todayRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, []);

  const summary =
    todayTasks.length === 0 ? "היום עוד ריק. כותבים משימה בכרטיס של היום, וזהו."
      : todayLeft === 0 ? "כל המשימות של היום בוצעו. כל הכבוד!"
        : `נשארו להיום ${todayLeft} מתוך ${todayTasks.length} משימות.`;

  return (
    <div className="flex flex-col gap-6">
      {/* ---------- פתיחה ---------- */}
      <section className="fade-in relative overflow-hidden rounded-[2rem] bg-[#f4eae0] shadow-(--shadow-soft) ring-1 ring-line/60">
        <div className="relative h-36 sm:h-44 lg:absolute lg:inset-y-0 lg:end-0 lg:h-auto lg:w-[46%]">
          <img src={officeScene} alt="" className="h-full w-full object-cover object-[58%_38%]" draggable={false} />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-[#f4eae0] to-transparent lg:hidden" />
          <div className="absolute inset-y-0 start-0 hidden w-48 bg-linear-to-l from-[#f4eae0] to-transparent lg:block" />
        </div>
        <div className="relative z-10 flex flex-col gap-5 p-6 md:p-8 lg:max-w-[58%] lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink-soft">{fmtDayMonth(new Date())} · {hebrewDate(new Date())}</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink md:text-4xl">
              {greeting()}{name ? `, ${name}` : ""}
            </h1>
            <div className="mt-4 max-w-md rounded-2xl rounded-ss-md bg-surface px-4 py-3 text-[0.95rem] leading-7 text-ink shadow-(--shadow-soft) ring-1 ring-line/60">
              {summary}
              {next && (
                <div className="mt-1 flex items-center gap-1.5 text-sm text-ink-soft">
                  <IconBell size={15} className="text-teal" />
                  הצליל הבא: <span className="font-medium text-ink">{next.title}</span>
                  <span dir="ltr">{next.time}</span>
                  <Chip tone="brand">{fmtIn(minutesUntil(next.date, next.time!))}</Chip>
                </div>
              )}
            </div>
            <button className="btn-primary mt-4" onClick={() => openHelp()}>
              לתכנן עם HelpTask
              <IconArrow size={16} />
            </button>
          </div>
          <div className="flex items-center gap-3 self-start rounded-2xl bg-surface/80 p-3 ring-1 ring-line/60 backdrop-blur lg:self-center">
            <ProgressRing value={inWeek.length ? done / inWeek.length : 0} size={84} stroke={9}>
              <span className="text-xl font-semibold text-ink">{inWeek.length ? Math.round((done / inWeek.length) * 100) : 0}%</span>
            </ProgressRing>
            <div className="text-xs leading-5 text-ink-soft">
              <div className="text-sm font-semibold text-ink">השבוע</div>
              <div><span className="font-semibold text-teal">{done}</span> בוצעו</div>
              <div><span className="font-semibold text-ink">{inWeek.length - done}</span> נשארו</div>
            </div>
          </div>
        </div>
      </section>

      {store.error && <ErrorBox message={store.error} onRetry={() => void store.reload()} />}

      {/* ---------- ניווט שבועות ---------- */}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-ghost !px-2.5" onClick={() => setStart(addDays(start, -7))} aria-label="השבוע הקודם">
          <IconChevron size={18} />
        </button>
        <h2 className="min-w-40 text-center text-lg font-semibold text-ink">
          {isThisWeek ? "השבוע" : `${fmtDayMonth(days[0])} – ${fmtDayMonth(days[6])}`}
          <span className="block text-xs font-normal text-ink-faint">{hebrewDate(days[0], false)} – {hebrewDate(days[6])}</span>
        </h2>
        <button className="btn-ghost !px-2.5" onClick={() => setStart(addDays(start, 7))} aria-label="השבוע הבא">
          <IconChevron size={18} className="rotate-180" />
        </button>
        {!isThisWeek && (
          <button className="btn-soft !py-2" onClick={() => setStart(addDays(new Date(), -new Date().getDay()))}>חזרה להיום</button>
        )}
        <button className="btn-soft !py-2" onClick={() => setExam(true)}><IconCalendar size={16} />מבחן חדש</button>
        <p className="ms-auto hidden text-xs text-ink-faint md:block">טיפ: אפשר לכתוב שעה בתוך המשימה, למשל "16:30 להתקשר לסבא". גוררים משימה כדי להעביר יום.</p>
      </div>

      {/* ---------- כרטיס לכל יום ---------- */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {days.map((d, i) => (
          <DayCard
            key={weekIsos[i]}
            ref={weekIsos[i] === today ? todayRef : undefined}
            date={d}
            tasks={store.tasks.filter((t) => t.date === weekIsos[i]).sort(byTime)}
            store={store}
            openDay={openDay}
            openHomework={setHomework}
          />
        ))}
        <section className="fade-in flex flex-col justify-between gap-4 rounded-(--radius-card) bg-mint-soft p-5 ring-1 ring-mint">
          <div className="flex items-start gap-3">
            <RobotAvatar size={44} />
            <div className="text-sm leading-6 text-ink">
              <div className="font-semibold">צריכים עזרה בסידור?</div>
              <p className="text-ink-soft">HelpTask יכול לפזר משימות על השבוע ולהציע שעות. שום דבר לא נכנס ללוח בלי אישור.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {["תסדר לי את מחר", "יש לי מבחן ביום חמישי, תעזור לי להתכונן", "מה הכי דחוף השבוע?"].map((s) => (
              <button key={s} onClick={() => openHelp(s)} className="rounded-full bg-surface px-3 py-1.5 text-xs font-medium text-teal-deep ring-1 ring-line transition hover:bg-turquoise-soft">
                <IconSparkle size={12} className="me-1 inline" />{s}
              </button>
            ))}
          </div>
        </section>
      </div>
      {exam && <ExamDialog store={store} settings={settings} onClose={() => setExam(false)} />}
      {homework && <HomeworkDialog day={homework} store={store} settings={settings} onClose={() => setHomework(null)} />}
    </div>
  );
}

function DayCard({ date, tasks, store, openDay, openHomework, ref }: {
  date: Date; tasks: Task[]; store: Store; openDay: (date: string) => void; openHomework: (date: string) => void; ref?: React.Ref<HTMLDivElement>;
}) {
  const d = iso(date);
  const today = todayIso();
  const isToday = d === today;
  const isPast = d < today;
  const isShabbat = date.getDay() === 6;
  const done = tasks.filter((t) => t.done).length;
  const [over, setOver] = useState(false);

  return (
    <section
      ref={ref}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault(); setOver(false);
        const id = e.dataTransfer.getData("text/task-id");
        const t = store.tasks.find((x) => x.id === id);
        if (t && t.date !== d) void store.update(t, { date: d });
      }}
      className={`card fade-in flex min-h-56 scroll-mt-4 flex-col !p-4 transition duration-200 ${
        isToday ? "!ring-2 !ring-turquoise shadow-(--shadow-lift)" : ""
      } ${isShabbat ? "!bg-sand-soft/60" : ""} ${isPast && !isToday ? "opacity-80" : ""} ${over ? "!ring-2 !ring-accent bg-turquoise-soft/40" : ""}`}
    >
      <header className="mb-2 flex items-center justify-between gap-2 px-1">
        <button onClick={() => openDay(d)} className="group text-start" title="תצוגה לפי שעות">
          <div className="flex items-center gap-2">
            <span className={`text-base font-semibold ${isToday ? "text-teal-deep" : "text-ink"}`}>
              {isShabbat ? "שבת קודש" : `יום ${DAY_NAMES[date.getDay()]}`}
            </span>
            {isToday && <Chip tone="brand">היום</Chip>}
          </div>
          <div className="text-xs text-ink-faint group-hover:text-teal">{fmtDayMonth(date)} · {hebrewDay(date)}</div>
        </button>
        <div className="flex shrink-0 items-center gap-1.5">
        {tasks.length > 0 && (
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
            done === tasks.length ? "bg-success-soft text-success" : "bg-cream text-ink-soft"
          }`}>
            {done === tasks.length && <IconCheck size={12} />}
            {done}/{tasks.length}
          </span>
        )}
          <button onClick={() => openHomework(d)} title="שיעורי בית שנתנו היום" aria-label="שיעורי בית"
            className="rounded-full bg-turquoise-soft p-1.5 text-teal-deep transition hover:bg-mint"><IconBook size={16} /></button>
        </div>
      </header>

      <ul className="flex flex-1 flex-col gap-0.5">
        {tasks.map((t) => <TaskItem key={t.id} task={t} store={store} compact />)}
        {tasks.length === 0 && (
          <li className="flex flex-1 items-center justify-center py-4 text-xs text-ink-faint">{isShabbat ? "שבת שלום" : "אין משימות"}</li>
        )}
      </ul>
      <div className="mt-2">
        <QuickAdd date={d} store={store} />
      </div>
    </section>
  );
}
