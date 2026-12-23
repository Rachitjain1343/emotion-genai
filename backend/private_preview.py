"""Run only inside the owner-authenticated Cloud preview environment."""
import os
from pathlib import Path


def run():
    state = Path("/workspace/.emotion-preview")
    state.mkdir(mode=0o700, exist_ok=True)
    os.environ.update(XDG_RUNTIME_DIR=str(state), APP_ENV="production", WEB_ORIGINS="")
    os.environ.pop("OPENAI_API_KEY", None)
    import pgserver
    import uvicorn
    from accounts import initialize

    server = pgserver.get_server(state / "postgres")
    os.environ["DATABASE_URL"] = server.get_uri()
    initialize()
    uvicorn.run("web:app", host="0.0.0.0", port=3000, access_log=False, proxy_headers=False)


if __name__ == "__main__":
    run()
