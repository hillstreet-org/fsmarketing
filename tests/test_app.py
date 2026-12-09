import os
import tempfile
from fastapi.testclient import TestClient

os.environ["APP_PASSWORD"] = "test-only-password"
os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="fsmarketing-test-")
import main

client = TestClient(main.app)

def test_health():
    response=client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

def test_app_denies_anonymous():
    assert client.get("/studio").status_code == 401

def test_app_denies_wrong_password():
    assert client.get("/studio",auth=("admin","wrong")).status_code == 401

def test_app_accepts_authorized_user():
    r=client.get("/studio",auth=("admin","test-only-password"))
    assert r.status_code == 200
    assert "FSMarketing" in r.text

def test_missing_render_is_not_available():
    r=client.get("/video/"+"a"*32+"/0",auth=("admin","test-only-password"))
    assert r.status_code == 404

def test_rejects_invalid_upload():
    payload={"name":"Test product","features":"One factual feature","cta":"Read more","disclosure":"Affiliate link"}
    r=client.post("/create",data=payload,files=[("images",("bad.png",b"not-an-image","image/png"))],auth=("admin","test-only-password"))
    assert r.status_code == 422

def test_create_returns_to_fsmarketing_studio(monkeypatch):
    import io
    from PIL import Image

    class FakeThread:
        def __init__(self, *args, **kwargs):
            pass

        def start(self):
            pass

    monkeypatch.setattr(main.threading, "Thread", FakeThread)
    image=io.BytesIO()
    Image.new("RGB",(8,8),"white").save(image,format="PNG")
    payload={"name":"Test product","features":"One factual feature","cta":"Read more","disclosure":"Affiliate link"}
    r=client.post(
        "/create",
        data=payload,
        files=[("images",("sample.png",image.getvalue(),"image/png"))],
        auth=("admin","test-only-password"),
        follow_redirects=False,
    )

    assert r.status_code == 303
    assert r.headers["location"] == "/studio"
