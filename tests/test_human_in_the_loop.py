"""ההבטחה המרכזית: ה-AI לא משנה את הלוח. רק אישור של המשתמש משנה אותו."""

import json
import threading

import pytest
import server


def add(title="לקנות מתנה", date="2026-12-28", **kw):
    return {"type": "add", "title": title, "date": date, "reason": "כי ביקשת", **kw}


@pytest.fixture
def task(client):
    return client.post("/api/tasks", json={"title": "רופא", "date": "2026-12-28", "time": "09:00"}).json()


def decide(client, p, verb, **body):
    return client.post(f"/api/proposals/{p['id']}/{verb}", json=body)


# ---------------------------------------------------------------- שום דבר לא קורה בלי אישור
def test_model_output_never_touches_the_board(client, board, ask, task):
    before = board()
    proposals = ask(add(), {"type": "update", "task_id": task["id"], "time": "16:00"}, {"type": "delete", "task_id": task["id"]})
    assert [p["status"] for p in proposals] == ["pending"] * 3
    assert board() == before


def test_before_and_after_are_shown(ask, task):
    [p] = ask({"type": "update", "task_id": task["id"], "time": "16:00", "reason": "התנגשות"})
    assert (p["before"]["time"], p["after"]["time"], p["reason"]) == ("09:00", "16:00", "התנגשות")
    assert p["after"]["title"] == "רופא"


def test_approve_add_update_delete(client, board, ask, task):
    a, u = ask(add(time="9:30"), {"type": "update", "task_id": task["id"], "date": "2026-12-29"})
    assert decide(client, a, "approve").json()["status"] == "approved"
    assert decide(client, u, "approve").status_code == 200
    assert board()["לקנות מתנה"]["time"] == "09:30" and board()["רופא"]["date"] == "2026-12-29"
    [d] = ask({"type": "delete", "task_id": task["id"]})
    assert decide(client, d, "approve", confirm_delete=True).status_code == 200
    assert "רופא" not in board()


def test_delete_needs_a_second_confirmation(client, board, ask, task):
    [p] = ask({"type": "delete", "task_id": task["id"]})
    res = decide(client, p, "approve")
    assert res.status_code == 409 and res.json()["detail"]["code"] == "confirm_delete"
    assert "רופא" in board()
    assert decide(client, p, "approve", confirm_delete=True).status_code == 200


def test_human_edit_wins_and_is_recorded(client, board, ask):
    [p] = ask(add(time="10:00"))
    out = decide(client, p, "approve", edits={"title": "מתנה לאמא", "date": "2026-12-30", "time": "17:00", "important": True}).json()
    assert out["status"] == "edited" and out["after"]["time"] == "10:00" and out["final"]["time"] == "17:00"
    assert board()["מתנה לאמא"]["important"] is True


# ---------------------------------------------------------------- אישור תקף פעם אחת, ורק למה שהוצג
def test_double_click_runs_once(client, board, ask):
    [p] = ask(add())
    codes = []
    threads = [threading.Thread(target=lambda: codes.append(decide(client, p, "approve").status_code)) for _ in range(8)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sorted(codes) == [200] + [409] * 7 and len(board()) == 1


def test_stale_approval_is_refused(client, board, ask, task):
    [p] = ask({"type": "update", "task_id": task["id"], "time": "16:00"})
    client.patch(f"/api/tasks/{task['id']}", json={"time": "11:00"})
    res = decide(client, p, "approve")
    assert res.status_code == 409 and res.json()["detail"]["code"] == "stale"
    assert board()["רופא"]["time"] == "11:00"
    assert client.get("/api/proposals").json()[0]["status"] == "expired"


def test_undo_restores_everything(client, board, ask, task):
    client.patch(f"/api/tasks/{task['id']}", json={"important": True})
    original = board()
    for action, body in [({"type": "update", "task_id": task["id"], "time": "16:00"}, {}), ({"type": "delete", "task_id": task["id"]}, {"confirm_delete": True}), (add(), {})]:
        [p] = ask(action)
        assert decide(client, p, "approve", **body).status_code == 200
        assert board() != original
        assert decide(client, p, "undo").json()["status"] == "undone"
        assert board() == original


def test_undo_does_not_overwrite_later_changes(client, board, ask, task):
    [p] = ask({"type": "update", "task_id": task["id"], "time": "16:00"})
    decide(client, p, "approve")
    client.patch(f"/api/tasks/{task['id']}", json={"title": "רופא שיניים"})
    assert decide(client, p, "undo").status_code == 409
    assert "רופא שיניים" in board()


# ---------------------------------------------------------------- כללי בטיחות, לפני שהמשתמש בכלל רואה כפתור
@pytest.mark.parametrize("action, why", [
    (add(date="2026-12-01"), "עבר"),
    (add(date="2027-01-02"), "שבת"),
    (add(date="2027-01-01", time="16:00"), "שבת"),
    (add(date="מחר"), "תאריך"),
    (add(title=""), "כותרת"),
    ({"type": "delete", "task_id": "made-up"}, "לא נמצאה"),
])
def test_guardrails_block_and_log(client, board, ask, action, why):
    [p] = ask(action)
    assert p["status"] == "blocked" and why in p["blocked_by"]
    assert decide(client, p, "approve", confirm_delete=True).status_code == 409
    assert board() == {}


def test_garbage_from_the_model_is_ignored(ask, task):
    assert ask("text", None, {"type": "drop_table"}, {"type": "update", "task_id": task["id"]}) == []
    assert len(ask(*[add(title=f"משימה {i}") for i in range(40)])) == 12


def test_conflict_warning_follows_the_live_board(client, ask, task):
    [p] = ask(add(time="09:00"))
    assert "רופא" in p["warnings"][0]
    client.delete(f"/api/tasks/{task['id']}")
    assert client.get("/api/proposals").json()[0]["warnings"] == []


# ---------------------------------------------------------------- הסיבה חוזרת למודל
def test_rejection_reason_reaches_the_model(client, board, ask):
    [p] = ask(add(time="16:00"))
    assert decide(client, p, "reject", reason="יש לי חוג ב-16:00").json()["status"] == "rejected"
    history = [{"role": "user", "content": "א"}, {"role": "assistant", "content": "הנה", "proposals": [p["id"]]}, {"role": "user", "content": "מה במקום?"}]
    [new] = ask(add(time="17:30"), messages=history, revises=p["id"])
    assert new["revises"] == p["id"]
    seen = json.loads(ask.sent[2]["content"])["actions"][0]
    assert (seen["status"], seen["reject_reason"]) == ("rejected", "יש לי חוג ב-16:00")
    ask()  # שיחה חדשה לגמרי: הסיבה עדיין בהנחיות
    assert "יש לי חוג ב-16:00" in ask.sent[0]["content"]
    assert board() == {}


def test_revision_replaces_the_pending_proposal(client, ask):
    [old] = ask(add(time="10:00"))
    [new] = ask(add(time="12:00", replaces=old["id"]))
    status = {p["id"]: p["status"] for p in client.get("/api/proposals").json()}
    assert status == {old["id"]: "superseded", new["id"]: "pending"}


def test_pending_proposals_survive_a_restart(client, ask):
    [p] = ask(add())
    assert json.loads(server.DATA_FILE.read_text(encoding="utf-8"))["proposals"][0]["id"] == p["id"]
    assert decide(client, p, "approve").status_code == 200


# ---------------------------------------------------------------- תקלות במודל
def test_missing_key_and_broken_json(client, monkeypatch):
    body = {"messages": [{"role": "user", "content": "היי"}], "today": "2026-12-27"}
    res = client.post("/api/helptask", json=body)
    assert res.status_code == 400 and res.json()["detail"]["code"] == "missing_api_key"
    monkeypatch.setattr(server, "_ask_model", lambda m: "סתם טקסט")
    assert client.post("/api/helptask", json=body).json() == {"reply": "סתם טקסט", "proposals": []}
    monkeypatch.setattr(server, "_ask_model", lambda m: "[1]")
    assert client.post("/api/helptask", json=body).json()["proposals"] == []


def test_falls_back_when_the_model_has_no_schema_support(monkeypatch):
    import httpx
    import openai
    from types import SimpleNamespace as N

    formats = []

    def create(**kw):
        formats.append(kw["response_format"]["type"])
        if len(formats) == 1:
            raise openai.BadRequestError("no", response=httpx.Response(400, request=httpx.Request("POST", "http://x")), body=None)
        return N(choices=[N(message=N(content="{}"))])

    monkeypatch.setattr(server, "_openai_client", lambda: N(chat=N(completions=N(create=create))))
    assert server._ask_model([]) == "{}" and formats == ["json_schema", "json_object"]
