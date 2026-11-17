import os
import tempfile
os.environ.setdefault('APP_PASSWORD', 'test-only-password')
os.environ.setdefault('DATA_DIR', tempfile.mkdtemp(prefix='open-affiliate-ci-'))
from fastapi.testclient import TestClient
import main

client = TestClient(main.app)
AUTH=("admin",os.environ.get("APP_PASSWORD","test-only-password"))
HEADERS={"X-Open-Affiliate-Request":"1"}

def test_dashboard_served_as_html():
    resp=client.get("/",auth=AUTH)
    assert resp.status_code==200
    assert "Open Affiliate" in resp.text
    assert "sidebar" in resp.text.lower()
    assert "resize" in resp.text.lower()

def test_profile_requires_login():
    assert client.get("/api/profile").status_code==401

def test_profile_read_update():
    current=client.get("/api/profile",auth=AUTH)
    assert current.status_code==200
    updated=client.patch("/api/profile",json={"display_name":"Studio Owner","brand_name":"Open Affiliate"},headers=HEADERS,auth=AUTH)
    assert updated.status_code==200
    assert updated.json()["display_name"]=="Studio Owner"
    assert client.get("/api/profile",auth=AUTH).json()["display_name"]=="Studio Owner"

def test_csrf_header_required_for_mutation():
    r=client.post("/api/tokens",json={"label":"demo","scopes":["mcp:read"]},auth=AUTH)
    assert r.status_code==403

def test_token_one_time_and_revoke():
    created=client.post("/api/tokens",json={"label":"CI test","scopes":["mcp:read"],"expires_days":1},auth=AUTH,headers=HEADERS)
    assert created.status_code==201,created.text
    token=created.json()["token"]
    assert token.startswith("oa_")
    token_id=created.json()["id"]
    listed=client.get("/api/tokens",auth=AUTH)
    assert listed.status_code==200
    assert token not in listed.text
    assert any(x["id"]==token_id for x in listed.json())
    result=client.post("/mcp",json={"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}},headers={"Authorization":"Bearer "+token})
    assert result.status_code==200
    assert "tools" in result.json()["result"]
    deleted=client.delete("/api/tokens/"+token_id,auth=AUTH,headers=HEADERS)
    assert deleted.status_code==200
    assert client.post("/mcp",json={"jsonrpc":"2.0","id":2,"method":"tools/list"},headers={"Authorization":"Bearer "+token}).status_code==401

def test_outbound_mcp_requires_public_https_url():
    req={"name":"Invalid local","url":"http://127.0.0.1:3000/mcp"}
    assert client.post("/api/integrations",json=req,auth=AUTH,headers=HEADERS).status_code==422
    r=client.post("/api/integrations",json={"name":"Example","url":"https://api.example.com/mcp"},auth=AUTH,headers=HEADERS)
    assert r.status_code==201
    assert r.json()["status"]=="unverified"

def test_logo_upload_and_retrieve():
    import io
    from PIL import Image
    image=Image.new("RGB",(120,120),"#7744cc")
    stream=io.BytesIO()
    image.save(stream,format="PNG")
    r=client.post("/api/logo",files={"logo":("workspace.png",stream.getvalue(),"image/png")},headers=HEADERS,auth=AUTH)
    assert r.status_code==200, r.text
    fetched=client.get("/api/logo",auth=AUTH)
    assert fetched.status_code==200
    assert fetched.headers["content-type"]=="image/png"
    assert fetched.content[:8]==b"\x89PNG\r\n\x1a\n"
