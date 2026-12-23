import os
import secrets

import pytest
from fastapi.testclient import TestClient

from accounts import initialize
from main import app
from security import origins


def test_limits_and_headers():
    client = TestClient(app, client=("192.0.2.55", 9999))
    assert client.post("/v1/login", content=b"z" * 17000).status_code == 413
    for _ in range(19):
        assert client.post("/v1/login", json={}).status_code in (422, 503)
    response = client.post("/v1/login", json={})
    assert response.status_code == 429
    assert int(response.headers["retry-after"]) > 0
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert client.get("/health").is_success


def test_production_origins(monkeypatch):
    monkeypatch.setenv("WEB_ORIGINS","https://example.com")
    assert origins(True) == ["https://example.com"]
    for item in ["*", "http://example.com", "https://*.example.com", "https://example.com/path"]:
        monkeypatch.setenv("WEB_ORIGINS", item)
        with pytest.raises(ValueError):
            origins(True)


@pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="Needs test PostgreSQL")
def test_privacy(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", os.environ["TEST_DATABASE_URL"])
    monkeypatch.setenv("OPENAI_API_KEY", "test-only")
    initialize()
    c = TestClient(app, client=("192.0.2.88", 8080), base_url="http://testserver/v1/")
    creds = {"username":secrets.token_hex(6), "password":secrets.token_hex(12)}
    def session(route):
        return {"Authorization":"Bearer " + c.post(route,json=creds).json()["token"]}
    first, second = session("register"), session("login")
    assert c.get("ai/status", headers=first).json() == {"cloud":False}
    for path, data in [("reports", {"days":1}), ("ai/ask", {"question":"Hello"}),
                       ("agent/preview", {"text":"Goal: Walk"})]:
        assert c.post(path, headers=first, json={"cloud":True, **data}).status_code == 403
    for enabled in [True,False]:
        assert c.post("privacy", headers=first, json={"enabled":enabled}).is_success
        assert c.get("ai/status", headers=second).json()["cloud"] == enabled
    assert c.post("entries", headers=first, json={"note":"walk"}).is_success
    assert c.post("ai/ask", headers=first, json={"memory":True,"question":"walk"}).is_success
    assert c.delete("vectors",headers=first).json()["removed"] == 1
    assert c.get("history",headers=first).json()["entries"][0]["note"] == "walk"
    assert c.delete("account",headers=first).status_code == 422
    assert c.request("DELETE","account",headers=first,json={"password":"incorrect_pass"}).status_code == 403
    new = secrets.token_hex(15)
    assert c.post("password",headers=first,json={"password":creds["password"],"new_password":new}).is_success
    for h in (first,second):
        assert c.get("history",headers=h).status_code == 401
    assert c.post("login",json=creds).status_code == 401
    creds["password"] = new
    third = session("login")
    assert c.request("DELETE","account",headers=third,json={"password":new}).is_success
    assert c.post("login",json=creds).status_code == 401


def test_failed_commit_does_not_return_logout_success(monkeypatch):
    import psycopg
    import accounts

    # Simulate a write that succeeds until the transaction leaves its context.
    class Pending:
        def execute(self, *args):
            return self

        def fetchone(self):
            return {"owner": 1, "digest": "test"}

    def pending_transaction():
        yield Pending()
        raise psycopg.OperationalError("private database failure")

    monkeypatch.setitem(app.dependency_overrides, accounts.database, pending_transaction)
    c = TestClient(app, client=("192.0.2.152", 1234))
    response = c.post("/v1/logout", headers={"Authorization": "Bearer example"})
    assert response.status_code == 503
    assert response.json() == {"detail": "Storage temporarily unavailable"}
