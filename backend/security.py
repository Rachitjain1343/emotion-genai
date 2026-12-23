"""Single-process request limits for the API. Replicas need shared gateway limits."""
from collections import OrderedDict, deque
import os
import time
from urllib.parse import urlsplit

from fastapi.responses import JSONResponse


def origins(production):
    if not production:
        return [f"http://{host}:{port}" for host in ("localhost", "127.0.0.1") for port in (8081, 8082)]
    items = [item.strip() for item in os.getenv("WEB_ORIGINS", "").split(",") if item.strip()]
    for item in items:
        url = urlsplit(item)
        if (url.scheme != "https" or not url.hostname or url.username or "*" in item
                or url.path or url.query or url.fragment):
            raise ValueError("WEB_ORIGINS requires exact HTTPS origins")
    return items


def category(path):
    path = path.rstrip("/")
    if path in ("/v1/login", "/v1/register", "/v1/account", "/v1/password"):
        return "auth", 20
    if path in ("/v1/ai/ask", "/v1/reports", "/v1/agent/preview"):
        return "compute", 30
    return "general", 240


class Limits:
    def __init__(self, app):
        self.app = app
        self.buckets = OrderedDict()

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] == "OPTIONS" or scope["path"] == "/health":
            return await self.app(scope, receive, send)
        group, cap = category(scope["path"])
        key = ((scope.get("client") or ("unknown",))[0], group)
        now = time.monotonic()
        times = self.buckets.setdefault(key, deque())
        self.buckets.move_to_end(key)
        if len(self.buckets) > 10000:
            self.buckets.popitem(last=False)
        while times and times[0] <= now - 60:
            times.popleft()
        if len(times) >= cap:
            wait = str(int(60 - (now - times[0])) + 1)
            return await JSONResponse({"detail": "Too many requests"}, 429,
                                      headers={"Retry-After": wait})(scope, receive, send)
        times.append(now)
        if scope["method"] in ("POST", "PATCH", "DELETE", "PUT"):
            body = bytearray()
            while True:
                event = await receive()
                if event["type"] == "http.disconnect":
                    return
                body.extend(event.get("body", b""))
                if len(body) > 16384:
                    return await JSONResponse({"detail": "Request too large"}, 413)(scope, receive, send)
                if not event.get("more_body"):
                    break
            sent = False

            async def replay():
                nonlocal sent
                if sent:
                    return await receive()
                sent = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}

            return await self.app(scope, replay, send)
        return await self.app(scope, receive, send)
