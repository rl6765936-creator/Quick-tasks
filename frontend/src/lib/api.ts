// קריאות לשרת הקטן של Quick Tasks.
export interface Task {
  id: string;
  date: string; // YYYY-MM-DD
  time: string | null; // HH:MM, או null = בלי שעה (בלי צליל)
  title: string;
  done: boolean;
  color: number;
  created: string;
  important?: boolean; // אדום: חובה
  homework_for?: string; // שיעורי בית: תאריך השיעור
  moved_from?: string; // הועברה אוטומטית מיום שלא הסתיים
  snoozed_until?: string; // נודניק: YYYY-MM-DDTHH:MM:SS בשעון המקומי
}
export interface Settings {
  name: string;
  sound: "chime" | "bell" | "pop" | "none";
  volume: number;
  remind_before: number;
  notifications: boolean;
  background_alerts: boolean; // התראות מהשרת כשהדפדפן סגור
  shabbat_mode: boolean;
  shabbat_start: string; // יום שישי, HH:MM
  shabbat_end: string; // שבת, HH:MM
}
export interface ProposalView { title: string; date: string; time: string | null; important: boolean }
/** הצעה של ה-AI. נוצרת בשרת, והלוח משתנה רק אחרי אישור. */
export interface Proposal {
  id: string;
  type: "add" | "update" | "delete";
  status: "pending" | "approved" | "edited" | "rejected" | "blocked" | "superseded" | "expired" | "undone";
  created: string;
  reason: string;
  task_id: string | null;
  before: ProposalView | null;
  after: ProposalView | null;
  final?: ProposalView | null; // מה שנשמר בפועל
  reject_reason?: string;
  blocked_by?: string;
  revises?: string;
  warnings: string[];
}
export interface ChatMsg { role: "user" | "assistant"; content: string; proposals?: string[] }

export class ApiError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...init });
  } catch {
    throw new ApiError("server_unreachable", "השרת לא פועל. הפעילו אותו מהקיצור בשולחן העבודה.");
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = body?.detail;
    if (Array.isArray(d)) throw new ApiError("invalid", "הנתונים לא תקינים (למשל כותרת ריקה או ארוכה מ-200 תווים). השינוי לא נשמר.");
    if (d && typeof d === "object") throw new ApiError(d.code ?? "error", d.message ?? "שגיאה");
    throw new ApiError("error", typeof d === "string" ? d : `שגיאה ${res.status}`);
  }
  return body as T;
}

export const api = {
  tasks: (start: string, end: string) => call<Task[]>(`/api/tasks?start=${start}&end=${end}`),
  add: (t: { date: string; title: string; time?: string | null; color?: number; important?: boolean; homework_for?: string }) =>
    call<Task>("/api/tasks", { method: "POST", body: JSON.stringify(t) }),
  update: (id: string, patch: Partial<Pick<Task, "date" | "title" | "time" | "done" | "color" | "important" | "snoozed_until">> & { clear_time?: boolean }) =>
    call<Task>(`/api/tasks/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  remove: (id: string) => call<void>(`/api/tasks/${id}`, { method: "DELETE" }),
  nice: () => call<Task[]>("/api/nice"),
  addNice: (t: { title: string; color?: number; important?: boolean }) =>
    call<Task>("/api/nice", { method: "POST", body: JSON.stringify(t) }),
  updateNice: (id: string, patch: Partial<Pick<Task, "title" | "done" | "important">>) =>
    call<Task>(`/api/nice/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  removeNice: (id: string) => call<void>(`/api/nice/${id}`, { method: "DELETE" }),
  moveNice: (id: string, date: string) => call<Task>(`/api/nice/${id}/move`, { method: "POST", body: JSON.stringify({ date }) }),
  heartbeat: (tab: string, ready: boolean, rung: string[]) =>
    call<{ background: boolean; rung: string[] }>("/api/heartbeat", { method: "POST", body: JSON.stringify({ tab, ready, rung }) }),
  testBackground: () => call<{ ok: boolean }>("/api/alerts/test", { method: "POST" }),
  settings: () => call<Settings>("/api/settings"),
  saveSettings: (s: Settings) => call<Settings>("/api/settings", { method: "PUT", body: JSON.stringify(s) }),
  health: () => call<{ ok: boolean; demo?: boolean }>("/api/health"),
  proposals: () => call<Proposal[]>("/api/proposals"),
  approve: (id: string, edits?: ProposalView, confirm_delete = false) =>
    call<Proposal>(`/api/proposals/${id}/approve`, { method: "POST", body: JSON.stringify({ edits: edits ?? null, confirm_delete }) }),
  reject: (id: string, reason: string) => call<Proposal>(`/api/proposals/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) }),
  undo: (id: string) => call<Proposal>(`/api/proposals/${id}/undo`, { method: "POST" }),
  help: (messages: ChatMsg[], today: string, now: string, revises?: string) =>
    call<{ reply: string; proposals: Proposal[] }>("/api/helptask", {
      method: "POST", body: JSON.stringify({ messages, today, now, revises: revises ?? null }),
    }),
};
