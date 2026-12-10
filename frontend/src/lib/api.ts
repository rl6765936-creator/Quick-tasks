// קריאות לשרת הקטן של Quick Tasks.
export interface Task {
  id: string;
  date: string; // YYYY-MM-DD
  time: string | null; // HH:MM, או null = בלי שעה (בלי צליל)
  title: string;
  done: boolean;
  color: number;
  created: string;
  moved_from?: string; // הועברה אוטומטית מיום שלא הסתיים
}
export interface Settings {
  name: string;
  sound: "chime" | "bell" | "pop" | "none";
  volume: number;
  remind_before: number;
  notifications: boolean;
}
export interface Suggestion { date: string; time: string | null; title: string }
export interface ChatMsg { role: "user" | "assistant"; content: string }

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
    if (d && typeof d === "object") throw new ApiError(d.code ?? "error", d.message ?? "שגיאה");
    throw new ApiError("error", typeof d === "string" ? d : `שגיאה ${res.status}`);
  }
  return body as T;
}

export const api = {
  tasks: (start: string, end: string) => call<Task[]>(`/api/tasks?start=${start}&end=${end}`),
  add: (t: { date: string; title: string; time?: string | null; color?: number }) =>
    call<Task>("/api/tasks", { method: "POST", body: JSON.stringify(t) }),
  update: (id: string, patch: Partial<Pick<Task, "date" | "title" | "time" | "done" | "color">> & { clear_time?: boolean }) =>
    call<Task>(`/api/tasks/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  remove: (id: string) => call<void>(`/api/tasks/${id}`, { method: "DELETE" }),
  settings: () => call<Settings>("/api/settings"),
  saveSettings: (s: Settings) => call<Settings>("/api/settings", { method: "PUT", body: JSON.stringify(s) }),
  help: (messages: ChatMsg[], today: string, now: string) =>
    call<{ reply: string; suggestions: Suggestion[] }>("/api/helptask", {
      method: "POST", body: JSON.stringify({ messages, today, now }),
    }),
};
