"""Two-stage action planner. Only the authenticated decision endpoint writes goals."""
import json
import os
import re
import secrets
from typing import Literal, TypedDict

from fastapi import APIRouter, Depends, HTTPException
from langgraph.graph import END, START, StateGraph
from langsmith import tracing_context
from psycopg.types.json import Jsonb
from pydantic import Field

import companion
from accounts import require_cloud
from accounts import Goal, Input, Reminder, Schedule, add_goal, current, database, save_routine
from planning import Move, draft_goal, suggest_reminder

agent = APIRouter(prefix="/v1/agent")


class PlanRequest(Input):
    text: str = Field(min_length=1, max_length=500, pattern=r"\S")
    cloud: bool = Field(False, strict=True)


class Decision(Input):
    ticket: str = Field(min_length=20, max_length=100)
    choice: Literal["confirm", "cancel"]


class State(TypedDict, total=False):
    text: str
    cloud: bool
    schedule: Schedule
    calls: list[dict]
    actions: list[dict]


def local(state: State):
    calls = []
    for raw in state["text"].split(";"):
        part = raw.strip()
        goal = re.fullmatch(r"(?:add (?:a )?goal|goal)\s*:?\s+(.+)", part, re.I)
        move = re.fullmatch(
            r"(?:remind me (?:about |to have |to drink )?)?([a-z]+) at "
            r"([0-9]{1,2})(?::([0-9]{2}))?\s*(am|pm)?", part, re.I)
        if goal:
            calls.append({"name": "draft_goal", "arguments": {"title": goal[1]}})
        elif move:
            hour = int(move[2])
            if move[4]:
                if not 1 <= hour <= 12:
                    raise ValueError("Invalid 12-hour time")
                hour = hour % 12 + (12 if move[4].lower() == "pm" else 0)
            elif not move[3]:
                raise ValueError("Specify minutes or AM/PM")
            calls.append({"name": "suggest_reminder", "arguments": {
                "habit": move[1].lower(), "time": f"{hour:02}:{move[3] or '00'}"}})
        else:
            raise ValueError("Unsupported command")
    return {"calls": calls}


def model(state: State):
    if not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(503, "Cloud planning unavailable")
    cfg = companion.settings()
    tools = [
        {"type": "function", "function": {"name": name, "description": purpose,
                                           "parameters": schema.model_json_schema()}}
        for name, purpose, schema in [
            ("draft_goal", "Draft one requested goal.", Goal),
            ("suggest_reminder", "Enable a daily routine at a specific local 24-hour HH:MM time.", Move),
        ]
    ]
    result = companion.call("chat/completions", {
        "model": cfg.llm_model, "temperature": 0, "store": False, "tools": tools,
        "max_completion_tokens": cfg.max_output_tokens,
        "messages": [
            {"role": "system", "content": "Propose only explicitly requested actions. At most one goal "
             "and one reminder. Never assume an unspecified time or perform a deletion. "
             "For ambiguous or unsupported requests return no calls."},
            {"role": "user", "content": state["text"]},
        ],
    }, cfg)
    message = result["choices"][0]["message"]
    return {"calls": [{"name": c["function"]["name"], "arguments": json.loads(c["function"]["arguments"])}
                      for c in message.get("tool_calls", [])]}


def validate(state: State):
    calls = state["calls"]
    if not 1 <= len(calls) <= 2 or len({c["name"] for c in calls}) != len(calls):
        raise ValueError("Expected one action per kind")
    for call in calls:
        schema = {"draft_goal": Goal, "suggest_reminder": Move}[call["name"]]
        schema.model_validate(call["arguments"])
    return {"actions": []}


def plan_goal(state: State):
    for call in state["calls"]:
        if call["name"] == "draft_goal":
            return {"actions": [{"kind": "goal", **draft_goal(**call["arguments"])}]}
    return {}


def plan_time(state: State):
    for call in state["calls"]:
        if call["name"] == "suggest_reminder":
            slot = suggest_reminder(**call["arguments"], schedule=state["schedule"])
            return {"actions": [*state["actions"], {"kind": "reminder", **slot}]}
    return {}


graph = StateGraph(State)
for node in (local, model, validate, plan_goal, plan_time):
    graph.add_node(node)
graph.add_conditional_edges(START, lambda state: "model" if state["cloud"] else "local")
graph.add_edge("local", "validate")
graph.add_edge("model", "validate")
graph.add_edge("validate", "plan_goal")
graph.add_edge("plan_goal", "plan_time")
graph.add_edge("plan_time", END)
planner = graph.compile()


def read_schedule(db, owner):
    row = db.execute("SELECT settings FROM routine_settings WHERE owner=%s",
                     (owner,)).fetchone()
    return Schedule.model_validate(row["settings"]) if row else Schedule(
        quietStart="22:00", quietEnd="06:00", items={})


@agent.post("/preview")
def preview(data: PlanRequest, user=Depends(current), db=Depends(database, scope="function")):
    if data.cloud:
        require_cloud(user)
    schedule = read_schedule(db, user["owner"])
    try:
        with tracing_context(enabled=False):
            actions = planner.invoke({"text": data.text, "cloud": data.cloud,
                                      "schedule": schedule})["actions"]
    except (ValueError, TypeError, KeyError, IndexError, AttributeError):
        raise HTTPException(422, "Use one goal and/or one supported routine with a time")
    ticket = secrets.token_urlsafe(24)
    db.execute("DELETE FROM pending_actions WHERE expires<=now()")
    db.execute(
        "INSERT INTO pending_actions(session_digest,ticket,proposal,prior_schedule) "
        "VALUES (%s,%s,%s,%s) ON CONFLICT(session_digest) DO UPDATE SET ticket=excluded.ticket, "
        "proposal=excluded.proposal, prior_schedule=excluded.prior_schedule, expires=excluded.expires",
        (user["digest"], ticket, Jsonb(actions), Jsonb(schedule.model_dump())),
    )
    return {"actions": actions, "ticket": ticket}


@agent.post("/decision")
def decide(data: Decision, user=Depends(current), db=Depends(database, scope="function")):
    row = db.execute(
        "DELETE FROM pending_actions WHERE session_digest=%s AND ticket=%s AND expires>now() "
        "RETURNING proposal,prior_schedule", (user["digest"], data.ticket)).fetchone()
    if not row:
        raise HTTPException(409, "Preview expired or already handled")
    if data.choice == "cancel":
        return {"applied": False}
    # Acquire the owner lock before any goal insert takes a foreign-key lock.
    db.execute("SELECT id FROM accounts WHERE id=%s FOR UPDATE", (user["owner"],))
    for action in row["proposal"]:
        if action["kind"] == "goal":
            add_goal(Goal(title=action["title"]), user, db)
        elif action["kind"] == "reminder":
            schedule = read_schedule(db, user["owner"])
            if row["prior_schedule"] != schedule.model_dump():
                raise HTTPException(409, "Schedule changed. Preview again.")
            schedule.items[action["habit"]] = Reminder(time=action["time"], enabled=True)
            save_routine(schedule, user, db)
        else:
            raise HTTPException(409, "Unknown action")
    return {"applied": True}
