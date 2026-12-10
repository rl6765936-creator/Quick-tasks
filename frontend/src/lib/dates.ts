// תאריכים בשעון המקומי של המחשב, בפורמט YYYY-MM-DD.
const pad = (n: number) => String(n).padStart(2, "0");

export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const todayIso = () => iso(new Date());
export const nowHHMM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** יום ראשון של השבוע שבו נמצא התאריך. */
export const weekStart = (d: Date) => addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -d.getDay());

export const DAY_NAMES = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

export const fmtDayMonth = (d: Date) => new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long" }).format(d);
export const fmtFull = (d: Date) =>
  new Intl.DateTimeFormat("he-IL", { weekday: "long", day: "numeric", month: "long" }).format(d);

/** מספר באותיות: 30 → "ל'", 15 → "ט"ו", 5787 → "תשפ"ז". */
export function gematria(n: number, withThousands = false) {
  if (!withThousands) n %= 1000;
  const ones = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"];
  const tens = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"];
  const hundreds = ["", "ק", "ר", "ש", "ת", "תק", "תר", "תש", "תת", "תתק"];
  let out = hundreds[Math.floor(n / 100)];
  const rest = n % 100;
  if (rest === 15) out += "טו";
  else if (rest === 16) out += "טז";
  else out += tens[Math.floor(rest / 10)] + ones[rest % 10];
  return out.length === 1 ? `${out}'` : `${out.slice(0, -1)}"${out.slice(-1)}`;
}

function hebParts(d: Date) {
  const parts = new Intl.DateTimeFormat("he-IL-u-ca-hebrew-nu-latn", { day: "numeric", month: "long", year: "numeric" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: Number(get("day")), month: get("month").replace(/^ב/, ""), year: Number(get("year")) };
}

/** תאריך עברי, למשל "ל' בכסלו תשפ"ז". */
export function hebrewDate(d: Date, withYear = true) {
  try {
    const { day, month, year } = hebParts(d);
    return `${gematria(day)} ב${month}${withYear ? ` ${gematria(year)}` : ""}`;
  } catch { return ""; }
}
export function hebrewDay(d: Date) {
  try { return gematria(hebParts(d).day); } catch { return ""; }
}

/** דקות עד שעה ביום מסוים (שלילי = עבר). */
export function minutesUntil(date: string, time: string, now = new Date()) {
  const [h, m] = time.split(":").map(Number);
  const t = fromIso(date); t.setHours(h, m, 0, 0);
  return Math.round((t.getTime() - now.getTime()) / 60000);
}

export function fmtIn(min: number) {
  if (min <= 0) return "עכשיו";
  if (min < 60) return `בעוד ${min} דק'`;
  const h = Math.floor(min / 60), m = min % 60;
  if (h < 24) return m ? `בעוד ${h}:${pad(m)} שע'` : `בעוד ${h} שע'`;
  const days = Math.round(h / 24);
  return days === 1 ? "מחר" : `בעוד ${days} ימים`;
}

/**
 * הוספה מהירה: שעה בתוך הטקסט הופכת לשעת המשימה.
 * "14:30 להתקשר לסבא" · "להתקשר לסבא 9:00" · "שיעור בשעה 8" · "פגישה ב-17"
 */
export function parseQuick(text: string): { title: string; time: string | null } {
  let s = text.trim();
  let time: string | null = null;
  const take = (found: string, h: number, m: number) => { time = `${pad(h)}:${pad(m)}`; s = s.replace(found, " ").replace(/\s+/g, " ").trim(); };
  const full = s.match(/(?:^|\s)(?:בשעה\s*|ב-?)?([01]?\d|2[0-3])[:.]([0-5]\d)(?=\s|$)/);
  if (full) take(full[0], +full[1], +full[2]);
  else {
    const hour = s.match(/(?:^|\s)(?:בשעה\s*|ב-)([01]?\d|2[0-3])(?=\s|$)/);
    if (hour) take(hour[0], +hour[1], 0);
  }
  return { title: s, time };
}
