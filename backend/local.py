"""Start a local PostgreSQL-backed development API from the repository root."""
import os
from pathlib import Path
import secrets
import subprocess

import uvicorn
from dotenv import load_dotenv
from accounts import initialize


if __name__ == "__main__":
    load_dotenv(Path(__file__).with_name(".env"))
    if not os.getenv("DATABASE_URL"):
        config = Path(".env.postgres")
        if not config.exists():
            with config.open("x") as f:
                f.write("POSTGRES_PASSWORD=" + secrets.token_hex(24))
        password = config.read_text().strip().split("=", 1)[1]
        os.environ["POSTGRES_PASSWORD"] = password
        subprocess.run(["docker", "compose", "up", "-d", "--wait", "db"], check=True)
        os.environ["DATABASE_URL"] = f"postgresql://emotion:{password}@127.0.0.1:5432/emotion"
    initialize()
    uvicorn.run("main:app", host="127.0.0.1", port=8000)
