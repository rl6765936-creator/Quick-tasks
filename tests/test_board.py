import json
from datetime import date

import server
from conftest import FrozenDate


def test_old_data_file_still_opens(client, board):
    server.DATA_DIR.mkdir(parents=True, exist_ok=True)
    old = {"tasks": [{"id": "o", "date": "2026-12-24", "time": None, "title": "ישן", "done": False, "color": 0, "created": "x"}], "settings": {"name": "דוד", "sound": "bell"}}
    server.DATA_FILE.write_text(json.dumps(old), encoding="utf-8")
    assert board()["ישן"]["date"] == "2026-12-27"
    settings = client.get("/api/settings").json()
    assert settings["sound"] == "bell" and settings["shabbat_mode"] is True


def test_blank_and_long_titles_are_refused(client):
    for title in ("   ", "x" * 201):
        assert client.post("/api/tasks", json={"date": "2026-12-28", "title": title}).status_code == 422


def test_friday_rolls_over_to_sunday(client, board):
    client.post("/api/tasks", json={"date": "2027-01-01", "title": "שישי"})
    FrozenDate.current = date(2027, 1, 2)
    assert board()["שישי"]["date"] == "2027-01-03"


def test_snooze_is_cleared_when_the_task_moves(client):
    t = client.post("/api/tasks", json={"date": "2026-12-28", "time": "10:00", "title": "א"}).json()
    url = f"/api/tasks/{t['id']}"
    assert client.patch(url, json={"snoozed_until": "2026-12-28T10:05:00"}).json()["time"] == "10:00"
    assert "snoozed_until" not in client.patch(url, json={"time": "11:00"}).json()


def test_nice_task_moves_to_a_day_once(client, board):
    item = client.post("/api/nice", json={"title": "עוגה", "important": True}).json()
    url = f"/api/nice/{item['id']}/move"
    assert client.post(url, json={"date": "2026-12-29"}).status_code == 200
    assert client.post(url, json={"date": "2026-12-29"}).status_code == 404
    assert client.get("/api/nice").json() == [] and board()["עוגה"]["important"]


def test_daily_backup_keeps_two_weeks(client):
    client.post("/api/tasks", json={"date": "2026-12-28", "title": "א"})
    server.BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    for i in range(1, 21):
        (server.BACKUP_DIR / f"quick-tasks-2026-11-{i:02d}.json").write_text("{}")
    client.get("/api/nice")
    names = sorted(f.name for f in server.BACKUP_DIR.iterdir())
    assert len(names) == server.BACKUP_KEEP and names[-1] == "quick-tasks-2026-12-27.json"
