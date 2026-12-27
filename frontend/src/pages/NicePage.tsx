// משימות נחמדות: רשימה חופשית שלא קשורה ליום. לא עוברת מיום ליום ולא מצלצלת.
import { useState } from "react";
import { RobotHero, RobotSays } from "../components/Robot";
import { QuickAdd, TaskItem } from "../components/TaskItem";
import { IconCheck, IconStar } from "../components/icons";
import { Card, Chip, ErrorBox } from "../components/ui";
import type { Task } from "../lib/api";
import { DAY_NAMES, fmtDayMonth, fromIso } from "../lib/dates";
import { playSound } from "../lib/sound";
import { byTime, useNice } from "../lib/store";

export default function NicePage() {
  const store = useNice();
  const [moved, setMoved] = useState<string | null>(null);
  const move = async (t: Task, date: string) => {
    if (!(await store.move(t, date))) return;
    playSound("pop", 0.4);
    const d = fromIso(date);
    setMoved(`"${t.title}" עברה ליום ${DAY_NAMES[d.getDay()]}, ${fmtDayMonth(d)}`);
  };
  const open = store.tasks.filter((t) => !t.done).sort(byTime);
  const done = store.tasks.filter((t) => t.done).sort(byTime);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink">
        <IconStar size={24} className="text-teal" /> משימות נחמדות
      </h1>
      {store.error && <ErrorBox message={store.error} onRetry={() => void store.reload()} />}
      {moved && (
        <div role="status" className="fade-in flex items-center gap-2 rounded-2xl bg-mint-soft px-4 py-2.5 text-sm text-ink ring-1 ring-mint">
          <IconCheck size={16} className="shrink-0 text-success" />{moved}
        </div>
      )}
      <Card title="מתי שיהיה זמן" subtitle="דברים שכדאי לעשות, בלי יום ובלי שעה" action={<Chip>{open.length}</Chip>}>
        <QuickAdd date="" store={store} dateless placeholder="משהו נחמד לעשות…" />
        <ul className="mt-3 flex flex-col gap-0.5">
          {open.map((t) => <TaskItem key={t.id} task={t} store={store} dateless onMove={(d) => void move(t, d)} />)}
        </ul>
        {store.loaded && store.tasks.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-4 text-center text-sm text-ink-soft">
            <RobotHero className="h-36 w-36" mirrored />
            הרשימה עוד ריקה. מה בא לך לעשות?
          </div>
        )}
      </Card>
      {done.length > 0 && (
        <Card title="כבר עשיתי" action={<Chip tone="emerald">{done.length}</Chip>}>
          <ul className="flex flex-col gap-0.5">
            {done.map((t) => <TaskItem key={t.id} task={t} store={store} dateless />)}
          </ul>
        </Card>
      )}
      {done.length > 0 && <RobotSays>{open.length ? "יופי! ממשיכים בקצב שלך." : "הכול בוצע. כל הכבוד!"}</RobotSays>}
    </div>
  );
}
