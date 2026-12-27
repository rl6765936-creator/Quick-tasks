import os
import sys
import tempfile
from datetime import date
from pathlib import Path

import pytest

# לפני הייבוא של server: הבדיקות אף פעם לא נוגעות בתיקיית data האמיתית ולא משתמשות במפתח אמיתי
os.environ["QUICK_DATA_DIR"] = tempfile.mkdtemp(prefix="quick-tasks-tests-")
os.environ["OPENAI_API_KEY"] = ""
os.environ.pop("QUICK_DEMO", None)
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import server  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

SUNDAY = date(2026, 12, 27)


class FrozenDate(date):
    current = SUNDAY

    @classmethod
    def today(cls):
        return cls.current


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    """לוח ריק, והיום הוא יום ראשון 27.12.2026."""
    FrozenDate.current = SUNDAY
    monkeypatch.setattr(server, "date", FrozenDate)
    server.DATA_FILE.unlink(missing_ok=True)
    for f in server.BACKUP_DIR.glob("*"):
        f.unlink()


@pytest.fixture
def client():
    return TestClient(server.app)


@pytest.fixture
def board(client):
    """כל המשימות שבלוח, לפי כותרת."""
    return lambda: {t["title"]: t for t in client.get("/api/tasks", params={"start": "2020-01-01", "end": "2030-01-01"}).json()}


@pytest.fixture
def ask(client, monkeypatch):
    """שולח הודעה ל-HelpTask כשהמודל מחזיר את actions. ההודעות שנשלחו למודל נשמרות ב-ask.sent."""
    import json

    def _ask(*actions, reply="הנה", messages=None, **extra):
        monkeypatch.setattr(server, "_ask_model", lambda m: (setattr(_ask, "sent", m), json.dumps({"reply": reply, "actions": list(actions)}))[1])
        res = client.post("/api/helptask", json={"messages": messages or [{"role": "user", "content": "עזרה"}], "today": "2026-12-27", **extra})
        assert res.status_code == 200, res.text
        return res.json()["proposals"]

    return _ask
