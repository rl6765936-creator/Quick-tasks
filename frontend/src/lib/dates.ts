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

/** נודניק: בעוד כמה דקות, בשעון המקומי (YYYY-MM-DDTHH:MM:SS). */
export function snoozeIso(minutes: number, now = new Date()) {
  const d = new Date(now.getTime() + minutes * 60_000);
  return `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * הימים האפשריים לשיעור הבא: השבוע שאחרי היום שבו ניתנו שיעורי הבית (ותמיד אחרי היום).
 * standard = ברירת המחדל, אותו יום בשבוע הבא. בשבת אין שיעור, ולכן מכרטיס השבת ברירת המחדל היא היום הראשון ברשימה.
 */
export function lessonDays(given: string, today: string, skipShabbat: boolean) {
  const base = fromIso(given > today ? given : today);
  const options = Array.from({ length: 7 }, (_, i) => addDays(base, i + 1)).filter((d) => !skipShabbat || d.getDay() !== 6);
  const same = options.find((d) => d.getDay() === fromIso(given).getDay()) ?? options[0];
  return { options: options.map(iso), standard: iso(same) };
}
/** היום שבו שיעורי הבית מופיעים: יום לפני השיעור. אם זו שבת - יום שישי. אף פעם לא לפני היום. */
export function homeworkDay(lesson: string, today: string, skipShabbat: boolean) {
  let d = addDays(fromIso(lesson), -1);
  if (skipShabbat && d.getDay() === 6) d = addDays(d, -1);
  const target = iso(d);
  return target < today ? today : target;
}

/** ימי החזרה: הימים האחרונים לפני המבחן, מהיום והלאה, בלי שבת. פחות מהמבוקש אם אין מספיק ימים. */
export function reviewDays(exam: string, count: number, today: string, skipShabbat: boolean) {
  const out: string[] = [];
  for (let d = addDays(fromIso(exam), -1); out.length < count && iso(d) >= today; d = addDays(d, -1)) {
    if (!skipShabbat || d.getDay() !== 6) out.unshift(iso(d));
  }
  return out;
}

export interface ShabbatHours { shabbat_mode: boolean; shabbat_start: string; shabbat_end: string }

/** האם הרגע הזה הוא בשבת, לפי השעות שבהגדרות. בזמן הזה אין צלילים ואין הודעות. */
export function inShabbat(at: Date, s: ShabbatHours) {
  if (!s.shabbat_mode) return false;
  const time = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  return (at.getDay() === 5 && time >= s.shabbat_start) || (at.getDay() === 6 && time < s.shabbat_end);
}
/** התאריך והשעה של משימה כרגע אחד. */
export function atTime(date: string, time: string) {
  const [h, m] = time.split(":").map(Number);
  const d = fromIso(date); d.setHours(h, m, 0, 0);
  return d;
}

interface Alertable { id: string; date: string; time: string | null; done: boolean; snoozed_until?: string }

/**
 * מפתח ההתראה שצריכה להישמע עכשיו, או null. המפתח משתנה עם התאריך, השעה או הנודניק, כך שכל אחד מצלצל פעם אחת.
 * התזכורת המוקדמת חלה רק על שעת המשימה, לא על נודניק. לא מצלצלים על מה שעבר לפני יותר מרבע שעה.
 */
export function dueAlertKey(t: Alertable, remindBefore: number, fired: Record<string, number>, now = new Date()) {
  if (t.done) return null;
  if (t.snoozed_until) {
    const ago = now.getTime() - new Date(t.snoozed_until).getTime();
    const key = `${t.id}~${t.snoozed_until}`;
    if (ago >= 0 && ago < 15 * 60_000 && !fired[key]) return key;
  }
  if (!t.time || t.date !== iso(now)) return null;
  const m = minutesUntil(t.date, t.time, now) - remindBefore;
  const key = `${t.id}@${t.date}T${t.time}`;
  return m <= 0 && m > -15 && !fired[key] ? key : null;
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
 * מחירים וכמויות נשארים בטקסט: "לשלם 12.50 בקיוסק" · "חלב ב-20 שקל" · "ב-17 לחודש"
 */
const NOT_UNIT = String.raw`(?!\s*(?:₪|%|(?:שקל|שקלים|ש"ח|ש״ח|שח|אגורות|דולר|דולרים|אירו|יורו|אחוז|אחוזים|דקות|דק'|שעות|ימים|שבועות|יחידות|ק"ג|ק״ג|קילו|גרם|ליטר|ק"מ|ק״מ|לחודש|ב?(?:ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר))(?=[\s.,!?]|$)))(?=\s|$)`;
const HOUR = "([01]?\\d|2[0-3])";
const TIME_PATTERNS = [
  // 14:30 - נקודתיים הן תמיד שעה
  new RegExp(String.raw`(?:^|\s)(?:בשעה\s*|ב-?)?${HOUR}:([0-5]\d)(?=\s|$)`),
  // 14.30 - נקודה היא שעה רק בתחילת הטקסט או אחרי "בשעה" / "ב-", אחרת זה כנראה מחיר
  new RegExp(String.raw`(?:^|(?:^|\s)(?:בשעה\s*|ב-?))${HOUR}\.([0-5]\d)${NOT_UNIT}`),
  // "בשעה 8" / "ב-17"
  new RegExp(String.raw`(?:^|\s)(?:בשעה\s*|ב-)${HOUR}${NOT_UNIT}`),
];
export function parseQuick(text: string): { title: string; time: string | null } {
  let s = text.trim();
  let time: string | null = null;
  const take = (found: string, h: number, m: number) => { time = `${pad(h)}:${pad(m)}`; s = s.replace(found, " ").replace(/\s+/g, " ").trim(); };
  for (const re of TIME_PATTERNS) {
    const m = s.match(re);
    if (m) { take(m[0], +m[1], +(m[2] ?? 0)); break; }
  }
  return { title: s, time };
}
