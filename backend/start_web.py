"""Local web entry point for the downloadable Supabase build."""
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from psycopg import Error
from psycopg.conninfo import conninfo_to_dict
import uvicorn


def main():
    container = "--container" in sys.argv
    env_file = Path("/run/secrets/backend_env") if container else Path(__file__).with_name(".env")
    load_dotenv(env_file, override=True, interpolate=False)
    url = os.getenv("DATABASE_URL", "")
    if not url or "[" in url or "ENCODED_PASSWORD" in url:
        raise SystemExit("Fill in DATABASE_URL in backend/.env. See START-HERE.md.")
    try:
        params = conninfo_to_dict(url)
    except Error:
        raise SystemExit("Invalid DATABASE_URL. Check the URI and password encoding.") from None
    if params.get("sslmode") not in ("require", "verify-ca", "verify-full"):
        raise SystemExit("Add sslmode=require to the Supabase connection string.")
    if params.get("port") == "6543":
        raise SystemExit("Choose the Session pooler on port 5432 instead of Transaction mode.")
    os.environ["DB_SCHEMA"] = "emotion"
    from accounts import initialize
    from companion import settings
    try:
        settings()
    except ValueError:
        raise SystemExit("Check the model settings in backend/.env against .env.example.") from None
    try:
        initialize()
    except Error as exc:
        raise SystemExit(f"Database setup failed ({type(exc).__name__}). Check the Session pooler "
                         "URI, password, database access, and vector extension in extensions.") from None
    print("Open http://127.0.0.1:3000 in your browser. Press Ctrl+C to stop.")
    host = "0.0.0.0" if container else "127.0.0.1"
    uvicorn.run("web:app", host=host, port=3000, access_log=False, proxy_headers=False)


if __name__ == "__main__":
    main()
