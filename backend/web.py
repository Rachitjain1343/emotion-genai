"""Single-origin browser build. Only the exported assets are served."""
from pathlib import Path

from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from main import app

DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(DIST / "index.html", headers={
        "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data:; font-src 'self' data:; object-src 'none'; "
        "base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        "X-Robots-Tag": "noindex, nofollow",
    })


for path in ("assets", "_expo"):
    app.mount("/" + path, StaticFiles(directory=DIST / path), name=path)
