"""Standalone development lab. No account connection or action execution."""
import math
import os
import time
from pathlib import Path

import tiktoken
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, Response
from langsmith import tracing_context
from pydantic import Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

import companion as c
from accounts import Input, Schedule
from agent import planner

lab = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
lab.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])


@lab.middleware("http")
async def local_only(request: Request, next_handler):
    if request.client.host not in ("127.0.0.1", "::1"):
        return Response(status_code=403)
    if request.method != "GET" and request.headers.get("x-emotion-lab") != "1":
        return Response(status_code=403)
    result = await next_handler(request)
    result.headers["Cache-Control"] = "no-store"
    result.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        "frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
    return result


@lab.get("/")
def index():
    return FileResponse(Path(__file__).with_name("lab.html"))


@lab.get("/lab.js")
def script():
    return FileResponse(Path(__file__).with_name("lab.js"), media_type="text/javascript")


@lab.get("/status")
def status():
    return {"cloud": bool(os.getenv("OPENAI_API_KEY")), "model": c.settings().llm_model}


class Experiment(Input):
    question: str = Field(min_length=1, max_length=300, pattern=r"\S")
    passage: str = Field(min_length=1, max_length=1200, pattern=r"\S")
    temperature: float = Field(ge=0, le=2)
    top_p: float = Field(gt=0, le=1)
    size: int = Field(ge=32, le=256)
    overlap: int = Field(ge=0, le=128)
    k: int = Field(ge=1, le=8)
    threshold: float = Field(ge=0, le=1)
    limit: int = Field(ge=64, le=1000)
    rag: bool = Field(strict=True)
    cloud: bool = Field(False, strict=True)


def cosine(a, b):
    return sum(x*y for x, y in zip(a, b)) / (math.hypot(*a) * math.hypot(*b) or 1)


def sampling(temperature, top_p):
    """Fixed, synthetic next-token logits. These do not come from the chat model."""
    weights = [1.0] + [math.exp(x/temperature) if temperature else 0 for x in (-0.45, -0.9, -1.3)]
    keep = []
    for w in weights:
        keep.append(w if sum(keep) < top_p * sum(weights) else 0)
    return [w / sum(keep) for w in keep]


class Trace(Input):
    command: str = Field(max_length=250, min_length=1)


@lab.post("/trace")
def trace(data: Trace):
    state = {"cloud": False, "text": data.command, "schedule": Schedule(
        quietStart="22:00", quietEnd="06:00", items={})}
    steps = []
    try:
        with tracing_context(enabled=False):
            for updates in planner.stream(state, stream_mode="updates"):
                for name, changes in updates.items():
                    steps.append({"node": name, "output": changes or {}})
    except (KeyError, ValueError, TypeError):
        raise HTTPException(422, "Try Goal: Read 10 pages; breakfast at 08:30")
    return steps


@lab.post("/run")
def run(data: Experiment):
    start = time.monotonic()
    if data.cloud and not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(503, "OpenAI key missing")
    if data.overlap > data.size // 2:
        raise HTTPException(422, "Overlap must be at most half the chunk size.")
    cfg = c.settings().model_copy(update=dict(temperature=data.temperature, top_p=data.top_p,
        chunk_size=data.size, chunk_overlap=data.overlap, retrieval_top_k=data.k,
        similarity_threshold=data.threshold, max_output_tokens=data.limit, max_retries=0))
    try:
        enc = tiktoken.get_encoding("cl100k_base")
    except Exception as exc:
        raise HTTPException(503, "Cache the cl100k_base vocabulary first. See README.") from exc
    ids = enc.encode_ordinary(data.question)
    parts = list(c.chunks(data.passage, cfg, enc))
    texts = [data.question, *parts]
    try:
        query, *vectors = c.vectors(texts, cfg, data.cloud)
        ranked = sorted([dict(id=i, text=text, score=cosine(query, vector),
                              tokens=len(enc.encode_ordinary(text)))
                         for i, (text, vector) in enumerate(zip(parts, vectors), 1)],
                        key=lambda row: -row["score"])
        sources = [{"id": r["id"], "text": r["text"]} for r in ranked
                   if r["score"] >= data.threshold][:data.k] if data.rag else []
        ask = c.Ask(question=data.question)
        payload = c.chat_payload(ask, cfg, sources, {})
        usage = {}
        if data.cloud:
            result = c.call("chat/completions", payload, cfg)
            answer, cited, _ = c.verify_reply(result, sources)
            usage = result.get("usage") or {}
        else:
            cited = sources[:1]
            answer = cited[0]["text"] if cited else "No context selected."
    except (TypeError, KeyError, IndexError, ValueError) as exc:
        raise HTTPException(502, "Invalid provider output or unrecognized source ID.") from exc
    sample = sorted(enumerate(query), key=lambda item: -abs(item[1]))[:8]
    return dict(
        mode=cfg.llm_model if data.cloud else "Local excerpt",
        encoder=cfg.embedding_model if data.cloud else "Hashed words",
        tokens=[{"id": i, "text": enc.decode([i])} for i in ids],
        dimension=len(query), coordinates=sample, ranked=ranked, sources=[r["id"] for r in sources],
        messages=payload["messages"], answer=answer, cited=[r["id"] for r in cited],
        question_match=round(len(set(c.words(answer)) & set(c.words(data.question))) /
                             max(1, len(set(c.words(data.question)))) * 100),
        input_tokens=usage.get("prompt_tokens"),
        output_tokens=usage.get("completion_tokens"),
        input_estimate=sum(len(enc.encode_ordinary(m["content"])) for m in payload["messages"]),
        embedding_estimate=sum(len(enc.encode_ordinary(t)) for t in texts),
        sampling=sampling(data.temperature, data.top_p),
        ms=round((time.monotonic()-start)*1000))


if __name__ == "__main__":
    load_dotenv(Path(__file__).with_name(".env"))
    uvicorn.run(lab, host="127.0.0.1", port=8010, proxy_headers=False)
