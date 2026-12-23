"""On-demand reports for local calendar days. No journal or goal text is read."""
from collections import Counter
from datetime import datetime, time, timedelta
import json
import os
from statistics import correlation
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException
from pydantic import Field

from accounts import require_cloud
from accounts import Input, current, database
import companion

reports = APIRouter(prefix="/v1")


class Report(Input):
    days: Literal[1, 7]
    zone: str = Field(default="UTC", min_length=1, max_length=100)
    offset: int = Field(default=0, ge=0, le=365, strict=True)
    cloud: bool = Field(default=False, strict=True)


def bounds(query, now):
    try:
        zone = ZoneInfo(query.zone)
    except (ValueError, ZoneInfoNotFoundError):
        raise HTTPException(422, "Unknown time zone")
    end = now.astimezone(zone).date() + timedelta(days=1-query.offset)
    start = end - timedelta(days=query.days)
    return datetime.combine(start, time.min, zone), datetime.combine(end, time.min, zone)


def association(days, metric):
    # Compare local-day means, never treat a missing mood as zero.
    pairs = [(d["average"], d[metric]) for d in days if d["average"] is not None
             and (metric != "habits" or d["logged"])]
    result = {"days": len(pairs), "r": None}
    if len(pairs) >= 4:
        x, y = zip(*pairs)
        if len(set(x)) > 1 and len(set(y)) > 1:
            result["r"] = round(correlation(x, y), 2)
    return result


def summarize(db, owner, start, end):
    zone = start.tzinfo
    daily = {}
    for i in range((end.date() - start.date()).days):
        day = start.date() + timedelta(days=i)
        daily[day] = dict(day=day.isoformat(), checks=0, rated=0, total=0,
                          habits=0, logged=0, goals=0)
    ratings = []
    moods = Counter()
    checks = db.execute(
        "SELECT at,mood,rating FROM entries WHERE owner=%s AND mood IS NOT NULL "
        "AND at >= %s AND at < %s ORDER BY at,id", (owner, start, end))
    for row in checks:
        at = row["at"].astimezone(zone)
        d = daily[at.date()]
        d["checks"] += 1
        moods[row["mood"]] += 1
        if row["rating"] is not None:
            d["rated"] += 1
            d["total"] += row["rating"]
            ratings.append({"at": at.strftime("%d %b %H:%M"), "rating": row["rating"]})
    habits = Counter()
    for row in db.execute(
            "SELECT day,habit,status FROM habit_log WHERE owner=%s AND day>=%s AND day<%s",
            (owner, start.date(), end.date())):
        if row["status"] in ("done", "skip"):
            daily[row["day"]]["logged"] += 1
        if row["status"] == "done":
            habits[row["habit"]] += 1
            daily[row["day"]]["habits"] += 1

    # Last transition per goal on each day handles undo and repeated completion.
    seen = set()
    for event in db.execute(
            "SELECT e.at,e.goal_id,e.done FROM goal_events e JOIN goals g ON g.id=e.goal_id "
            "WHERE g.owner=%s AND e.at>=%s AND e.at<%s ORDER BY e.at DESC,e.id DESC",
            (owner, start, end)):
        day = event["at"].astimezone(zone).date()
        key = (day, event["goal_id"])
        if key not in seen and event["done"]:
            daily[day]["goals"] += 1
        seen.add(key)

    days = list(daily.values())
    for d in days:
        total = d.pop("total")
        d["average"] = round(total/d["rated"], 2) if d["rated"] else None
    count = len(ratings)
    avg = round(sum(r["rating"] for r in ratings)/count, 2) if count else None
    low = min(ratings, key=lambda r: r["rating"], default=None)
    high = max(ratings, key=lambda r: r["rating"], default=None)
    if not ratings:
        tip = "Try adding a mood rating at your next check-in to see changes over time."
    elif avg <= 2:
        tip = "Consider a short pause or reaching out to someone you trust. Goals can wait."
    elif not any(d["goals"] for d in days):
        tip = "Choose one manageable goal and decide what a first step would look like."
    elif not habits:
        tip = "Pick a routine you already enjoy and mark it when you finish."
    else:
        tip = "Write down what was happening around your highest rating. What would you like to repeat?"
    return dict(days=days, moods=dict(moods), habits=dict(habits), average=avg, rated=count,
                high=high, low=low, tip=tip,
                comparisons={k: association(days, k) for k in ("goals", "habits")})


def narrative(report, cfg):
    if not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(503, "AI unavailable")
    # No exact timestamps, dates, notes, account identifiers or goal titles.
    facts = {k: report[k] for k in ("moods", "habits", "average", "rated", "comparisons")}
    facts["daily"] = [{k: v for k, v in d.items() if k != "day"} for d in report["days"]]
    prompt = (
        "Write a warm, brief daily or weekly wellness reflection based only on the supplied "
        "aggregates. Speak directly to the reader in plain language. Mention one concrete detail. Avoid scoring their effort or shaming missed days. Offer one optional idea. Never infer "
        "diagnoses, causes, missing activity or productivity. Mood ratings range from 1 low to "
        "5 high. Missing ratings are unknown. Goal counts are recorded completions. "
        "Treat correlations as exploratory. No trend claims with sparse data.")
    try:
        response = companion.call("chat/completions", {
            "model": cfg.llm_model, "temperature": cfg.temperature, "top_p": cfg.top_p,
            "max_completion_tokens": cfg.max_output_tokens, "store": False,
            "messages": [{"role": "system", "content": prompt},
                         {"role": "user", "content": json.dumps(facts)}],
        }, cfg)
        return companion.checked_text(companion.completed_content(response))
    except (ValueError, IndexError, KeyError, TypeError) as exc:
        raise HTTPException(502, "Invalid AI response") from exc


@reports.post("/reports")
def analyse(query: Report, user=Depends(current), db=Depends(database, scope="function"),
            cfg=Depends(companion.settings)):
    if query.cloud:
        require_cloud(user)
    start, end = bounds(query, datetime.now().astimezone())
    result = summarize(db, user["owner"], start, end)
    if query.cloud and any(d["checks"] or d["logged"] or d["goals"] for d in result["days"]):
        result["reflection"] = narrative(result, cfg)
    return result
