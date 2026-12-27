// מקור הנתונים של המסכים: משימות בטווח הנראה + היום ומחר (בשביל ההתראות).
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Task } from "./api";
import { addDays, iso } from "./dates";

export interface Store {
  tasks: Task[];
  error: string | null;
  loaded: boolean;
  reload: () => Promise<void>;
  /** הפעולות מחזירות true אם השינוי נשמר בשרת. */
  add: (date: string, title: string, time: string | null, extra?: { important?: boolean; homework_for?: string; color?: number }) => Promise<boolean>;
  update: (t: Task, patch: Parameters<typeof api.update>[1]) => Promise<boolean>;
  remove: (t: Task) => Promise<boolean>;
}

export function useTasks(rangeStart: Date, rangeEnd: Date): Store {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  // נפרד משגיאת טעינה, כדי שהרענון שאחרי הפעולה לא ימחק את ההודעה
  const [actionError, setActionError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const today = new Date();
  const start = iso(rangeStart < today ? rangeStart : today);
  const endCandidate = addDays(today, 1);
  const end = iso(rangeEnd > endCandidate ? rangeEnd : endCandidate);
  const range = useRef({ start, end });
  range.current = { start, end };
  const colorSeed = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const list = await api.tasks(range.current.start, range.current.end);
      setTasks(list);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoaded(true);
    }
  }, []);

  const reload = useCallback(async () => { setActionError(null); await refresh(); }, [refresh]);

  useEffect(() => { void refresh(); }, [start, end, refresh]);
  // רענון כל דקה, ובחזרה ללשונית (למשל אם נוספו משימות מחלון אחר)
  useEffect(() => {
    const id = window.setInterval(() => void refresh(), 60_000);
    const onVis = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [refresh]);

  const guard = async (fn: () => Promise<unknown>) => {
    let ok = true;
    try { await fn(); setActionError(null); } catch (e) { ok = false; setActionError(e instanceof Error ? e.message : String(e)); }
    await refresh();
    return ok;
  };

  return {
    tasks, error: actionError ?? loadError, loaded, reload,
    add: (date, title, time, extra) => guard(async () => {
      const color = (colorSeed.current = (colorSeed.current + 1 + Math.floor(Math.random() * 3)) % 8);
      const created = await api.add({ date, title, time, color, ...extra });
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

/** הרשימה של "משימות נחמדות": אותן פעולות, בלי תאריך ובלי שעה. */
export function useNice(): Store & { move: (t: Task, date: string) => Promise<boolean> } {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const refresh = useCallback(async () => {
    try { setTasks(await api.nice()); setLoadError(null); }
    catch (e) { setLoadError(e instanceof Error ? e.message : String(e)); }
    finally { setLoaded(true); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const guard = async (fn: () => Promise<unknown>) => {
    let ok = true;
    try { await fn(); setActionError(null); } catch (e) { ok = false; setActionError(e instanceof Error ? e.message : String(e)); }
    await refresh();
    return ok;
  };
  return {
    tasks, error: actionError ?? loadError, loaded,
    reload: async () => { setActionError(null); await refresh(); },
    add: (_date, title, _time, extra) => guard(() => api.addNice({ title, important: extra?.important, color: Math.floor(Math.random() * 8) })),
    update: (t, { title, done, important }) => guard(() => api.updateNice(t.id, { title, done, important })),
    remove: (t) => guard(() => api.removeNice(t.id)),
    move: (t, date) => guard(() => api.moveNice(t.id, date)),
  };
}

const isMust = (t: Task) => Boolean(t.important) && !t.done;

/** מיון: קודם משימות חובה (אדומות) שעוד לא בוצעו, אחר כך משימות עם שעה לפי השעה, אחר כך בלי שעה לפי סדר ההוספה. */
export const byTime = (a: Task, b: Task) =>
  Number(isMust(b)) - Number(isMust(a)) || (a.time === null ? 1 : 0) - (b.time === null ? 1 : 0) || (a.time ?? "").localeCompare(b.time ?? "") || a.created.localeCompare(b.created);
