// מקור הנתונים של המסכים: משימות בטווח הנראה + היום ומחר (בשביל ההתראות).
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Task } from "./api";
import { addDays, iso } from "./dates";

export interface Store {
  tasks: Task[];
  error: string | null;
  loaded: boolean;
  reload: () => Promise<void>;
  add: (date: string, title: string, time: string | null) => Promise<void>;
  update: (t: Task, patch: Parameters<typeof api.update>[1]) => Promise<void>;
  remove: (t: Task) => Promise<void>;
}

export function useTasks(rangeStart: Date, rangeEnd: Date): Store {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const today = new Date();
  const start = iso(rangeStart < today ? rangeStart : today);
  const endCandidate = addDays(today, 1);
  const end = iso(rangeEnd > endCandidate ? rangeEnd : endCandidate);
  const range = useRef({ start, end });
  range.current = { start, end };
  const colorSeed = useRef(0);

  const reload = useCallback(async () => {
    try {
      const list = await api.tasks(range.current.start, range.current.end);
      setTasks(list);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { void reload(); }, [start, end, reload]);
  // רענון כל דקה, ובחזרה ללשונית (למשל אם נוספו משימות מחלון אחר)
  useEffect(() => {
    const id = window.setInterval(() => void reload(), 60_000);
    const onVis = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [reload]);

  const guard = async (fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    await reload();
  };

  return {
    tasks, error, loaded, reload,
    add: (date, title, time) => guard(async () => {
      const color = (colorSeed.current = (colorSeed.current + 1 + Math.floor(Math.random() * 3)) % 8);
      const created = await api.add({ date, title, time, color });
      setTasks((ts) => [...ts, created]);
    }),
    update: (t, patch) => guard(async () => {
      setTasks((ts) => ts.map((x) => (x.id === t.id ? { ...x, ...patch, time: patch.clear_time ? null : (patch.time ?? x.time) } : x)));
      await api.update(t.id, patch);
    }),
    remove: (t) => guard(async () => {
      setTasks((ts) => ts.filter((x) => x.id !== t.id));
      await api.remove(t.id);
    }),
  };
}

/** מיון: קודם משימות עם שעה לפי השעה, אחר כך בלי שעה לפי סדר ההוספה. */
export const byTime = (a: Task, b: Task) =>
  (a.time === null ? 1 : 0) - (b.time === null ? 1 : 0) || (a.time ?? "").localeCompare(b.time ?? "") || a.created.localeCompare(b.created);
