from datetime import date
from typing import Annotated
from psycopg.types.json import Jsonb
import hashlib
import os
import secrets
from pathlib import Path
from typing import Literal

import psycopg
from psycopg.rows import dict_row
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer
from pydantic import BaseModel, ConfigDict, Field, SecretStr, model_validator

router = APIRouter(prefix="/v1")
hasher = PasswordHasher()
bearer = HTTPBearer()
Mood = Literal["Happy", "Sad", "Motivated", "Tired", "Calm", "Stressed"]


def private_schema():
    return os.getenv("DB_SCHEMA") == "emotion"


def select_schema(db):
    if private_schema():
        db.execute("SET LOCAL search_path TO emotion, extensions")
        if db.execute("SELECT current_schema() AS name").fetchone()["name"] != "emotion":
            raise RuntimeError("Run database initialization before using Emotion")


def database():
    """Use function scope so the transaction commits before FastAPI sends a response."""
    url = os.getenv("DATABASE_URL")
    if not url:
        raise HTTPException(503, "Database is not configured")
    with psycopg.connect(url, row_factory=dict_row, connect_timeout=5) as db:
        select_schema(db)
        yield db


def initialize():
    with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row, connect_timeout=15) as db:
        if private_schema():
            # Keep mood and authentication records out of the public Data API.
            db.execute("CREATE SCHEMA IF NOT EXISTS emotion")
            db.execute("REVOKE ALL ON SCHEMA emotion FROM PUBLIC")
            db.execute("CREATE SCHEMA IF NOT EXISTS extensions")
            db.execute("CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions")
            select_schema(db)
        db.execute(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Credentials(Input):
    username: str = Field(pattern=r"^[a-zA-Z0-9_]{3,32}$")
    password: SecretStr = Field(min_length=12, max_length=128)


class Entry(Input):
    mood: Mood | None = None
    rating: int | None = Field(default=None, ge=1, le=5, strict=True)
    intensity: int | None = Field(default=None, ge=1, le=10, strict=True)
    note: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def check_note(self):
        if not self.mood and (not self.note.strip() or self.intensity is not None or self.rating is not None):
            raise ValueError("A standalone note needs text and no intensity")
        return self


class Goal(Input):
    title: str = Field(min_length=1, max_length=500, pattern=r"\S")


class Progress(Input):
    done: bool = Field(strict=True)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def issue(db, owner):
    token = secrets.token_urlsafe(32)
    db.execute("DELETE FROM sessions WHERE owner=%s AND expires<=now()", (owner,))
    db.execute("INSERT INTO sessions(digest,owner) VALUES (%s,%s)", (digest(token), owner))
    return {"token": token}


def current(auth=Depends(bearer), db=Depends(database, scope="function")):
    session = db.execute(
        "SELECT owner,digest,cloud_allowed FROM sessions JOIN accounts ON accounts.id=owner WHERE digest=%s AND expires>now()",
        (digest(auth.credentials),),
    ).fetchone()
    if not session:
        raise HTTPException(401, "Sign in again")
    return session


@router.post("/register", status_code=201)
def register(data: Credentials, db=Depends(database, scope="function")):
    row = db.execute(
        "INSERT INTO accounts(username,password_hash) VALUES (%s,%s) "
        "ON CONFLICT DO NOTHING RETURNING id",
        (data.username.lower(), hasher.hash(data.password.get_secret_value())),
    ).fetchone()
    if not row:
        raise HTTPException(409, "Username taken")
    return issue(db, row["id"])


@router.post("/login")
def login(data: Credentials, db=Depends(database, scope="function")):
    row = db.execute("SELECT * FROM accounts WHERE username=%s FOR UPDATE", (data.username.lower(),)).fetchone()
    if row:
        try:
            hasher.verify(row["password_hash"], data.password.get_secret_value())
            return issue(db, row["id"])
        except VerifyMismatchError:
            pass
    raise HTTPException(401, "Invalid username or password")


@router.post("/logout")
def logout(user=Depends(current), db=Depends(database, scope="function")):
    db.execute("DELETE FROM sessions WHERE digest=%s", (user["digest"],))
    return {"ok": True}


@router.get("/history")
def history(user=Depends(current), db=Depends(database, scope="function")):
    owner = (user["owner"],)
    settings = db.execute("SELECT settings FROM routine_settings WHERE owner=%s", owner).fetchone()
    return {
        "entries": db.execute("SELECT id, at, mood, rating, intensity, note FROM entries "
                              "WHERE owner=%s ORDER BY id DESC", owner).fetchall(),
        "routine": settings["settings"] if settings else None,
        "marks": db.execute("SELECT day, habit, status, snooze FROM habit_log WHERE owner=%s ORDER BY day DESC", owner).fetchall(),
        "goals": db.execute("SELECT id,title,done FROM goals WHERE owner=%s ORDER BY id", owner).fetchall(),
    }


@router.post("/entries", status_code=201)
def add_entry(data: Entry, user=Depends(current), db=Depends(database, scope="function")):
    return db.execute(
        "INSERT INTO entries(owner,mood,intensity,note,rating) VALUES (%s,%s,%s,%s,%s) RETURNING id",
        (user["owner"], data.mood, data.intensity, data.note, data.rating),
    ).fetchone()


@router.post("/goals", status_code=201)
def add_goal(data: Goal, user=Depends(current), db=Depends(database, scope="function")):
    return db.execute("INSERT INTO goals(owner,title) VALUES (%s,%s) RETURNING id",
                      (user["owner"], data.title)).fetchone()


def changed(cursor):
    if not cursor.rowcount:
        raise HTTPException(404, "Record unavailable")
    return {"ok": True}


@router.patch("/goals/{key}")
def progress(key: int, data: Progress, user=Depends(current), db=Depends(database, scope="function")):
    goal = db.execute("SELECT done FROM goals WHERE id=%s AND owner=%s FOR UPDATE",
                      (key, user["owner"])).fetchone()
    if not goal:
        raise HTTPException(404, "Record unavailable")
    if goal["done"] != data.done:
        db.execute("UPDATE goals SET done=%s WHERE id=%s AND owner=%s",
                   (data.done, key, user["owner"]))
        db.execute("INSERT INTO goal_events(goal_id,done) VALUES (%s,%s)", (key, data.done))
    return {"ok": True}


@router.delete("/goals/{key}")
def delete_goal(key: int, user=Depends(current), db=Depends(database, scope="function")):
    return changed(db.execute("DELETE FROM goals WHERE id=%s AND owner=%s", (key, user["owner"])))


@router.delete("/entries/{key}")
def delete_entry(key: int, user=Depends(current), db=Depends(database, scope="function")):
    return changed(db.execute("DELETE FROM entries WHERE id=%s AND owner=%s", (key, user["owner"])))


class PasswordCheck(Input):
    password: SecretStr = Field(min_length=12, max_length=128)


class PasswordChange(PasswordCheck):
    new_password: SecretStr = Field(min_length=12, max_length=128)


class Consent(Input):
    enabled: bool = Field(strict=True)


def verify_password(data, user, db):
    row = db.execute("SELECT password_hash FROM accounts WHERE id=%s FOR UPDATE",
                     (user["owner"],)).fetchone()
    if row:
        try:
            hasher.verify(row["password_hash"], data.password.get_secret_value())
            return
        except VerifyMismatchError:
            pass
    raise HTTPException(403, "Check your current password")


def require_cloud(user):
    if not user["cloud_allowed"]:
        raise HTTPException(403, "Enable cloud processing in Privacy first")


@router.get("/privacy")
def privacy(user=Depends(current)):
    return {"enabled": user["cloud_allowed"], "configured": bool(os.getenv("OPENAI_API_KEY"))}


@router.post("/privacy")
def consent(data: Consent, user=Depends(current), db=Depends(database, scope="function")):
    db.execute("UPDATE accounts SET cloud_allowed=%s WHERE id=%s", (data.enabled, user["owner"]))
    return {"enabled": data.enabled}


@router.delete("/vectors")
def clear_vectors(user=Depends(current), db=Depends(database, scope="function")):
    result = db.execute("DELETE FROM memory_vectors v USING entries e "
                        "WHERE e.id=v.entry_id AND e.owner=%s", (user["owner"],))
    return {"removed": result.rowcount}


@router.post("/password")
def password(data: PasswordChange, user=Depends(current), db=Depends(database, scope="function")):
    verify_password(data, user, db)
    if data.password == data.new_password:
        raise HTTPException(422, "Use a different password")
    db.execute("UPDATE accounts SET password_hash=%s WHERE id=%s",
               (hasher.hash(data.new_password.get_secret_value()), user["owner"]))
    db.execute("DELETE FROM sessions WHERE owner=%s", (user["owner"],))
    return {"ok": True}


@router.delete("/account")
def delete_account(data: PasswordCheck, user=Depends(current), db=Depends(database, scope="function")):
    verify_password(data, user, db)
    return changed(db.execute("DELETE FROM accounts WHERE id=%s", (user["owner"],)))


if __name__ == "__main__":
    initialize()


Habit = Literal["shower", "breakfast", "plan", "water", "lunch", "snack", "dinner", "reflect"]
Clock = Annotated[str, Field(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")]


class Reminder(Input):
    time: Clock
    enabled: bool = Field(strict=True)


class Schedule(Input):
    quietStart: Clock
    quietEnd: Clock
    items: dict[Habit, Reminder]


class Mark(Input):
    habit: Habit
    day: date
    status: Literal["done", "skip", "later", "reset"]
    snooze: Clock | None = None

    @model_validator(mode="after")
    def snooze_only_if_later(self):
        if (self.status == "later") != (self.snooze is not None):
            raise ValueError("Only a snoozed habit needs a time")
        return self


@router.post("/routine")
def save_routine(data: Schedule, user=Depends(current), db=Depends(database, scope="function")):
    db.execute("SELECT id FROM accounts WHERE id=%s FOR UPDATE", (user["owner"],))
    db.execute(
        "INSERT INTO routine_settings(owner, settings) VALUES (%s,%s) "
        "ON CONFLICT (owner) DO UPDATE SET settings=excluded.settings",
        (user["owner"], Jsonb(data.model_dump())),
    )
    return {"ok": True}


@router.post("/habits")
def record(data: Mark, user=Depends(current), db=Depends(database, scope="function")):
    key = (user["owner"], data.day, data.habit)
    if data.status == "reset":
        db.execute("DELETE FROM habit_log WHERE owner=%s AND day=%s AND habit=%s", key)
    else:
        db.execute(
            "INSERT INTO habit_log(owner, day, habit, status, snooze) VALUES (%s,%s,%s,%s,%s) "
            "ON CONFLICT (owner, day, habit) DO UPDATE SET "
            "status=excluded.status, snooze=excluded.snooze",
            (*key, data.status, data.snooze),
        )
    return {"ok": True}
