import asyncio
import os
import tempfile

import httpx
from fastapi import Request

os.environ.setdefault("APP_PASSWORD", "test-only-password")
os.environ.setdefault("DATA_DIR", tempfile.mkdtemp(prefix="fsmarketing-customer-portal-"))

import main
from fastapi.responses import HTMLResponse
from fastapi.testclient import TestClient


def request(query_string=b""):
    return Request(
        scope={
            "type": "http",
            "headers": [],
            "method": "GET",
            "path": "/",
            "query_string": query_string,
            "server": ("fsmarketing.pro", 443),
            "scheme": "https",
            "client": ("127.0.0.1", 12345),
        }
    )


def test_root_serves_customer_portal_instead_of_redirect(monkeypatch):
    called = {}

    async def fake_proxy(req, path):
        called["path"] = path
        return HTMLResponse("<title>FSMarketing Portals</title>")

    monkeypatch.setattr(main, "_proxy_customer_portal", fake_proxy)
    client = TestClient(main.app)

    resp = client.get("/")

    assert resp.status_code == 200
    assert resp.text == "<title>FSMarketing Portals</title>"
    assert called["path"] == "/"


def test_customer_proxy_forwards_path_query_and_upstream_html(monkeypatch):
    monkeypatch.setenv("CUSTOMER_PORTAL_URL", "https://portal.fsmarketing.pro")
    seen = {}

    def handler(upstream_request):
        seen["url"] = str(upstream_request.url)
        return httpx.Response(200, headers={"content-type": "text/html; charset=utf-8"}, content=b"<h1>Customer</h1>")

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await main._proxy_customer_portal(request(b"plan=enterprise"), "/sign-in", client=client)

    resp = asyncio.run(run())

    assert seen["url"] == "https://portal.fsmarketing.pro/sign-in?plan=enterprise"
    assert resp.status_code == 200
    assert resp.body == b"<h1>Customer</h1>"
    assert resp.media_type == "text/html"
