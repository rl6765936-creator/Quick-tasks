"""
Quick Tasks - שרת קטן: שומר משימות בקובץ JSON, מגיש את הממשק, ומחבר את HelpTask ל-OpenAI.

הרצה (מתוך התיקייה quick-tasks, עם ה-.venv פעיל):
    python server.py
ואז לפתוח http://127.0.0.1:8010
"""

from __future__ import annotations

import json
import os
import re
import threading
import uuid
from datetime import date, datetime, timedelta
from datetime import date as Date
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent
# קודם ה-.env של Quick Tasks, ואם חסר בו מפתח - ה-.env של My Tasks (תיקייה אחת למעלה)
load_dotenv(ROOT / ".env")
load_dotenv(ROOT.parent / ".env")

DATA_DIR = Path(os.getenv("QUICK_DATA_DIR", ROOT / "data"))
DATA_FILE = DATA_DIR / "quick-tasks.json"
DIST = ROOT / "frontend" / "dist"
PORT = int(os.getenv("QUICK_PORT", "8010"))
MODEL = os.getenv("QUICK_MODEL_NAME") or os.getenv("MODEL_NAME") or "gpt-6-luna"
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")

_lock = threading.Lock()

DEFAULT_SETTINGS = {"name": "", "sound": "chime", "volume": 0.7, "remind_before": 0, "notifications": True}


# ---------------------------------------------------------------- אחסון
def _load() -> dict:
    if DATA_FILE.exists():
        try:
            data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
            data.setdefault("tasks", [])
            data["settings"] = {**DEFAULT_SETTINGS, **data.get("settings", {})}
            return data
        except (OSError, ValueError):
            # קובץ פגום: שומרים עותק כדי לא לאבד אותו, ומתחילים מחדש
            DATA_FILE.replace(DATA_FILE.with_suffix(f".broken-{datetime.now():%Y%m%d%H%M%S}.json"))
    return {"tasks": [], "settings": dict(DEFAULT_SETTINGS)}


def _rollover(data: dict) -> bool:
    """מה שלא בוצע בימים שעברו עובר להיום (רץ בכל קריאה, כך שגם אם המחשב היה כבוי - זה קורה בפתיחה)."""
    today = date.today().isoformat()
    moved = False
    for t in data["tasks"]:
        if not t["done"] and t["date"] < today:
            t.setdefault("moved_from", t["date"])
            t["date"] = today
            moved = True
    return moved


def _load_rolled() -> dict:
    data = _load()
    if _rollover(data):
        _save(data)
    return data


def _save(data: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = DATA_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(DATA_FILE)


# ---------------------------------------------------------------- מודלים
class TaskIn(BaseModel):
    date: Date
    title: str = Field(min_length=1, max_length=200)
    time: str | None = None
    done: bool = False
    color: int = 0


class TaskPatch(BaseModel):
    date: Date | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    time: str | None = None
    clear_time: bool = False
    done: bool | None = None
    color: int | None = None


class Settings(BaseModel):
    name: str = Field(default="", max_length=40)
    sound: Literal["chime", "bell", "pop", "none"] = "chime"
    volume: float = Field(default=0.7, ge=0, le=1)
    remind_before: int = Field(default=0, ge=0, le=120)
    notifications: bool = True


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class HelpIn(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=30)
    today: date
    now: str = "00:00"


def _check_time(value: str | None) -> str | None:
    if value in (None, ""):
        return None
    if not TIME_RE.match(value):
        raise HTTPException(422, "שעה לא תקינה (צריך HH:MM)")
    return value


app = FastAPI(title="Quick Tasks")


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.get("/api/tasks")
def list_tasks(start: date, end: date) -> list[dict]:
    with _lock:
        tasks = _load_rolled()["tasks"]
    s, e = start.isoformat(), end.isoformat()
    return sorted(
        (t for t in tasks if s <= t["date"] <= e),
        key=lambda t: (t["date"], t["time"] is None, t["time"] or "", t["created"]),
    )


@app.post("/api/tasks", status_code=201)
def create_task(body: TaskIn) -> dict:
    task = {
        "id": uuid.uuid4().hex[:12],
        "date": body.date.isoformat(),
        "time": _check_time(body.time),
        "title": body.title.strip(),
        "done": body.done,
        "color": body.color,
        "created": datetime.now().isoformat(timespec="seconds"),
    }
    with _lock:
        data = _load()
        data["tasks"].append(task)
        _save(data)
    return task


@app.patch("/api/tasks/{task_id}")
def update_task(task_id: str, body: TaskPatch) -> dict:
    with _lock:
        data = _load()
        task = next((t for t in data["tasks"] if t["id"] == task_id), None)
        if task is None:
            raise HTTPException(404, "המשימה לא נמצאה")
        if body.date is not None:
            task["date"] = body.date.isoformat()
            task.pop("moved_from", None)
        if body.title is not None:
            task["title"] = body.title.strip()
        if body.clear_time:
            task["time"] = None
        elif body.time is not None:
            task["time"] = _check_time(body.time)
        if body.done is not None:
            task["done"] = body.done
        if body.color is not None:
            task["color"] = body.color
        _save(data)
    return task


@app.delete("/api/tasks/{task_id}", status_code=204)
def delete_task(task_id: str) -> None:
    with _lock:
        data = _load()
        data["tasks"] = [t for t in data["tasks"] if t["id"] != task_id]
        _save(data)


@app.get("/api/settings")
def get_settings() -> dict:
    with _lock:
        return _load()["settings"]


@app.put("/api/settings")
def put_settings(body: Settings) -> dict:
    with _lock:
        data = _load()
        data["settings"] = body.model_dump()
        _save(data)
    return data["settings"]


# ---------------------------------------------------------------- HelpTask
HELP_PROMPT = """את/ה HelpTask, עוזר קטן, נחמד ושמח שעוזר לתכנן את השבוע בלוח משימות פשוט.
עונים תמיד בעברית, בקצרה (עד 3-4 משפטים), בטון חם ומעודד, בלשון מכובדת ונקייה.
בלוח: לכל יום רשימת משימות; לכל משימה כותרת קצרה ושעה לא חובה (שעה = יהיה צליל התראה).
היום: {today} ({weekday}), השעה עכשיו {now}.
המשימות הקיימות ב-14 הימים הקרובים (תאריך, שעה, כותרת, בוצע):
{tasks}

כשהמשתמש מבקש לקבוע / לסדר / להוסיף משימות - מציעים משימות מדויקות. לא ממציאים משימות שלא ביקש.
כדאי לפזר עומס, להימנע מהתנגשויות שעה עם משימות קיימות, ולא לשבץ בשבת (מכניסת שבת ביום שישי אחר הצהריים ועד מוצאי שבת).
אין לתת פסיקות הלכה. בשאלות כאלה מפנים בנימוס לרב.
מחזירים JSON בלבד, בדיוק במבנה:
{{"reply": "טקסט התשובה", "suggestions": [{{"date": "YYYY-MM-DD", "time": "HH:MM או null", "title": "כותרת קצרה"}}]}}
אם אין מה להציע - suggestions היא רשימה ריקה. ההצעות לא נשמרות עד שהמשתמש לוחץ "הוסף"."""

WEEKDAYS = ["שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת", "ראשון"]


def _openai_client():
    key = os.getenv("OPENAI_API_KEY", "").strip()
    if not key:
        raise HTTPException(400, {"code": "missing_api_key", "message": "חסר OPENAI_API_KEY בקובץ .env"})
    try:  # ברשתות עם סינון: אימות מול מאגר התעודות של Windows (כמו ב-My Tasks)
        import truststore

        truststore.inject_into_ssl()
    except ImportError:
        pass
    from openai import OpenAI

    return OpenAI(api_key=key, timeout=60, max_retries=2)


@app.post("/api/helptask")
def helptask(body: HelpIn) -> dict:
    client = _openai_client()
    with _lock:
        tasks = _load_rolled()["tasks"]
    s, e = body.today.isoformat(), (body.today + timedelta(days=14)).isoformat()
    upcoming = sorted((t for t in tasks if s <= t["date"] <= e), key=lambda t: (t["date"], t["time"] or ""))
    lines = "\n".join(f"- {t['date']} {t['time'] or '--:--'} {t['title']}{' (בוצע)' if t['done'] else ''}" for t in upcoming)
    system = HELP_PROMPT.format(
        today=s, weekday=WEEKDAYS[body.today.weekday()], now=body.now, tasks=lines or "(אין עדיין משימות)"
    )
    try:
        resp = client.chat.completions.create(
            model=MODEL,
            messages=[{"role": "system", "content": system}, *[m.model_dump() for m in body.messages]],
            response_format={"type": "json_object"},
        )
    except Exception as exc:  # noqa: BLE001 - מחזירים הודעה ברורה לממשק
        raise HTTPException(502, {"code": "ai_error", "message": f"HelpTask לא הצליח לענות: {type(exc).__name__}"}) from exc
    try:
        out = json.loads(resp.choices[0].message.content or "{}")
    except ValueError:
        out = {"reply": resp.choices[0].message.content or "", "suggestions": []}
    suggestions = []
    for sug in out.get("suggestions") or []:
        try:
            d = date.fromisoformat(str(sug.get("date")))
            t = sug.get("time")
            t = t if isinstance(t, str) and TIME_RE.match(t) else None
            title = str(sug.get("title", "")).strip()[:200]
            if title:
                suggestions.append({"date": d.isoformat(), "time": t, "title": title})
        except (ValueError, AttributeError):
            continue
    return {"reply": str(out.get("reply", "")).strip(), "suggestions": suggestions[:12]}


# ---------------------------------------------------------------- ממשק
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        file = (DIST / path).resolve()
        if path and file.is_file() and DIST.resolve() in file.parents:
            return FileResponse(file)
        return FileResponse(DIST / "index.html")


if __name__ == "__main__":
    import uvicorn

    print(f"Quick Tasks: http://127.0.0.1:{PORT}")
    uvicorn.run(app, host="127.0.0.1", port=PORT)
