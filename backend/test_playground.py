import json

import pytest
from fastapi.testclient import TestClient

import playground as p

base = dict(question="Walk after work?", passage="A walk after work helped." + " Rice and beans." * 18,
            temperature=0.3, top_p=1, size=32, overlap=5, k=1, threshold=0.1, limit=200, rag=True)
client = TestClient(p.lab, base_url="http://localhost", client=("127.0.0.1", 34567))
headers = {"X-Emotion-Lab": "1"}


def test_local_and_controls(monkeypatch):
    monkeypatch.setattr(p.c, "call", lambda *_: pytest.fail("Unexpected paid API request"))
    assert client.post("/run", json=base).status_code == 403
    assert client.post("/run", json=base, headers={**headers,"Host":"other.org"}).status_code == 400
    result = client.post("/run", json=base, headers=headers).json()
    assert result["sources"] == [1] and result["dimension"] == 1024
    assert len(result["ranked"]) >= 2 and result["tokens"]
    assert result["input_tokens"] is None and "walk" in result["answer"]
    assert sum(result["sampling"]) == pytest.approx(1)
    assert p.sampling(0, 1) == [1, 0, 0, 0]
    assert p.sampling(1, .1) == [1, 0, 0, 0]
    off = client.post("/run", json={**base, "rag":False}, headers=headers).json()
    assert not off["sources"] and not json.loads(off["messages"][1]["content"])["excerpts"]
    for change in ({"temperature":3}, {"overlap":20}, {"top_p":0}, {"owner":1}):
        assert client.post("/run", json={**base, **change}, headers=headers).status_code == 422


def test_cloud_contract(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    data = {**base, "cloud":True}
    assert client.post("/run", json=data, headers=headers).status_code == 503
    monkeypatch.setenv("OPENAI_API_KEY", "dummy")

    def fake(route, payload, cfg):
        if route == "embeddings":
            return {"data":[{"index":i,"embedding":[1]*1536} for i in range(len(payload["input"]))]}
        assert payload["temperature"] == .3 and payload["max_completion_tokens"] == 200
        return {"choices":[{"message":{"content":'{"answer":"Walk","citations":[1]}'}}],
                "usage":{"prompt_tokens":153,"completion_tokens":16,"total_tokens":169}}
    monkeypatch.setattr(p.c, "call", fake)
    r = client.post("/run", json=data, headers=headers).json()
    assert r["cited"] == [1] and r["input_tokens"] == 153 and r["dimension"] == 1536


def test_dry_run():
    steps = client.post("/trace", json={"command":"Goal: Walk; lunch at 23:00"}, headers=headers).json()
    assert [step["node"] for step in steps] == ["local","validate","plan_goal","plan_time"]
    assert steps[-1]["output"]["actions"][-1]["time"] == "06:00"
