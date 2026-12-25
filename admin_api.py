"""Authenticated FSMarketing control-plane endpoints.
Persistent settings + hashed scoped API tokens + safe outbound MCP registry.
The remote MCP registry stores public HTTPS endpoint metadata only, NEVER secrets.
"""
import hashlib
import io
import ipaddress
import json
import os
import re
import secrets
import time
import uuid
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import Depends, HTTPException, Request, UploadFile, File
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
from PIL import Image, ImageOps, UnidentifiedImageError

from mcp_clerk_auth import (
    MCP_RESOURCE_URL,
    require_mcp_bearer,
    report_mcp_activity,
    protected_resource_metadata,
    oauth_protected_resource_metadata,
    oauth_authorization_server_metadata,
)

TOKENS={"mcp:read", "jobs:read"}
SCHEMA = [
    """CREATE TABLE IF NOT EXISTS studio_settings (
        key TEXT PRIMARY KEY, value TEXT NOT NULL
    )""",
    """CREATE TABLE IF NOT EXISTS api_tokens (
        id TEXT PRIMARY KEY, label TEXT NOT NULL, token_digest TEXT NOT NULL,
        scopes TEXT NOT NULL, created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL, revoked_at INTEGER
    )""",
    """CREATE TABLE IF NOT EXISTS mcp_integrations (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'unverified', created_at INTEGER NOT NULL
    )""",
]

class ProfileInput(BaseModel):
    display_name: str=Field(min_length=1,max_length=80)
    brand_name: str=Field(min_length=1,max_length=80)

class TokenInput(BaseModel):
    label: str=Field(min_length=2,max_length=80)
    scopes: list[str]=Field(min_length=1,max_length=2)
    expires_days: int=Field(default=30,ge=1,le=365)

class McpInput(BaseModel):
    name: str=Field(min_length=2,max_length=80)
    url: str=Field(min_length=10,max_length=500)

def safe_mcp_url(url: str) -> bool:
    try:
        p=urlsplit(url.strip())
        if p.scheme!="https" or not p.hostname or p.username or p.password or p.fragment:
            return False
        host=p.hostname.lower().rstrip(".")
        if host in {"localhost","localhost.localdomain"} or host.endswith((".localhost",".local",".internal")):
            return False
        try:
            ip=ipaddress.ip_address(host)
        except ValueError:
            return "." in host and not host.startswith(".")
        return ip.is_global
    except ValueError:
        return False

def write_guard(req: Request):
    if req.headers.get("X-FSMarketing-Request")!="1":
        raise HTTPException(403,"Authenticated state change requires request header")
    if req.headers.get("sec-fetch-site")=="cross-site":
        raise HTTPException(403,"Cross-site mutation rejected")
    origin=req.headers.get("origin")
    if origin:
        try:
            if urlsplit(origin).netloc.lower()!=req.headers.get("host","").lower():
                raise HTTPException(403,"Cross-origin mutation rejected")
        except ValueError:
            raise HTTPException(403,"Invalid origin")

def install(app, connect, authorize):
    # InsForge manages its public tables with versioned migrations.
    # Local SQLite remains auto-initializing for development only.
    if os.getenv("INSFORGE_DATABASE_URL"):
        with connect() as c:
            c.execute("SELECT 1 FROM public.studio_settings LIMIT 1")
            c.execute("SELECT 1 FROM public.api_tokens LIMIT 1")
            c.execute("SELECT 1 FROM public.mcp_integrations LIMIT 1")
    else:
        with connect() as c:
            for schema in SCHEMA:
                c.execute(schema)

    def current_profile():
        with connect() as c:
            rows=c.execute("SELECT key,value FROM studio_settings").fetchall()
        settings={x["key"]:x["value"] for x in rows}
        return {"display_name":settings.get("display_name","Workspace Owner"),
                "brand_name":settings.get("brand_name","FSMarketing"),
                "role":"Administrator","theme":"dark"}

    @app.get("/api/profile")
    def profile(_=Depends(authorize)):
        return current_profile()

    @app.patch("/api/profile")
    def save_profile(data: ProfileInput, req:Request, _=Depends(authorize)):
        write_guard(req)
        with connect() as c:
            for key,value in [("display_name",data.display_name.strip()),("brand_name",data.brand_name.strip())]:
                if not value:raise HTTPException(422,"Name cannot be empty")
                c.execute("DELETE FROM studio_settings WHERE key=?",(key,))
                c.execute("INSERT INTO studio_settings(key,value) VALUES(?,?)",(key,value))
        return current_profile()

    @app.get("/api/logo")
    def get_logo(_=Depends(authorize)):
        image_path=Path(os.environ.get("DATA_DIR","/data")) / "workspace-logo.png"
        if not image_path.is_file():
            raise HTTPException(404,"No workspace logo uploaded")
        return FileResponse(image_path,media_type="image/png",headers={"Cache-Control":"no-store"})

    @app.post("/api/logo")
    async def save_logo(req:Request,logo:UploadFile=File(...),_=Depends(authorize)):
        write_guard(req)
        raw=await logo.read(2_000_001)
        if not raw or len(raw)>2_000_000:
            raise HTTPException(413,"Logo must be smaller than 2 MB")
        try:
            im=Image.open(io.BytesIO(raw))
            im.verify()
            im=Image.open(io.BytesIO(raw))
            if im.width * im.height>10_000_000:
                raise ValueError("Logo dimensions exceed maximum")
            im=ImageOps.exif_transpose(im).convert("RGBA")
            im.thumbnail((512,512))
        except (UnidentifiedImageError,ValueError,OSError):
            raise HTTPException(422,"Invalid logo file; use PNG, JPEG or WebP")
        image_path=Path(os.environ.get("DATA_DIR","/data")) / "workspace-logo.png"
        temp_path=image_path.with_name("workspace-logo-"+uuid.uuid4().hex+".png")
        temp_path.parent.mkdir(parents=True,exist_ok=True)
        try:
            im.save(temp_path,format="PNG",optimize=True)
            os.replace(temp_path,image_path)
        finally:
            if temp_path.exists():
                temp_path.unlink()
        return {"saved":True,"url":"/api/logo"}

    @app.get("/api/jobs")
    def jobs(_=Depends(authorize)):
        with connect() as c:
            rows=c.execute("SELECT id,name,status,created,error,outputs FROM jobs ORDER BY created DESC LIMIT 60").fetchall()
        return [dict(j)|{"outputs":json.loads(j["outputs"])} for j in rows]

    def safe_token(row):
        return {"id":row["id"],"label":row["label"],"scopes":json.loads(row["scopes"]),
                "created_at":row["created_at"],"expires_at":row["expires_at"],
                "revoked_at":row["revoked_at"]}

    @app.get("/api/tokens")
    def list_tokens(_=Depends(authorize)):
        with connect() as c:
            rows=c.execute("SELECT * FROM api_tokens ORDER BY created_at DESC").fetchall()
        return [safe_token(row) for row in rows]

    @app.post("/api/tokens",status_code=201)
    def issue_token(data:TokenInput,req:Request,_=Depends(authorize)):
        write_guard(req)
        if set(data.scopes)-TOKENS or len(set(data.scopes))!=len(data.scopes):
            raise HTTPException(422,"Unsupported or duplicate scope")
        raw="oa_"+secrets.token_urlsafe(32)
        digest=hashlib.sha256(raw.encode()).hexdigest()
        identifier=uuid.uuid4().hex
        now=int(time.time())
        with connect() as c:
            c.execute("""INSERT INTO api_tokens
                (id,label,token_digest,scopes,created_at,expires_at)
                VALUES(?,?,?,?,?,?)""",
                (identifier,data.label.strip(),digest,json.dumps(data.scopes),now,
                 now+data.expires_days*86400))
        return {"id":identifier,"token":raw,"label":data.label,"scopes":data.scopes,
                "expires_at":now+data.expires_days*86400,
                "message":"Save this token securely; it will not be displayed again."}

    @app.delete("/api/tokens/{token_id}")
    def revoke_token(token_id:str,req:Request,_=Depends(authorize)):
        write_guard(req)
        if not re.fullmatch("[a-f0-9]{32}",token_id):
            raise HTTPException(404)
        with connect() as c:
            c.execute("UPDATE api_tokens SET revoked_at=? WHERE id=?",(int(time.time()),token_id))
        return {"revoked":True}

    @app.get("/api/integrations")
    def list_integrations(_=Depends(authorize)):
        with connect() as c:
            rows=c.execute("SELECT id,name,url,status,created_at FROM mcp_integrations ORDER BY created_at DESC").fetchall()
        return [dict(r) for r in rows]

    @app.post("/api/integrations",status_code=201)
    def create_integration(data:McpInput,req:Request,_=Depends(authorize)):
        write_guard(req)
        if not safe_mcp_url(data.url):
            raise HTTPException(422,"Use a publicly reachable HTTPS domain; private network and local URLs are prohibited.")
        entry={"id":uuid.uuid4().hex,"name":data.name.strip(),
               "url":data.url.strip(),"status":"unverified","created_at":int(time.time())}
        with connect() as c:
            c.execute("""INSERT INTO mcp_integrations(id,name,url,status,created_at)
                         VALUES(?,?,?,?,?)""",tuple(entry.values()))
        return entry

    @app.delete("/api/integrations/{integration_id}")
    def remove_integration(integration_id:str,req:Request,_=Depends(authorize)):
        write_guard(req)
        if not re.fullmatch("[a-f0-9]{32}",integration_id):
            raise HTTPException(404)
        with connect() as c:
            c.execute("DELETE FROM mcp_integrations WHERE id=?",(integration_id,))
        return {"removed":True}

    def require_bearer(req:Request, required:str):
        value=req.headers.get("authorization","")
        if not value.startswith("Bearer "):
            raise HTTPException(401,"Bearer token required")
        digest=hashlib.sha256(value[7:].encode()).hexdigest()
        with connect() as c:
            rows=c.execute("""SELECT token_digest,scopes,expires_at,revoked_at FROM api_tokens
                WHERE revoked_at IS NULL AND expires_at>?""",(int(time.time()),)).fetchall()
        for row in rows:
            if secrets.compare_digest(digest,row["token_digest"]) and required in json.loads(row["scopes"]):
                return
        raise HTTPException(401,"Invalid, expired or insufficiently scoped token")

    # OAuth 2.0 Protected Resource Metadata for the MCP server (RFC 9728)
    @app.get("/.well-known/oauth-protected-resource/mcp.json")
    async def mcp_protected_resource_metadata():
        return JSONResponse(protected_resource_metadata())

    # Authorization server metadata (proxied from Clerk)
    @app.get("/.well-known/openid-configuration")
    async def mcp_authorization_server_metadata():
        return await oauth_authorization_server_metadata(Request({"type":"http","method":"GET","path":"/.well-known/openid-configuration","headers":[],"query_string":b""}))

    # Minimal JSON-RPC MCP read-only tools with Clerk OAuth authentication.
    # Streamable HTTP/SSE sessions are not implemented; clients requiring full
    # MCP transport need a standard MCP SDK adapter.
    @app.post("/mcp")
    async def mcp(req:Request):
        start=time.time()
        user_id=None
        # Accept scoped oa_ API tokens, then Clerk OAuth JWTs.
        try:
            require_bearer(req,"mcp:read")
        except HTTPException:
            try:
                payload=await require_mcp_bearer(req)
                user_id=payload.get("sub") if isinstance(payload,dict) else None
            except HTTPException as exc:
                await report_mcp_activity("mcp.call", None, False, int((time.time()-start)*1000), exc.detail)
                raise

        body=await req.json()
        if not isinstance(body,dict):
            await report_mcp_activity("mcp.call", user_id, False, int((time.time()-start)*1000), "invalid_json")
            raise HTTPException(400,"JSON-RPC object expected")
        method=body.get("method")
        rpc_id=body.get("id")
        if method=="notifications/initialized":
            await report_mcp_activity("mcp.initialize", user_id, True, int((time.time()-start)*1000))
            return JSONResponse({},status_code=202)
        if method=="initialize":
            await report_mcp_activity("mcp.initialize", user_id, True, int((time.time()-start)*1000))
            return {"jsonrpc":"2.0","id":rpc_id,"result":{
                "protocolVersion":"2025-03-26","capabilities":{"tools":{}},
                "serverInfo":{"name":"fsmarketing","version":"0.1.0"}}}
        if method=="ping":
            await report_mcp_activity("mcp.ping", user_id, True, int((time.time()-start)*1000))
            return {"jsonrpc":"2.0","id":rpc_id,"result":{}}
        if method=="tools/list":
            await report_mcp_activity("mcp.tools/list", user_id, True, int((time.time()-start)*1000))
            result={"tools":[
                {"name":"health","description":"Get FSMarketing service health.","inputSchema":{"type":"object","properties":{}}},
                {"name":"recent_jobs","description":"List recent video jobs, read only.","inputSchema":{"type":"object","properties":{}}}
            ]}
        elif method=="tools/call":
            params=body.get("params") or {}
            name=params.get("name")
            call_start=time.time()
            if name=="health":
                result={"content":[{"type":"text","text":json.dumps({"status":"ok","service":"fsmarketing"})}]}
                await report_mcp_activity("mcp.tools/call.health", user_id, True, int((time.time()-call_start)*1000))
            elif name=="recent_jobs":
                with connect() as c:
                    rows=c.execute("SELECT id,name,status,created FROM jobs ORDER BY created DESC LIMIT 10").fetchall()
                result={"content":[{"type":"text","text":json.dumps([dict(r) for r in rows])}]}
                await report_mcp_activity("mcp.tools/call.recent_jobs", user_id, True, int((time.time()-call_start)*1000))
            else:
                await report_mcp_activity("mcp.tools/call.unknown", user_id, False, int((time.time()-call_start)*1000), "unknown_tool")
                return {"jsonrpc":"2.0","id":rpc_id,"error":{"code":-32601,"message":"Unknown tool"}}
        else:
            await report_mcp_activity("mcp."+str(method), user_id, False, int((time.time()-start)*1000), "unknown_method")
            return {"jsonrpc":"2.0","id":rpc_id,"error":{"code":-32601,"message":"Unknown method"}}
        return {"jsonrpc":"2.0","id":rpc_id,"result":result}
