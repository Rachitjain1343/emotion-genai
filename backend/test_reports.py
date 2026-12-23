from datetime import datetime, timezone
import os
import secrets

from fastapi.testclient import TestClient
import pytest
import reports
from accounts import initialize
from main import app


def test_calendar_boundaries():
    for month, day, expected in [(3, 8, 23), (11, 1, 25)]:
        start, end = reports.bounds(reports.Report(days=1, zone="America/New_York"),
                                    datetime(2026, month, day, 16, tzinfo=timezone.utc))
        assert end.timestamp() - start.timestamp() == expected * 3600


def test_association_requires_evidence():
    rows = [dict(average=n, goals=n, habits=2, logged=2) for n in range(1, 6)]
    assert reports.association(rows[:3], "goals")["r"] is None
    assert reports.association(rows, "habits")["r"] is None
    assert reports.association(rows, "goals")["r"] == 1
    rows[0]["average"] = None
    assert reports.association(rows, "goals")["days"] == 4


@pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="Needs test PostgreSQL")
def test_report(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", os.environ["TEST_DATABASE_URL"])
    initialize()
    client = TestClient(app, base_url="http://testserver/v1/", client=("192.0.2.2", 80))
    password = secrets.token_hex(12)
    def auth():
        token = client.post("register", json={"username": secrets.token_hex(6),
                                               "password": password}).json()["token"]
        return {"Authorization": "Bearer " + token}

    a, b = auth(), auth()
    def load(**params):
        return client.post("reports", headers=a, json={"days": 1, **params})

    try:
        assert client.post("reports", json={"days": 1}).status_code == 401
        assert load(zone="invalid/zone").status_code == 422
        assert load().json()["average"] is None
        assert client.post("entries", headers=a, json={"mood":"Happy","rating":6}).status_code == 422
        for rating in [1, 5, None]:
            client.post("entries", headers=a, json={"mood":"Sad","rating":rating,
                                                     "intensity":10,"note":"private note"})
        client.post("entries", headers=b, json={"mood":"Happy","rating":5})
        goal = client.post("goals", headers=a, json={"title":"secret title"}).json()["id"]
        for state in [True, False, True, True]:
            client.patch(f"goals/{goal}", headers=a, json={"done":state})
            assert load().json()["days"][0]["goals"] == int(state)
        client.post("habits", headers=a, json={"habit":"water","status":"done",
                   "day":datetime.now(timezone.utc).date().isoformat()})
        daily = load().json()
        assert daily["average"] == 3 and daily["rated"] == 2
        assert daily["high"]["rating"] == 5 and daily["low"]["rating"] == 1
        assert daily["moods"] == {"Sad": 3} and daily["habits"] == {"water": 1}
        assert load(offset=1).json()["rated"] == 0
        assert len(load(days=7).json()["days"]) == 7
        monkeypatch.setenv("OPENAI_API_KEY", "fake")
        def fake(path, payload, cfg):
            assert "private note" not in str(payload) and "secret title" not in str(payload)
            assert "Sad" in str(payload) and payload["store"] is False
            return {"choices":[{"message":{"content":"Test reflection"}}]}
        monkeypatch.setattr(reports.companion, "call", fake)
        assert client.post("privacy", headers=a, json={"enabled":True}).is_success
        assert load(days=7, cloud=True).json()["reflection"] == "Test reflection"
    finally:
        for user in (a, b):
            assert client.request("DELETE", "account", headers=user, json={"password":password}).is_success
