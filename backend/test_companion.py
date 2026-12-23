import json
import os
import secrets

import psycopg
import pytest
import tiktoken
from fastapi.testclient import TestClient

import companion as c
from accounts import initialize
from main import app


def test_settings_and_unicode():
    with pytest.raises(ValueError):
        c.Settings(chunk_size=32, chunk_overlap=25)
    cfg = c.Settings(chunk_size=32, chunk_overlap=5)
    assert list(c.chunks("  simple    text ", cfg)) == ["simple text"]
    pieces = list(c.chunks("calm 🌞 बहुत अच्छा " * 25, cfg, tiktoken.get_encoding("cl100k_base")))
    assert len(pieces) > 1 and all("�" not in piece for piece in pieces)


def test_no_unverified_sources(monkeypatch):
    monkeypatch.setattr(c, "call", lambda *args: {"choices": [{"message": {
        "content": '{"answer":"Test","citations":[999]}'}}]})
    with pytest.raises(ValueError):
        c.generate(c.Ask(question="test"), c.Settings(), [], {})


@pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="Needs test PostgreSQL")
def test_search(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", os.environ["TEST_DATABASE_URL"])
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    initialize()
    client = TestClient(app, base_url="http://testserver/v1/", client=("192.0.2.3", 80))

    password = secrets.token_hex(12)
    def register():
        res = client.post("register", json={"username": secrets.token_hex(7), "password": password})
        return {"Authorization": "Bearer " + res.json()["token"]}

    a, b = register(), register()
    body = {"question": "walk", "memory": True}
    try:
        assert client.post("privacy", headers=a, json={"enabled":True}).is_success
        assert client.post("ai/ask", json=body).status_code == 401
        assert client.post("ai/ask", headers=a, json={"question": "walk"}).status_code == 422
        assert client.post("ai/ask", headers=a, json={**body, "cloud": True}).status_code == 503
        key = client.post("entries", headers=a, json={"mood": "Calm", "note": "Morning walk"}).json()["id"]
        client.post("entries", headers=b, json={"note": "walk secret"})
        result = client.post("ai/ask", headers=a, json=body).json()
        assert [s["id"] for s in result["sources"]] == [key]
        assert result["counts"] == {"Calm": 1}
        monkeypatch.setenv("OPENAI_API_KEY", "test-only")
        calls = []

        def fake(path, payload, cfg):
            calls.append(path)
            assert "walk secret" not in str(payload)
            if path == "embeddings":
                return {"data": [{"index": i, "embedding": [1.0]*1536} for i in range(len(payload["input"]))]}
            assert payload["temperature"] == cfg.temperature
            context = json.loads(payload["messages"][1]["content"])
            refs = [s["id"] for s in context["excerpts"]]
            return {"choices": [{"message": {"content": json.dumps({"answer": "Example", "citations": refs})}}]}

        monkeypatch.setattr(c, "call", fake)
        private = client.post("ai/ask", headers=a, json={"question": "hi", "cloud": True}).json()
        assert not private["sources"] and not private["counts"] and calls == ["chat/completions"]
        reply = client.post("ai/ask", headers=a, json={**body, "cloud": True}).json()
        assert reply["sources"][0]["id"] == key
        assert calls[-2:] == ["embeddings", "chat/completions"]
        with psycopg.connect(os.environ["DATABASE_URL"]) as db:
            query = "SELECT count(*) FROM memory_vectors WHERE entry_id=%s"
            assert db.execute(query, (key,)).fetchone()[0] == 2
            client.delete(f"entries/{key}", headers=a)
            assert db.execute(query, (key,)).fetchone()[0] == 0
    finally:
        for auth in (a, b):
            assert client.request("DELETE", "account", headers=auth, json={"password":password}).is_success
