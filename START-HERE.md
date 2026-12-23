# Emotion | Windows web setup

This download runs locally on your computer and stores signed-in records in your Supabase project. It is independent of the Cloud preview. Use fictional information while testing.

1. Install 64-bit Python 3.12 with the Windows Python launcher and pip. Extract the whole ZIP to a writable folder such as Documents. The web build is included. You only need Node.js if you change the frontend.
2. Create a fresh Supabase project for private testing. In **Connect**, select **Session pooler**, port **5432**, and copy the **URI**. Keep the exact host and username Supabase supplies. The project URL and API keys do not work as a database URI.
3. Open the included **backend/.env** in a text editor. Set DATABASE_URL to the URI. Replace the password placeholder including its brackets with your database password. Percent-encode special characters in the password only, once. For example, @ becomes %40, # becomes %23, / becomes %2F and % becomes %25. Append ?sslmode=require or &sslmode=require if the URI already contains a query. Use verify-full with the correct CA certificate when available. Save as .env, with no .txt suffix.
4. Optional AI features use OPENAI_API_KEY from https://platform.openai.com/api-keys with API billing and access to the configured chat and embedding models. Leave it blank for local search, check-ins, goals and basic reports. No separate embedding key is needed. Keep all other defaults for the first run.
5. Double-click **Start-Emotion.cmd**. The first run installs dependencies over the internet, then initializes the private emotion schema and pgvector. Open http://127.0.0.1:3000 when prompted. Keep the terminal open. Stop with Ctrl+C. Run the same launcher after changing .env.
6. Create an Emotion account. The app manages its own passwords and sessions. For AI, enable **Privacy → Allow OpenAI features**, then choose each cloud request. Shared journal content can be sent for embedding when you enable journal access and cloud AI together.

## Troubleshooting

- If the launcher cannot find Python, check that py -3.12 --version works in PowerShell. To retry installation run .venv\Scripts\python.exe -m pip install -r backend\requirements.txt from the extracted folder.
- If database setup fails, verify that the project is active, the password is correct, and you selected Session pooler. Enable the vector extension under Database → Extensions in the extensions schema if necessary. The setup role needs schema creation privileges. Do not expose emotion in the Supabase Data API. Do not run schema.sql directly in the public schema.
- The launcher uses a local server bound to 127.0.0.1. For a public deployment use a restricted runtime database role and review RELEASE.md.
- Never share a filled .env, commit it, or put secrets in frontend variables. The downloadable template is blank. Do not overwrite a configured file with it.

## Manual start

From the extracted project root, create a Python 3.12 virtual environment and install backend/requirements.txt. Run python backend/start_web.py inside it. This entry point reads backend/.env, initializes the database, and serves the included frontend/dist build.
