## Run the web app with Docker Compose

Start Docker Desktop and run this from the project root.

```sh
docker compose up --build -d --wait
```

Open [Emotion](http://127.0.0.1:3000) or check [API health](http://127.0.0.1:3000/health).
The container serves the Expo web build and FastAPI together. Startup initializes
the Emotion schema on Supabase. No host Python or Node installation is required.

On a fresh checkout, copy `backend/.env.example` to `backend/.env` first.
Set `DATABASE_URL` to the Supabase session pooler URI with port 5432,
a URL-encoded password and `sslmode=require`. Compose mounts this file at
runtime. Keep it private. The OpenAI key is optional.

Use `docker compose logs -f app` for logs and `docker compose down` to stop.
After editing the env file, run `docker compose restart app`. Rebuild after source changes.
The optional `local-db` profile preserves the separate PostgreSQL service for
`backend/local.py`. The web container uses Supabase.

**Downloaded ZIP:** Start with [START-HERE.md](START-HERE.md) for local Windows and Supabase setup. The Cloud preview below is separate.

# Emotion · Private web testing

The first rollout is a browser app for the Cloud workspace owner. Android distribution is deferred. The preview uses a separate PostgreSQL database, local search and guided questions. OpenAI requests are disabled in this preview. Reminders appear inside the app while it is open. Use fictional entries only and avoid reusing a real password.

Choose **Try without saving** to explore, or create a test account to revisit entries after signing in again. A reload ends the browser session. The preview database belongs to the workspace and has no external backup.

### One address for web and API

From frontend, leave EXPO_PUBLIC_API_URL unset and run `npx expo export --platform web`. With the backend dependencies installed and an initialized DATABASE_URL, run `python -m uvicorn web:app --app-dir backend --host 127.0.0.1 --port 3000` from the project root. The browser uses relative API paths. The bundled page restricts connections to the same origin. The standalone development servers on localhost ports 8081 and 8082 still use port 8000 for FastAPI.

The owner-only Cloud launcher uses backend/private_preview.py with pgserver 0.1.4 and workspace storage outside the checkout. The Cloud portal enforces owner access. Do not expose that launcher directly to the internet. For smoke tests set EMOTION_WEB_URL to the test server origin before running the browser scripts in frontend.

## Getting started

Use **Create account** to save fictional check-ins, journal notes and goals in PostgreSQL. Sign in with the same username on another client. History updates on login, after each change and on Refresh. **Try without saving** keeps data in memory until you leave or reload. Companion offers local journal search and optional OpenAI reflections.

## Companion and weekly view

- Pick an illustrated mood. Add a rating or a note if you want to. Saving opens a guided pause for that mood. The first message is written in advance. Requesting a guided question sends the mood label to FastAPI.
- Signed-in users can edit a starter in the composer. Tapping it never submits a request. When cloud processing is unavailable, starters are local search terms. A cloud starter can include the selected mood in plain text. Review it before sending. Each question starts fresh and journal access remains optional. A failed request keeps the draft and clears both permissions for that request.
- The AI prompt asks for a specific acknowledgment and at most one optional next step or question. It discourages forced optimism, advice when the user wants to be heard, and claims of a personal relationship.
- In Insights, choose Weekly and tap any day to see completed goals, habits and check-ins. A dash means the user supplied no rating.
- While device reminders are enabled, resuming the app triggers a fresh seven-day schedule and permission check. Validate real delivery, timezone changes and permission revocation on Android before release.

The interface adapts the greeting, starter prompts and composer patterns from OpenAI’s [ChatKit examples](https://github.com/openai/openai-chatkit-advanced-samples/blob/main/examples/cat-lounge/frontend/src/components/ChatKitPanel.tsx) and [starter project](https://github.com/openai/openai-chatkit-starter-app/tree/main/chatkit). Emotion implements these patterns with Expo and React Native. It does not require a ChatKit domain key.

## Evaluating journal search

Use a disposable PostgreSQL database with pgvector. Set TEST_DATABASE_URL in the shell, activate the Python environment and run these commands from the project root. The first command initializes the test schema.

```sh
python -m pytest -q backend
python backend/evaluate.py
```

The evaluator rolls back its fictional records and exits with an error on any unexpected result. It uses local word vectors and the same PostgreSQL search as Companion. Eight positive queries have ten expected matches. Four negative queries cover a word collision, a missing topic, another account and a note outside the time window. Recall@2 measures the fraction of expected entries recovered within the first two results per query. The evaluator also checks exact result sets and duplicates. Timings include retrieval within an open transaction and exclude HTTP, login and model latency.

The app reuses identical embeddings within a request. Cached searches embed only the question. Local results require a shared word. If a cloud journal search has no results the app skips chat generation, although the embedding request may already have run. A generation with excerpts must cite valid, distinct entry IDs. An ID alone cannot prove an observation.

Selected English phrases about immediate danger in Companion questions trigger a fixed support message before retrieval. The app does not monitor journals for emergencies. Limited English rules reject some diagnoses, medication advice and absolute claims in generated responses. They can miss harmful language or reject safe wording. Tests simulate provider responses. Before release, review real model outputs with fictional examples, checking each claim against its source, missing evidence, multilingual phrasing and emotional safety.

## Privacy and release testing

Review the storage notice when signing up. Open **Privacy** to change your password, clear search vectors while keeping journal entries, or permanently delete your account with your current password and the confirmation word DELETE. Password changes revoke all sessions.

OpenAI processing in the signed-in app is off by default. Configure a backend key, enable **Allow OpenAI features** in Privacy and choose cloud processing for the individual request. Journal access has a separate control. Disabling cloud access blocks future requests and cannot recall earlier ones. The separate developer playground has its own controls.

See [Release checklist](RELEASE.md) for Docker, Android builds and outstanding launch requirements.

## AI Developer Playground

This optional web lab runs separately from the signed-in app. It uses editable fictional data and a mock routine, with no database connection or account history. Use the Python environment from the setup instructions. You can skip Docker and the main API for this lab.

On Windows, from the project root in PowerShell:

```powershell
.\.venv\Scripts\python.exe backend/playground.py
```

On macOS or Linux with the virtual environment active, run `python backend/playground.py`. Open http://127.0.0.1:8010 on that same computer. Keep this tool on loopback. It has no login and must never be exposed through a public proxy. Any local process with access can trigger configured API charges. Stop it with Ctrl+C.

- Run locally to inspect cl100k_base token IDs, overlapping chunks, hashed word vectors, cosine ranking, prompt construction and a matching excerpt. The first run needs the public tokenizer vocabulary described under Companion. These synthetic vectors are compared in memory. The app’s saved journals stay separate.
- Pin a result, change one setting and run again. Turning off retrieval removes excerpts from the prompt while keeping the vector inspection available. Temperature and Top P change the example distribution derived from fixed scores. They do not generate local text. Input length and output limit give a rough projection. The example rates are editable, not a quotation.
- With OPENAI_API_KEY configured privately in backend/.env, expand Live model and choose Send to OpenAI once. This sends the sample and question for embedding and a prompt for generation. Chat usage is taken from the response when present. Embedding tokens are estimated. No run is submitted automatically to OpenAI. The playground uses the same chat prompt and citation checks as Companion. A valid citation ID or word match does not establish accuracy.
- Trace actions shows the planner's actual local node updates and proposed tool arguments without making changes. No private reasoning is displayed. Try a conflict such as breakfast at 23:00.
- Run `python frontend/playground_smoke.py` with Playwright and Chromium installed while the lab is running. Backend tests use simulated provider responses.

## Action planner

Reinstall backend/requirements.txt and restart backend/local.py so the pending_actions table exists. Sign in and open Companion (Reflect on mobile). Under Action planner enter one or both commands, then select Preview changes.

```text
Goal: Read 10 pages; breakfast at 08:30
Remind me to drink water at 4 pm
```

Local parsing accepts a goal title and one of shower, breakfast, plan, water, lunch, snack, dinner or reflect with a local clock time. Choose an explicit 24-hour time such as 16:30 or an AM/PM time. These reminders repeat daily. The planner enables the chosen routine and replaces its time. It does not create arbitrary alarms. If quiet hours or another enabled reminder occupy a slot, it offers the next available minute, wrapping to morning if necessary. Device alerts still need separate permission.

With OPENAI_API_KEY configured, the one-use switch sends the instruction to OpenAI with generic tool schemas for natural-language interpretation. Journal entries, existing goals and the stored schedule stay on the server. Local commands use no model. LangGraph routes the request, validates tool names and arguments, drafts the goal and checks reminder availability. Both paths use the same validation. No tool can delete records or confirm its own plan.

- POST /v1/agent/preview stores a pending proposal and prior schedule, returning a one-use ticket. The latest preview replaces any previous one for that login. Expires after ten minutes. Expired rows are cleaned up on subsequent previews or session deletion.
- POST /v1/agent/decision accepts the ticket and confirm or cancel. Confirm applies the reviewed actions in one transaction. A conflicting schedule update rejects the entire change. Refresh and review again. Signing out invalidates pending tickets.
- The app refreshes after confirmation. A different client needs Refresh. Review notifications on the device that will deliver them.

### Local MCP server

The optional stdio server exposes draft_goal and suggest_reminder. Configure a local MCP client to launch the absolute path to the project virtual environment's Python executable with the absolute path to backend/mcp_server.py as its sole argument. It needs no API key or database connection. The caller supplies a title or the proposed habit, time and schedule. The server has no account-write tools. The app calls the shared Python functions directly so the standalone MCP process is optional.

Run `python -m pytest -q backend/test_agent.py` for MCP discovery and calls, simulated OpenAI tool selection, and local time parsing. Set TEST_DATABASE_URL to a disposable PostgreSQL database with pgvector to include confirmation and rollback tests.

## Daily and weekly reports

Reinstall backend/requirements.txt and restart backend/local.py to add the optional mood rating, the goal event log and time-zone data. Sign in, save a check-in, and open **Insights**. Select **Daily** for a local calendar day or **Weekly** for seven calendar days through today. Previous and Next move by the selected period, up to one year back. Reports are recalculated on demand. Refresh fetches activity saved on other clients. Guests keep their session-only overview.

- POST /v1/reports takes days (1 or 7), zone (IANA name), offset (days back) and cloud (off by default). The server scopes records to the signed-in account. It reads all matching check-ins, independently of the Companion search limit. Time-zone changes can move a timestamped entry to a different local date. Habits retain the date used when recorded.
- Each optional 1–5 rating gives one vote in the period mean. Emotion intensity is a separate 1–10 measure. Unrated entries count toward mood frequencies only. The first highest and lowest ratings appear if they differ. Missing days show a dash.
- Goal history begins with Phase 6. Each goal counts once per day if its last change that day was completion. Undoing on the same day reverses the count. Removing a goal removes its linked event history. Counts describe recorded actions, not productivity.
- Weekly Pearson correlations compare rounded daily rating means with completed goals or habits. Days without a rating are excluded. Habit comparisons additionally require an explicit done or skip. Days with no goal completions contribute zero recorded completions. At least four eligible days and variation in both measures are required. Seven days is a small sample and associations cannot establish cause.
- The rule-based suggestion runs without an API key. With OpenAI configured and data present, Generate AI reflection sends daily aggregate figures, mood and habit counts, and comparison statistics once. No saved text, names, exact dates or entry identifiers are included. Generated text is transient. Review it against the displayed figures. No background model calls are scheduled.

## Companion and AI configuration

The bundled PostgreSQL 16 image includes pgvector. For an external database, install the vector extension and allow the application schema to use it. Back up existing development volumes before changing images. Restart backend/local.py to initialize the new table. The Python packages and schema changed in Phase 5.

1. Sign in and add the fictional note “A morning walk helped me relax.” Open Companion (Reflect on mobile). Enter “morning walk”, enable journal access and choose Search journal. Without an API key this is keyword search on the FastAPI server. It returns excerpts, counts and a fixed prompt. Guest mode still offers preset questions.
2. For optional cloud generation copy backend/.env.example to backend/.env and set OPENAI_API_KEY privately. Restart backend/local.py. For direct Uvicorn launches export the variables in the server environment. Never put secrets in Expo or a Git commit. OpenAI usage can incur charges.
3. The cloud switch authorizes one question. With journal access off, the provider gets the question and generic instructions without saved notes. With both switches on, up to 30 recent entries in the selected rolling window can be sent for embedding. The chat request includes selected excerpts, their IDs and timestamps, and sampled counts. Switches reset after each request. Previous replies appear on screen only and do not travel with the next question. Deleting entries removes associated vectors but cannot recall prior requests to a provider.
4. For cloud retrieval and the tokenizer test, tiktoken needs its public cl100k_base vocabulary. First use may download it. Prewarm with `python -c "import tiktoken; tiktoken.get_encoding('cl100k_base')"` in the virtual environment. Restricted networks can supply a verified TIKTOKEN_CACHE_DIR. Local search requires no vocabulary download.

### Pipeline and limits

- POST /v1/ai/ask requires a signed-in account. Local mode uses normalized words and hashed term-frequency vectors. Cloud mode uses token windows with overlap, 1,536-dimensional OpenAI embeddings, pgvector cosine search and JSON chat completions. Vectors are cached by entry, model and chunk settings. The original database entry remains the source of truth.
- Edit backend/.env to tune temperature, top P, length, frequency and presence penalties, timeouts, retries and retrieval. The default chat model must be replaced only with a model supporting these parameters and JSON mode. Retrieval K limits distinct entries, with one passage per entry. The embedding model must return 1,536 values. Tuning the similarity threshold separately for the two modes is recommended.
- The answer lists referenced passages. IDs are checked against retrieval results. This cannot establish factual accuracy. Mood counts describe the sampled records, not the full period. The AI is for reflection only. Use fictional data until deployment safeguards, clinical safety review, rate limits and consent policies are in place.
- Run tests with a disposable TEST_DATABASE_URL. Cloud tests use simulated provider responses. Never put a live key in tests.

## Local database

Start Docker Desktop with Compose v2. The local launcher creates a random password in the ignored .env.postgres file and starts PostgreSQL 16 on loopback port 5432 with a named volume. Keep that file while the volume exists. To use an existing development database instead, set DATABASE_URL to its PostgreSQL connection URI before starting the launcher. The launcher initializes missing tables from backend/schema.sql. Stop the API with Ctrl+C. For the bundled database, run `docker compose --env-file .env.postgres stop db` to stop without deleting data.

## Account behavior

- POST /v1/register and /v1/login return an opaque bearer token. Passwords use Argon2id. Only a digest of each token is stored. The client keeps tokens in memory. Reloading requires a new login. POST /v1/logout revokes the active session. Sessions expire after 12 hours.
- GET /v1/history returns the current account's entries and goals. POST /v1/entries records a note or mood with a server timestamp. POST /v1/goals creates a goal. PATCH /v1/goals/{key} sets completion. DELETE routes remove individual goals or entries. DELETE /v1/account requires a JSON password field and permanently removes the signed-in account and associated rows via the API.
- Development only. Use fictional data. Journal text is stored in readable form. Before deployment add TLS, shared rate limits, recovery, retention controls and backups. The full history is fetched on each refresh. No push updates or offline queue.
- To run database tests set TEST_DATABASE_URL to a dedicated disposable PostgreSQL URI. Otherwise the integration test skips.

## Start locally

Use Python 3.12, Node 24 and an Android Studio emulator. Run these commands from the repository root on macOS or Linux.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m pytest -q backend
python backend/local.py
```

Open http://127.0.0.1:8000/docs for the interactive API. In another terminal run the client checks and start Expo.

```sh
EXPO_PUBLIC_API_URL=http://127.0.0.1:8000 node frontend/smoke.mjs
cd frontend
npm ci
npm run check
npm start
```

Press **a** with an Android emulator running. Use an Expo Go build compatible with SDK 54. The emulator reaches the host via 10.0.2.2. For a different server copy frontend/.env.example to frontend/.env and change the URL, then restart Expo. Never include credentials in EXPO_PUBLIC variables. Use HTTPS for remote servers.

## Browser and navigation

Press **w** in Expo for the web build. Use localhost on port 8081 or 8082 with the API on 127.0.0.1 port 8000. Leave EXPO_PUBLIC_API_URL unset for automatic local defaults. Both clients must use the same API for shared history.

- App.tsx owns navigation. Account.tsx manages sign-in and history. Narrow layouts open Check in and show bottom tabs. At 860 pixels and wider the dashboard opens first with a sidebar.
- CheckIn.tsx collects mood, optional intensity and note. Saving opens Companion (Reflect on mobile). Skip returns to Home.
- Panels.tsx handles goal completion, journal notes and deletion, reflection requests and counts by mood. Home also shows a routine suggestion based on local time.
- api.ts sends POST /v1/check-ins/preview with a mood label. Invalid labels or additional fields return 422. GET /health checks availability.

## Daily routines

From Home or Goals, choose **View routine**. The eight built-in habits cover morning hygiene, breakfast, planning, water, lunch, a snack, dinner and reflection. Mark Done, Skip or Undo. For a due item, +15 min snoozes within the current local day unless the target is quiet. Insights shows completion counts for seven local dates. A new day starts a fresh checklist.

**Edit reminders** accepts 24-hour HH:MM times and enable switches. Equal quiet times disable silence. A habit inside quiet hours stays available for manual tracking. Home shows the most recent due item or the next one. Web reminders only appear in the app.

Android local alerts require explicit opt-in on the routine screen each session. No Firebase or AI credentials are needed. Expo schedules a rolling seven-calendar-day window including today. Device power management may delay delivery. Alert copy uses routine suggestions only. Sign-out cancels pending alerts on that device. Closing the app without signing out can leave scheduled alerts active. After changes on another device, tap Refresh here to replace pending alerts. Use a fresh build after changing Expo configuration or API URLs.

POST /v1/routine replaces the authenticated account's schedule. POST /v1/habits records one status per local day and habit. GET /v1/history returns both. Restart backend/local.py to initialize the new tables. Guest records remain in memory.

Run `node --test frontend/routine.test.mjs` with Node 24. For device validation, set a reminder a few minutes ahead outside quiet hours, grant permission, background the app and verify delivery. Repeat with Done, Skip and quiet hours to verify suppression. Test denial and sign-out too.

## Optional browser test

From frontend run `npx expo export --clear --platform web` then `python -m http.server 8082 --bind 127.0.0.1 --directory dist`. Keep FastAPI running. Install Python Playwright and its Chromium browser in a test environment, then run `python browser_smoke.py` from frontend. Run `python account_smoke.py` against a disposable development database for a two-login test. It creates a random test account.

## Next milestones

- Add optional report-ready notifications and source review.
- Review live model accuracy and safety with fictional journals before public release.

[Open the workbook](workbook/Emotion.xlsx) for a code walkthrough, AI configuration and search labs and five exercises.

## Windows PowerShell quick start

Extract the ZIP and open the folder containing this README in VS Code. Install Python 3.12, Node 24 and an Android Studio emulator. Start the API in the first terminal.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m pytest -q backend
.\.venv\Scripts\python.exe backend/local.py
```

In a second terminal at the same project root, run the following. The URL override applies only to the Node test.

```powershell
$env:EXPO_PUBLIC_API_URL = "http://127.0.0.1:8000"
node frontend/smoke.mjs
Remove-Item Env:EXPO_PUBLIC_API_URL
cd frontend
npm.cmd ci
npm.cmd run check
npm.cmd start
```

With the emulator running, press **a** in the Expo terminal.
