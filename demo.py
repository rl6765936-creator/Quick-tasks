"""
מצב הדגמה: מפעיל את כל המערכת בלי מפתח OpenAI ובלי לגעת במשימות האמיתיות.

רק המודל מוחלף, בתשובות כתובות מראש. כללי הבטיחות, האישורים, היומן והממשק הם הקוד האמיתי.
"""

from __future__ import annotations

import re
from datetime import date, timedelta


def work_day(after: date) -> date:
    """היום הבא שאפשר לשבץ בו יום מלא (לא שישי ולא שבת)."""
    d = after + timedelta(days=1)
    while d.weekday() in (4, 5):
        d += timedelta(days=1)
    return d


def seed(today: date) -> dict:
    d = work_day(today)
    rows = [
        (d, "09:00", "שיעור אנגלית", False),
        (d, "09:00", "תור לרופא שיניים", False),
        (d, None, "להחזיר ספר לספרייה", False),
        (d, None, "להחזיר את הספר", False),
        (d, "18:00", "להתקשר לסבתא", False),
        (work_day(d), None, "שיעורי בית: חשבון עמ' 12", True),
    ]
    tasks = [
        {"id": f"demo{i}", "date": day.isoformat(), "time": time, "title": title, "done": False, "color": i,
         "important": important, "created": f"2026-01-01T00:00:0{i}"}
        for i, (day, time, title, important) in enumerate(rows, 1)
    ]
    return {"tasks": tasks, "nice": [], "proposals": [], "settings": {}}


def _action(kind: str, reason: str, **fields) -> dict:
    return {"type": kind, "reason": reason, **fields}


def answer(text: str, tasks: list[dict], today: date, revised: dict | None) -> dict:
    by_id = {t["id"]: t for t in tasks}
    day = work_day(today)

    if revised and revised.get("after"):  # דחייה עם סיבה: מציעים אחרת לפי הסיבה
        old = revised["after"]
        m = re.search(r"(\d{1,2}):(\d{2})", revised.get("reject_reason") or "")
        if m:
            minutes = int(m[1]) * 60 + int(m[2]) + 90
            time, when = f"{minutes // 60 % 24:02d}:{minutes % 60:02d}", old["date"]
            why = f"אחרי מה שסיפרת לי שיש ב-{m[0]}"
        else:
            time, when = old["time"], work_day(date.fromisoformat(old["date"])).isoformat()
            why = "ליום אחר, במקום ההצעה שנדחתה"
        return {"reply": "תודה שהסברת! הנה הצעה מתוקנת.", "actions": [
            _action(revised["type"], why, task_id=revised["task_id"], title=old["title"], date=when, time=time, important=old["important"])]}

    if "שבת" in text:
        saturday = today + timedelta(days=(5 - today.weekday()) % 7 or 7)
        return {"reply": "ניסיתי לשבץ את שניהם. מה שנופל בשבת נחסם לבד.", "actions": [
            _action("add", "כמו שביקשת", title="לסדר את הארון", date=saturday.isoformat(), time="11:00"),
            _action("add", "לפני שבת, בשעה נוחה", title="לקנות פרחים", date=(saturday - timedelta(days=1)).isoformat(), time="10:00")]}

    if "סדר" in text and "demo2" in by_id:
        actions = [_action("update", "ב-09:00 יש כבר שיעור אנגלית", task_id="demo2", time="16:00")]
        if "demo4" in by_id:
            actions.append(_action("delete", "נראה כפול: כבר יש \"להחזיר ספר לספרייה\"", task_id="demo4"))
        actions.append(_action("add", "כדי שהבוקר יהיה רגוע", title="להכין תיק למחר", date=day.isoformat(), time="20:00"))
        return {"reply": "מצאתי התנגשות ומשימה כפולה. הנה מה שאני מציע, וההחלטה אצלך:", "actions": actions}

    return {"reply": "זה מצב הדגמה עם תשובות מוכנות מראש. אפשר לנסות: \"תסדר לי את מחר\", או \"תכניס לי סידורים לשבת\".", "actions": []}
