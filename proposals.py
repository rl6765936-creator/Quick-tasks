"""
Human in the loop: מחזור החיים של הצעה מה-AI.

המודל לא נוגע במשימות. הוא רק מחזיר בקשות (add / update / delete), וכאן כל בקשה הופכת להצעה ששמורה בשרת:

    מודל ──> כללי בטיחות ──> pending ──> approved / edited ──> undone
                  │             ├──────> rejected (עם סיבה שחוזרת למודל)
                  └─> blocked   ├──────> superseded (המודל תיקן אותה)
                                └──────> expired (המשימה השתנתה בינתיים)

הלוח משתנה רק ב-approve וב-undo, ורק מתוך פעולה של המשתמש. הקובץ הזה לא מכיר את FastAPI ואת OpenAI,
ולכן אפשר לבדוק את כל הכללים בלי רשת ובלי מפתח.
"""

from __future__ import annotations

import copy
import re
import uuid
from datetime import date, datetime
from typing import Callable

VISIBLE = ("title", "date", "time", "important")  # מה שהמודל רשאי להציע לשנות, ומה שמוצג ב"לפני ואחרי"
DECIDED = ("approved", "edited", "rejected", "undone")
MAX_PER_REPLY = 12
KEEP = 300  # כמה הצעות לשמור ביומן
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")

Policy = Callable[[date, str | None], str | None]  # מחזיר סיבת חסימה, או None

# הסכמה שנשלחת ל-OpenAI (Structured Outputs). במצב strict כל השדות חובה, ולכן "לא רלוונטי" = null.
_NULLABLE = {"type": ["string", "null"]}
RESPONSE_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["reply", "actions"],
    "properties": {
        "reply": {"type": "string"},
        "actions": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["type", "task_id", "title", "date", "time", "clear_time", "important", "reason", "replaces"],
                "properties": {
                    "type": {"type": "string", "enum": ["add", "update", "delete"]},
                    "task_id": _NULLABLE,
                    "title": _NULLABLE,
                    "date": _NULLABLE,
                    "time": _NULLABLE,
                    "clear_time": {"type": "boolean"},
                    "important": {"type": ["boolean", "null"]},
                    "reason": {"type": "string"},
                    "replaces": _NULLABLE,
                },
            },
        },
    },
}


class ProposalError(Exception):
    """ההחלטה לא בוצעה. שום דבר בלוח לא השתנה."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code, self.message = code, message


# ---------------------------------------------------------------- עזרים
def clean_time(value: object) -> str | None:
    """שעה מהמודל בפורמט HH:MM. מקבל גם 9:00 ו-09:00:00; כל דבר אחר = None."""
    m = re.fullmatch(r"(\d{1,2}):(\d{2})(?::\d{2})?", value.strip()) if isinstance(value, str) else None
    t = f"{int(m[1]):02d}:{m[2]}" if m else ""
    return t if TIME_RE.match(t) else None


def view(task: dict) -> dict:
    return {**{k: task.get(k) for k in VISIBLE}, "important": bool(task.get("important"))}


def apply_changes(task: dict, changes: dict) -> None:
    """שינוי שדות במשימה קיימת, כולל ניקוי סימונים שכבר לא נכונים."""
    if changes["date"] != task["date"]:
        task.pop("moved_from", None)
    if (changes["date"], changes["time"]) != (task["date"], task["time"]):
        task.pop("snoozed_until", None)
    task.update({k: changes[k] for k in VISIBLE})


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def find(data: dict, proposal_id: str) -> dict | None:
    return next((p for p in data["proposals"] if p["id"] == proposal_id), None)


def _task(data: dict, task_id: object) -> dict | None:
    return next((t for t in data["tasks"] if t["id"] == task_id), None)


# ---------------------------------------------------------------- יצירה: מה שהמודל ביקש, אחרי הכללים
def create(data: dict, actions: object, policy: Policy, revises: str | None = None) -> list[dict]:
    """הופך את בקשות המודל להצעות ושומר אותן. בקשה שהכללים אוסרים נשמרת כ-blocked, כדי שזה ייראה ביומן."""
    out: list[dict] = []
    for raw in actions if isinstance(actions, list) else []:
        if len(out) >= MAX_PER_REPLY:
            break
        p = _build(data, raw, policy) if isinstance(raw, dict) else None
        if p is None:
            continue
        old = find(data, str(raw.get("replaces") or "")) or (find(data, revises) if revises else None)
        if old:
            p["revises"] = old["id"]
            if old["status"] == "pending" and p["status"] == "pending":
                old.update(status="superseded", decided=_now())
        out.append(p)
    data["proposals"] = (data["proposals"] + out)[-KEEP:]
    return out


def _build(data: dict, raw: dict, policy: Policy) -> dict | None:
    kind = raw.get("type")
    if kind not in ("add", "update", "delete"):
        return None
    p = {
        "id": uuid.uuid4().hex[:12], "type": kind, "status": "pending", "created": _now(),
        "reason": str(raw.get("reason") or "").strip()[:300], "task_id": None, "before": None, "after": None,
    }

    def blocked(why: str) -> dict:
        return {**p, "status": "blocked", "blocked_by": why}

    if kind != "add":
        task = _task(data, raw.get("task_id"))
        if task is None:
            p["after"] = {"title": str(raw.get("title") or "משימה לא מוכרת")[:200], "date": "", "time": None, "important": False}
            return blocked("המשימה לא נמצאה בלוח")
        p["task_id"], p["before"] = task["id"], view(task)
        if kind == "delete":
            return p

    base = p["before"] or {"title": "", "date": "", "time": None, "important": False}
    after = dict(base)
    if raw.get("title"):
        after["title"] = str(raw["title"]).strip()[:200]
    if raw.get("date"):
        after["date"] = str(raw["date"]).strip()
    if raw.get("clear_time") is True:
        after["time"] = None
    elif raw.get("time"):
        after["time"] = clean_time(raw["time"]) or after["time"]
    if isinstance(raw.get("important"), bool):
        after["important"] = raw["important"]
    p["after"] = after

    try:
        day = date.fromisoformat(after["date"])
        after["date"] = day.isoformat()
    except ValueError:
        after["date"] = ""
        return blocked("חסר תאריך תקין")
    if not after["title"]:
        return blocked("חסרה כותרת")
    if after == p["before"]:
        return None  # לא מבקשים אישור על "שינוי" שלא משנה כלום
    if (after["date"], after["time"]) != (base["date"], base["time"]):
        why = policy(day, after["time"])
        if why:
            return blocked(why)
    return p


def warnings(data: dict, p: dict) -> list[str]:
    """נבדק מול הלוח ברגע ההצגה, ולכן אזהרה נעלמת כשההתנגשות נפתרת."""
    if p["status"] != "pending" or not p["after"]:
        return []
    a, out = p["after"], []
    for t in data["tasks"]:
        if t["id"] == p["task_id"] or t["done"] or t["date"] != a["date"]:
            continue
        if a["time"] and t["time"] == a["time"]:
            out.append(f"באותה שעה כבר יש: {t['title']}")
        elif t["title"] == a["title"]:
            out.append("משימה עם אותו שם כבר קיימת ביום הזה")
    return out


def public(data: dict, p: dict) -> dict:
    return {**{k: v for k, v in p.items() if k != "snapshot"}, "warnings": warnings(data, p)}


# ---------------------------------------------------------------- החלטות של המשתמש
def _pending(p: dict) -> None:
    if p["status"] != "pending":
        raise ProposalError("already_decided", "כבר התקבלה החלטה על ההצעה הזאת.")


def approve(data: dict, p: dict, new_task: Callable[[dict], dict], edits: dict | None = None, confirm_delete: bool = False) -> dict | None:
    """מבצע הצעה. edits = הערכים שהמשתמש תיקן לפני האישור. מחזיר את המשימה, או None אחרי מחיקה."""
    _pending(p)
    task = None
    if p["type"] != "add":
        task = _task(data, p["task_id"])
        # האישור ניתן על מה שהוצג. אם המשימה השתנתה מאז, אישור ישן לא תקף
        if task is None or task["done"] or view(task) != p["before"]:
            p.update(status="expired", decided=_now())
            raise ProposalError("stale", "המשימה השתנתה מאז ההצעה, ולכן היא לא בוצעה. אפשר לבקש הצעה חדשה.")
    if p["type"] == "delete":
        if not confirm_delete:
            raise ProposalError("confirm_delete", "מחיקה דורשת אישור נוסף.")
        p.update(status="approved", decided=_now(), final=None, snapshot=copy.deepcopy(task))
        data["tasks"].remove(task)
        return None

    final = {**p["after"], **(edits or {})}
    if task is None:
        task = new_task(final)
        data["tasks"].append(task)
        p["task_id"] = task["id"]
    else:
        p["snapshot"] = copy.deepcopy(task)
        apply_changes(task, final)
    p.update(status="edited" if final != p["after"] else "approved", decided=_now(), final=view(task))
    return task


def reject(p: dict, reason: str = "") -> None:
    _pending(p)
    p.update(status="rejected", decided=_now(), reject_reason=reason.strip())


def undo(data: dict, p: dict) -> None:
    """מחזיר את הלוח למצב שלפני האישור, רק אם לא נגעו במשימה מאז."""
    if p["status"] not in ("approved", "edited"):
        raise ProposalError("not_applied", "אין כאן פעולה לבטל.")
    task = _task(data, p["task_id"])
    if p["type"] == "delete":
        if task is None:
            data["tasks"].append(p["snapshot"])
    elif task is None or task["done"] or view(task) != p["final"]:
        raise ProposalError("stale", "המשימה השתנתה מאז האישור, ולכן אי אפשר לבטל אוטומטית.")
    elif p["type"] == "add":
        data["tasks"].remove(task)
    else:
        task.clear()
        task.update(copy.deepcopy(p["snapshot"]))
    p.update(status="undone", decided=_now())


# ---------------------------------------------------------------- מה חוזר למודל
def for_model(p: dict) -> dict:
    """המודל רואה מה עלה בגורל ההצעות שלו: אושר, תוקן, נדחה ולמה."""
    out = {"id": p["id"], "type": p["type"], "task_id": p["task_id"], **(p["after"] or p["before"] or {}), "status": p["status"]}
    if p["status"] == "edited":
        out["user_changed_to"] = p["final"]
    if p.get("reject_reason"):
        out["reject_reason"] = p["reject_reason"]
    if p.get("blocked_by"):
        out["blocked_by"] = p["blocked_by"]
    return out


def lessons(data: dict, limit: int = 6) -> list[str]:
    """סיבות דחייה אחרונות, גם משיחות קודמות, כדי שלא יחזור על אותה טעות."""
    rejected = [p for p in data["proposals"] if p["status"] == "rejected" and p.get("reject_reason")]
    return [f"{(p['after'] or p['before'])['title']}: {p['reject_reason']}" for p in rejected[-limit:]]
