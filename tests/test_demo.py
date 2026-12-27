"""ההדגמה מחליפה רק את המודל, ולכן התסריט שלה חייב לעבור בכל הכללים האמיתיים, בכל יום בשבוע."""

from datetime import date, timedelta

import demo
import pytest
import server
from conftest import FrozenDate


@pytest.mark.parametrize("offset", range(7))
def test_demo_story_works_every_day_of_the_week(client, board, monkeypatch, offset):
    today = date(2026, 12, 27) + timedelta(days=offset)
    FrozenDate.current = today
    monkeypatch.setattr(server, "DEMO", True)
    server._save(demo.seed(today))

    def say(text, **extra):
        return client.post("/api/helptask", json={"messages": [{"role": "user", "content": text}], "today": today.isoformat(), **extra}).json()["proposals"]

    move, delete, add = say("תסדר לי את מחר")
    assert [p["status"] for p in (move, delete, add)] == ["pending"] * 3
    client.post(f"/api/proposals/{move['id']}/reject", json={"reason": "יש לי חוג ב-16:00"})
    [better] = say("מה אפשר במקום?", revises=move["id"])
    assert better["after"]["time"] == "17:30" and better["revises"] == move["id"]
    assert client.post(f"/api/proposals/{better['id']}/approve", json={}).status_code == 200
    assert board()["תור לרופא שיניים"]["time"] == "17:30"
    assert "blocked" in [p["status"] for p in say("תכניס לי סידורים לשבת")]
