from datetime import datetime

import alerts
import pytest
import server


@pytest.fixture
def ring(monkeypatch):
    monkeypatch.setattr(alerts, "ring", lambda *a: None)

    def tick(now, presence, settings=None, **task):
        t = {"id": "a", "date": now[:10], "time": "10:30", "title": "א", "done": False, **task}
        data = {"tasks": [t], "settings": {**server.DEFAULT_SETTINGS, **(settings or {})}}
        return alerts.tick(lambda: data, server._quiet, presence, "", datetime.fromisoformat(now))

    return tick


def test_rings_once_on_time(ring):
    p = alerts.Presence()
    assert [ring(f"2026-12-23T10:{m}", p) for m in (29, 30, 31)] == [[], ["a@2026-12-23T10:30"], []]
    assert ring("2026-12-23T10:36", p, snoozed_until="2026-12-23T10:36:00") == ["a~2026-12-23T10:36:00"]


def test_stays_quiet_while_a_tab_can_ring(ring):
    p = alerts.Presence()
    p.beat("tab", True, [])
    assert ring("2026-12-23T10:30", p) == []
    p.beat("tab", False, [])  # הלשונית נסגרה
    assert ring("2026-12-23T10:31", p)


def test_quiet_on_shabbat(ring):
    assert ring("2026-12-26T12:00", alerts.Presence(), time="12:00") == []
    assert ring("2026-12-26T21:05", alerts.Presence(), time="21:05")
