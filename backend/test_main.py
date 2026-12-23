from fastapi.testclient import TestClient
from main import app

client = TestClient(app)
url = "/v1/check-ins/preview"


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


def test_preview():
    assert "break" in client.post(url, json={"mood": "Sad"}).json()["question"]


def test_reject_invalid():
    for body in [{}, {"mood": "unknown"}, {"mood": "Sad", "note": "private"}]:
        assert client.post(url, json=body).status_code == 422
