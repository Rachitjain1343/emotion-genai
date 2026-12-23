CREATE TABLE IF NOT EXISTS accounts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username text UNIQUE NOT NULL,
    password_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    digest text PRIMARY KEY,
    owner bigint NOT NULL REFERENCES accounts ON DELETE CASCADE,
    expires timestamptz NOT NULL DEFAULT now() + interval '12 hours'
);
CREATE TABLE IF NOT EXISTS entries (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner bigint NOT NULL REFERENCES accounts ON DELETE CASCADE,
    at timestamptz NOT NULL DEFAULT now(),
    mood text,
    intensity smallint CHECK (intensity BETWEEN 1 AND 10),
    note text NOT NULL
);
CREATE INDEX IF NOT EXISTS entries_history ON entries(owner, id DESC);
CREATE TABLE IF NOT EXISTS goals (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner bigint NOT NULL REFERENCES accounts ON DELETE CASCADE,
    title text NOT NULL,
    done boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS goal_list ON goals(owner, id);

CREATE TABLE IF NOT EXISTS routine_settings (
    owner bigint PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
    settings jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS habit_log (
    owner bigint REFERENCES accounts ON DELETE CASCADE,
    day date NOT NULL,
    habit text NOT NULL,
    status text NOT NULL CHECK (status IN ('done','skip','later')),
    snooze text,
    PRIMARY KEY (owner, day, habit)
);

CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS memory_vectors (
    entry_id bigint REFERENCES entries ON DELETE CASCADE,
    encoder text NOT NULL,
    part integer NOT NULL,
    embedding vector NOT NULL,
    PRIMARY KEY(entry_id, encoder, part)
);

ALTER TABLE entries ADD COLUMN IF NOT EXISTS rating smallint CHECK (rating BETWEEN 1 AND 5);
CREATE INDEX IF NOT EXISTS report_entries ON entries(owner, at);
CREATE TABLE IF NOT EXISTS goal_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    goal_id bigint NOT NULL REFERENCES goals ON DELETE CASCADE,
    at timestamptz NOT NULL DEFAULT clock_timestamp(),
    done boolean NOT NULL
);
CREATE INDEX IF NOT EXISTS goal_timeline ON goal_events(goal_id, at DESC);

CREATE TABLE IF NOT EXISTS pending_actions (
    session_digest text PRIMARY KEY REFERENCES sessions(digest) ON DELETE CASCADE,
    ticket text UNIQUE NOT NULL,
    proposal jsonb NOT NULL,
    prior_schedule jsonb,
    expires timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS cloud_allowed boolean NOT NULL DEFAULT false;
