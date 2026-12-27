import assert from "node:assert/strict";
import test from "node:test";
import { dueAlertKey, homeworkDay, inShabbat, lessonDays, parseQuick, reviewDays, snoozeIso } from "../src/lib/dates.ts";

const FRIDAY = "2026-12-25";
const SATURDAY = "2026-12-26";
const SUNDAY = "2026-12-27";

test("שעה בתוך הטקסט הופכת לשעת המשימה", () => {
  const cases: [text: string, title: string, time: string][] = [
    ["16:30 להתקשר לסבא", "להתקשר לסבא", "16:30"],
    ["להתקשר לסבא 9:00", "להתקשר לסבא", "09:00"],
    ["פגישה בשעה 9", "פגישה", "09:00"],
    ["פגישה ב-17", "פגישה", "17:00"],
    ["פגישה ב-9.30", "פגישה", "09:30"],
    ["לקנות ב-20 שקל בשעה 9", "לקנות ב-20 שקל", "09:00"],
  ];
  for (const [text, title, time] of cases) assert.deepEqual(parseQuick(text), { title, time }, text);
});

test("מחירים, כמויות ותאריכים נשארים בטקסט", () => {
  for (const text of ["לשלם 12.50 בקיוסק", "לקנות חלב ב-20 שקל", "לקנות ב-20 ₪", "תור ב-17 לחודש", "תור ב-5 בינואר"]) {
    assert.deepEqual(parseQuick(text), { title: text, time: null }, text);
  }
});

test("נודניק מצלצל פעם אחת, אחרי 5 דקות, בכל הגדרת תזכורת", () => {
  const task = { id: "a", date: "2026-12-23", time: "10:30", done: false };
  for (const remindBefore of [0, 5, 10, 15, 30]) {
    const rang = new Date(2026, 11, 23, 10, 30 - remindBefore, 10);
    const after = (minutes: number) => new Date(rang.getTime() + minutes * 60_000);
    const first = dueAlertKey(task, remindBefore, {}, rang);
    assert.ok(first);
    const snoozed = { ...task, snoozed_until: snoozeIso(5, rang) };
    for (const m of [0, 1, 4]) assert.equal(dueAlertKey(snoozed, remindBefore, { [first]: 1 }, after(m)), null);
    const second = dueAlertKey(snoozed, remindBefore, { [first]: 1 }, after(5.2));
    assert.ok(second);
    assert.equal(dueAlertKey(snoozed, remindBefore, { [first]: 1, [second]: 1 }, after(6)), null);
  }
});

test("שקט בשבת, לפי השעות שבהגדרות", () => {
  const hours = { shabbat_mode: true, shabbat_start: "15:30", shabbat_end: "21:00" };
  const at = (day: number, h: number, m: number) => new Date(2026, 11, day, h, m);
  assert.equal(inShabbat(at(25, 15, 29), hours), false);
  assert.equal(inShabbat(at(25, 15, 30), hours), true);
  assert.equal(inShabbat(at(26, 20, 59), hours), true);
  assert.equal(inShabbat(at(26, 21, 0), hours), false);
  assert.equal(inShabbat(at(26, 12, 0), { ...hours, shabbat_mode: false }), false);
});

test("שיעורי בית מופיעים יום לפני השיעור הבא", () => {
  const { standard, options } = lessonDays(FRIDAY, FRIDAY, true);
  assert.equal(standard, "2027-01-01"); // אותו יום בשבוע הבא
  assert.ok(!options.includes(SATURDAY));
  assert.equal(homeworkDay(standard, FRIDAY, true), "2026-12-31");
  assert.equal(homeworkDay("2027-01-03", SUNDAY, true), "2027-01-01"); // שיעור בראשון: יום שישי, לא שבת
  assert.equal(homeworkDay(SUNDAY, SATURDAY, true), SATURDAY); // אף פעם לא בעבר
});

test("ימי חזרה למבחן מדלגים על שבת ולא מתחילים בעבר", () => {
  assert.deepEqual(reviewDays("2027-01-04", 3, SATURDAY, true), ["2026-12-31", "2027-01-01", "2027-01-03"]);
  assert.deepEqual(reviewDays("2026-12-29", 5, SUNDAY, true), [SUNDAY, "2026-12-28"]);
});
