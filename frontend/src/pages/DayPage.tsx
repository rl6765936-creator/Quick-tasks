// תצוגת יום לפי שעות: כל שעה היא שורה. לוחצים על שעה ריקה כדי להוסיף בה משימה עם צליל.
import { useEffect, useRef, useState } from "react";
import { RobotSays } from "../components/Robot";
import { QuickAdd, TaskItem } from "../components/TaskItem";
import { IconChevron, IconClock, IconPlus } from "../components/icons";
import { Card, Chip, ErrorBox } from "../components/ui";
import { addDays, fmtFull, fromIso, hebrewDate, iso, todayIso } from "../lib/dates";
import { byTime, type Store } from "../lib/store";

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00 – 23:00
const pad = (n: number) => String(n).padStart(2, "0");

export default function DayPage({ store, day, setDay }: { store: Store; day: string; setDay: (d: string) => void }) {
  const date = fromIso(day);
  const isToday = day === todayIso();
  const tasks = store.tasks.filter((t) => t.date === day).sort(byTime);
  const untimed = tasks.filter((t) => !t.time);
  const [adding, setAdding] = useState<number | null>(null);
  const [nowH, setNowH] = useState(new Date().getHours());
  useEffect(() => { const id = setInterval(() => setNowH(new Date().getHours()), 60_000); return () => clearInterval(id); }, []);
  const nowRef = useRef<HTMLLIElement>(null);
  useEffect(() => { if (isToday) nowRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [isToday, day]);

  // משימות לפני 06:00 מוצגות בשורה הראשונה
  const hourOf = (time: string) => Math.max(6, Number(time.slice(0, 2)));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-ghost !px-2.5" onClick={() => setDay(iso(addDays(date, -1)))} aria-label="היום הקודם">
          <IconChevron size={18} />
        </button>
        <div className="min-w-48 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{fmtFull(date)}</h1>
          <p className="text-xs text-ink-faint">{hebrewDate(date)}</p>
        </div>
        <button className="btn-ghost !px-2.5" onClick={() => setDay(iso(addDays(date, 1)))} aria-label="היום הבא">
          <IconChevron size={18} className="rotate-180" />
        </button>
        {!isToday && <button className="btn-soft !py-2" onClick={() => setDay(todayIso())}>להיום</button>}
      </div>

      {store.error && <ErrorBox message={store.error} onRetry={() => void store.reload()} />}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="לפי שעות" icon={<IconClock size={18} />} className="lg:col-span-2" subtitle="לחיצה על שעה ריקה מוסיפה בה משימה. בכל משימה עם שעה יישמע צליל.">
          <ol className="flex flex-col">
            {HOURS.map((h) => {
              const here = tasks.filter((t) => t.time && hourOf(t.time) === h);
              const current = isToday && h === nowH;
              return (
                <li key={h} ref={current ? nowRef : undefined}
                  className={`flex gap-3 border-t border-line/70 py-1.5 first:border-t-0 ${current ? "rounded-2xl bg-turquoise-soft/60" : ""}`}>
                  <div className={`w-14 shrink-0 pt-2 text-center text-xs font-medium ${current ? "text-teal-deep" : "text-ink-faint"}`} dir="ltr">
                    {pad(h)}:00
                    {current && <div className="mx-auto mt-1 h-1.5 w-1.5 animate-pulse rounded-full bg-teal" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <ul className="flex flex-col gap-0.5">
                      {here.map((t) => <TaskItem key={t.id} task={t} store={store} />)}
                    </ul>
                    {adding === h ? (
                      <div className="py-1 pe-1">
                        <QuickAdd date={day} store={store} presetTime={`${pad(h)}:00`} autoFocus onDone={() => setAdding(null)} />
                      </div>
                    ) : (
                      <button
                        onClick={() => setAdding(h)}
                        className={`group flex w-full items-center gap-1.5 rounded-xl px-2.5 text-start text-xs text-ink-faint transition hover:bg-cream hover:text-teal ${here.length ? "py-1" : "py-2"}`}
                      >
                        <IconPlus size={14} className="opacity-0 transition group-hover:opacity-100" />
                        <span className="opacity-0 transition group-hover:opacity-100">הוספה ב-{pad(h)}:00</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>

        <div className="flex flex-col gap-6">
          <Card title="בלי שעה" subtitle="משימות לאותו יום, בלי צליל" action={<Chip>{untimed.length}</Chip>}>
            <ul className="mb-2 flex flex-col gap-0.5">
              {untimed.map((t) => <TaskItem key={t.id} task={t} store={store} />)}
            </ul>
            <QuickAdd date={day} store={store} />
          </Card>
          <RobotSays>
            {tasks.length === 0
              ? "יום נקי. רוצים שאעזור לבנות לו סדר?"
              : `${tasks.filter((t) => t.done).length} מתוך ${tasks.length} בוצעו. ממשיכים!`}
          </RobotSays>
        </div>
      </div>
    </div>
  );
}
