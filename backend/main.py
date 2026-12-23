import os
import psycopg
from security import Limits, origins
from agent import agent
from reports import reports
from companion import ai
from accounts import router, Mood
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict

production = os.getenv("APP_ENV") == "production"
app = FastAPI(title="Emotion", version="0.9.0", openapi_url=None if production else "/openapi.json")
app.add_middleware(Limits)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins(production),
    allow_methods=["GET","POST","PATCH","DELETE"],
    allow_headers=["Content-Type","Authorization"],
)


class CheckIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mood: Mood


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/v1/check-ins/preview")
def preview(entry: CheckIn):
    questions = {
        "Happy": "What would you like to remember about this moment?",
        "Sad": "Would you prefer a break or a small step toward a goal?",
        "Motivated": "What goal would you like to start with?",
        "Tired": "What could you set aside until you have more energy?",
        "Calm": "What helped you feel at ease today?",
        "Stressed": "What would make the next hour a little easier?",
    }
    return {"question": questions[entry.mood]}


app.include_router(router)
app.include_router(ai)
app.include_router(reports)
app.include_router(agent)


@app.exception_handler(RequestValidationError)
async def reject_invalid(request, exc):
    # Do not echo passwords or journal text in validation failures.
    return JSONResponse(status_code=422, content={"detail": "Invalid input"})


@app.middleware("http")
async def private_response(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.exception_handler(psycopg.Error)
async def database_error(request, exc):
    return JSONResponse(status_code=503, content={"detail": "Storage temporarily unavailable"})
