import asyncio
import json
import os
from pathlib import Path
import secrets
import sys

import psycopg
import pytest
from fastapi.testclient import TestClient
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

from accounts import initialize, Schedule
import agent
from main import app


def test_stdio_tools():
    async def run():
        server = StdioServerParameters(command=sys.executable,
                                       args=[str(Path(__file__).with_name("mcp_server.py"))])
        async with stdio_client(server) as (read, write):
            async with ClientSession(read, write) as client:
                await client.initialize()
                tools = await client.list_tools()
                assert {t.name for t in tools.tools} == {"draft_goal", "suggest_reminder"}
                goal = await client.call_tool("draft_goal", {"title": "  Study  SQL "})
                assert json.loads(goal.content[0].text)["title"] == "Study SQL"
                slot = await client.call_tool("suggest_reminder", {
                    "habit": "breakfast", "time": "23:00",
                    "schedule": {"items": {}, "quietStart": "22:00", "quietEnd": "06:00"}})
                assert json.loads(slot.content[0].text)["time"] == "06:00"
    asyncio.run(run())


def test_model_calls(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-only")
    call = {"name": "draft_goal", "arguments": '{"title":"Read"}'}

    def fake(path, payload, cfg):
        assert payload["store"] is False and len(payload["tools"]) == 2
        assert "22:45" not in json.dumps(payload)
        return {"choices": [{"message": {"tool_calls": [{"function": call}]}}]}
    monkeypatch.setattr(agent.companion, "call", fake)
    state = {"text": "Help me set a reading goal", "cloud": True,
             "schedule": Schedule(items={}, quietStart="22:45", quietEnd="06:00")}
    assert agent.planner.invoke(state)["actions"] == [{"kind": "goal", "title": "Read"}]
    call["name"] = "delete_account"
    with pytest.raises(KeyError):
        agent.planner.invoke(state)


@pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="Needs test PostgreSQL")
def test_confirmation(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", os.environ["TEST_DATABASE_URL"])
    initialize()
    client = TestClient(app, base_url="http://testserver/v1/", client=("192.0.2.4", 80))
    credentials = {"username": secrets.token_hex(8), "password": secrets.token_hex(12)}

    def auth(route):
        token = client.post(route, json=credentials).json()["token"]
        return {"Authorization": "Bearer " + token}

    a, b = auth("register"), auth("login")
    def preview():
        return client.post("agent/preview", headers=a, json={"text": "Goal: Walk; lunch at 08:00"}).json()

    def decide(plan, choice="confirm", headers=a):
        return client.post("agent/decision", headers=headers, json={"ticket":plan["ticket"],"choice":choice})

    def history():
        return client.get("history", headers=a).json()

    try:
        assert client.post("agent/preview", json={"text": "Goal: Run"}).status_code == 401
        for invalid in ["lunch at 24:00", "Goal: Walk; Goal: Run", "unsupported at 08:00"]:
            assert client.post("agent/preview", headers=a, json={"text": invalid}).status_code == 422
        plan = preview()
        assert plan["actions"][1]["time"] == "08:01"
        assert history()["goals"] == [] and history()["routine"] is None
        assert decide(plan, headers=b).status_code == 409
        assert decide(plan, "cancel").json() == {"applied": False}
        assert decide(plan).status_code == 409
        old = preview()
        plan = preview()
        assert decide(old).status_code == 409
        client.post("routine", headers=b, json={"quietStart": "21:30", "quietEnd": "06:00", "items": {}})
        assert decide(plan).status_code == 409
        assert history()["goals"] == []
        expired = preview()
        with psycopg.connect(os.environ["DATABASE_URL"]) as db:
            db.execute("UPDATE pending_actions SET expires=now()-interval '1 minute' WHERE ticket=%s",
                       (expired["ticket"],))
        assert decide(expired).status_code == 409
        plan = preview()
        assert decide(plan).json() == {"applied": True}
        assert decide(plan).status_code == 409
        saved = history()
        assert [g["title"] for g in saved["goals"]] == ["Walk"]
        assert saved["routine"]["items"]["lunch"] == {"time": "08:01", "enabled": True}
    finally:
        assert client.request("DELETE", "account", headers=a, json={"password":credentials["password"]}).is_success


def test_local_times():
    def planned(command):
        return agent.planner.invoke({"text": command, "cloud": False, "schedule": Schedule(
            items={}, quietStart="22:00", quietEnd="06:00")})["actions"][0]
    assert planned("Remind me to drink water at 4 pm")["time"] == "16:01"
    assert planned("lunch at 12 pm")["time"] == "12:00"
    assert planned("breakfast at 12 am")["time"] == "06:00"
    with pytest.raises(ValueError):
        planned("breakfast at 17 pm")
