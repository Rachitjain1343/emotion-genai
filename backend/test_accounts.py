import os
import secrets

import pytest
from fastapi.testclient import TestClient
from accounts import initialize
from main import app


@pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="Needs test PostgreSQL")
def test_accounts(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", os.environ["TEST_DATABASE_URL"])
    initialize()
    client = TestClient(app, base_url="http://testserver/v1/", client=("192.0.2.1", 80))
    assert client.get("history").status_code == 401

    def credentials():
        return {"username": secrets.token_hex(8), "password": secrets.token_urlsafe(20)}

    def auth(route, data):
        response = client.post(route, json=data)
        assert response.is_success, response.status_code
        return {"Authorization": "Bearer " + response.json()["token"]}

    data = credentials()
    a = auth("register", data)
    other_data = credentials()
    b = auth("register", other_data)
    try:
        assert client.post("register", json=data).status_code == 409
        assert client.post("login", json={**data, "password": "incorrect1234"}).status_code == 401
        for invalid in [{}, {"mood": "Sad", "intensity": 11}, {"note": "a", "owner": 1}]:
            assert client.post("entries", headers=a, json=invalid).status_code == 422
        entry = client.post("entries", headers=a, json={"mood": "Calm", "intensity": 5}).json()["id"]
        client.post("entries", headers=a, json={"note": "fictional"})
        goal = client.post("goals", headers=a, json={"title": "Walk"}).json()["id"]
        schedule = {"quietStart": "22:00", "quietEnd": "06:00",
                    "items": {"snack": {"time": "16:30", "enabled": True}}}
        assert client.post("routine", headers=a, json=schedule).is_success
        assert client.post("routine", headers=a, json={**schedule, "quietEnd": "25:01"}).status_code == 422
        mark = {"habit": "snack", "day": "2026-01-03", "status": "done"}
        assert client.post("habits", headers=a, json={**mark, "status": "later"}).status_code == 422
        for status in ("skip", "done", "done"):
            assert client.post("habits", headers=a, json={**mark, "status": status}).is_success
        assert client.get("history", headers=b).json() == {"entries": [], "goals": [], "marks": [], "routine": None}
        assert client.delete(f"entries/{entry}", headers=b).status_code == 404
        assert client.delete(f"goals/{goal}", headers=b).status_code == 404
        assert client.patch(f"goals/{goal}", headers=b, json={"done": True}).status_code == 404
        assert client.patch(f"goals/{goal}", headers=a, json={"done": True}).is_success
        other = auth("login", data)
        client.post("logout", headers=other)
        assert client.get("history", headers=other).status_code == 401
        second = auth("login", data)
        saved = client.get("history", headers=second).json()
        assert saved["entries"][0]["note"] == "fictional"
        assert saved["entries"][1]["intensity"] == 5
        assert saved["routine"] == schedule
        assert saved["marks"] == [{**mark, "snooze": None}]
        assert client.post("habits", headers=second, json={**mark, "status": "reset"}).is_success
        assert client.get("history", headers=a).json()["marks"] == []
        assert saved["goals"][0]["done"]
        assert client.delete(f"entries/{entry}", headers=second).is_success
        assert client.delete(f"goals/{goal}", headers=second).is_success
    finally:
        for headers, cred in ((a, data), (b, other_data)):
            assert client.request("DELETE", "account", headers=headers, json={"password":cred["password"]}).is_success
    assert client.get("history", headers=second).status_code == 401
