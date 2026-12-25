"""Clerk OAuth authentication for the FSMarketing MCP server.

Provides:
- OAuth 2.0 protected-resource metadata at /.well-known/oauth-protected-resource/mcp
- Clerk JWT access token validation (issuer, expiry, audience)
- MCP-compatible WWW-Authenticate Bearer challenge for missing/invalid tokens
- Activity reporting to Clerk via @clerk/mcp-tools-compatible patterns
"""

from __future__ import annotations

import json
import os
import time
from typing import Any

import httpx
from fastapi import HTTPException, Request, Response
from fastapi.responses import JSONResponse


def mcp_resource_path(resource_url: str) -> str:
    """Derive the protected-resource metadata path from the resource URI."""
    from urllib.parse import urlparse

    parsed = urlparse(resource_url)
    return f"{parsed.path}.json"


# ── Configuration ────────────────────────────────────────────────────────────

CLERK_ISSUER = os.getenv("CLERK_ISSUER", "https://clerk.fsmarketing.pro").rstrip("/")
CLERK_JWKS_URL = os.getenv(
    "CLERK_JWKS_URL", f"{CLERK_ISSUER}/.well-known/jwks.json"
)
CLERK_SECRET_KEY = os.getenv("CLERK_SECRET_KEY", "")
MCP_RESOURCE_URL = os.getenv("MCP_RESOURCE_URL", "https://mcp.fsmarketing.pro/mcp")

# Derived OAuth discovery URLs
PROTECTED_RESOURCE_METADATA_URL = f"{CLERK_ISSUER}/.well-known/oauth-protected-resource{mcp_resource_path(MCP_RESOURCE_URL)}"
AUTHORIZATION_SERVER_METADATA_URL = f"{CLERK_ISSUER}/.well-known/openid-configuration"

# ── JWKS cache ───────────────────────────────────────────────────────────────

_jwks_cache: dict[str, Any] | None = None
_jwks_cache_time: float = 0.0
_JWKS_CACHE_TTL = 300  # 5 minutes


async def _fetch_jwks() -> dict[str, Any]:
    """Fetch and cache the Clerk JWKS."""
    global _jwks_cache, _jwks_cache_time
    now = time.time()
    if _jwks_cache is not None and now - _jwks_cache_time < _JWKS_CACHE_TTL:
        return _jwks_cache
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(CLERK_JWKS_URL, headers={"Accept": "application/json"})
        if resp.status_code != 200:
            raise HTTPException(status_code=503, detail="Clerk JWKS unavailable")
        _jwks_cache = resp.json()
        _jwks_cache_time = now
        return _jwks_cache


async def _get_signing_key(kid: str) -> str:
    """Get the PEM-encoded public key for a given JWKS kid."""
    from cryptography.hazmat.primitives.asymmetric.rsa import RSAPublicKey
    from cryptography.hazmat.primitives import serialization
    from jwt.algorithms import RSAAlgorithm

    jwks = await _fetch_jwks()
    for key in jwks.get("keys", []):
        if key.get("kid") == kid:
            public_key = RSAAlgorithm.from_jwk(key)
            if isinstance(public_key, RSAPublicKey):
                pem = public_key.public_bytes(
                    encoding=serialization.Encoding.PEM,
                    format=serialization.PublicFormat.SubjectPublicKeyInfo,
                )
                return pem.decode("utf-8")
    raise HTTPException(status_code=401, detail="No matching signing key found")


# ── Protected Resource Metadata ──────────────────────────────────────────────

def protected_resource_metadata() -> dict[str, Any]:
    """Return OAuth 2.0 protected-resource metadata for the MCP resource.

    See RFC 9728: OAuth 2.0 Protected Resource Metadata.
    """
    return {
        "resource": MCP_RESOURCE_URL,
        "authorization_servers": [CLERK_ISSUER],
        "bearer_methods_supported": ["header"],
        "scopes_supported": ["mcp:read", "mcp:write"],
    }


# ── Bearer Token Validation ──────────────────────────────────────────────────

async def validate_clerk_bearer_token(token: str) -> dict[str, Any]:
    """Validate a Clerk OAuth access token.

    Checks:
    - JWT signature against Clerk JWKS
    - Issuer matches CLERK_ISSUER
    - Expiry not passed
    - Audience matches MCP_RESOURCE_URL
    - Not a session token (rejects Clerk __session cookies)

    Returns the verified payload on success.
    Raises HTTPException(401) on any failure.
    """
    import jwt

    # Reject session tokens - they are not OAuth access tokens
    if token.startswith("__session") or token.startswith("sess_"):
        raise HTTPException(
            status_code=401,
            detail="Session tokens are not accepted as OAuth access tokens",
            headers={"WWW-Authenticate": 'Bearer realm="mcp", error="invalid_token", error_description="session_token_not_accepted"'},
        )

    # Get unverified header to find kid
    try:
        unverified = jwt.get_unverified_header(token)
    except Exception as exc:
        raise HTTPException(
            status_code=401,
            detail="Invalid token format",
            headers={"WWW-Authenticate": 'Bearer realm="mcp", error="invalid_token"'},
        ) from exc

    kid = unverified.get("kid")
    if not kid:
        raise HTTPException(
            status_code=401,
            detail="Token missing key ID",
            headers={"WWW-Authenticate": 'Bearer realm="mcp", error="invalid_token"'},
        )

    # Fetch signing key
    pem = await _get_signing_key(kid)

    # Decode and verify
    try:
        payload = jwt.decode(
            token,
            pem,
            algorithms=["RS256"],
            audience=MCP_RESOURCE_URL,
            issuer=CLERK_ISSUER,
            options={"require": ["exp", "iat", "iss", "aud"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=401,
            detail="Token expired",
            headers={"WWW-Authenticate": 'Bearer realm="mcp", error="invalid_token", error_description="token_expired"'},
        ) from exc
    except jwt.InvalidAudienceError as exc:
        raise HTTPException(
            status_code=401,
            detail="Invalid audience",
            headers={"WWW-Authenticate": 'Bearer realm="mcp", error="invalid_token", error_description="invalid_audience"'},
        ) from exc
    except jwt.InvalidIssuerError as exc:
        raise HTTPException(
            status_code=401,
            detail="Invalid issuer",
            headers={"WWW-Authenticate": 'Bearer realm="mcp", error="invalid_token", error_description="invalid_issuer"'},
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=401,
            detail="Invalid token",
            headers={"WWW-Authenticate": 'Bearer realm="mcp", error="invalid_token"'},
        ) from exc

    return payload


# ── MCP Authentication Middleware ────────────────────────────────────────────

async def require_mcp_bearer(request: Request) -> dict[str, Any]:
    """Require a valid Clerk OAuth Bearer token for MCP requests.

    Returns the verified token payload on success.
    Raises HTTPException(401) with MCP-compatible Bearer challenge on failure.
    """
    auth_header = request.headers.get("authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Bearer token required",
            headers={
                "WWW-Authenticate": (
                    'Bearer realm="mcp", '
                    'error="invalid_token", '
                    'error_description="missing_access_token", '
                    f'scope="mcp:read mcp:write", '
                    f'resource="{MCP_RESOURCE_URL}"'
                )
            },
        )

    token = auth_header[7:].strip()
    return await validate_clerk_bearer_token(token)


# ── Clerk Activity Reporting ─────────────────────────────────────────────────

async def report_mcp_activity(
    tool_name: str,
    user_id: str | None,
    success: bool,
    duration_ms: int,
    error: str | None = None,
) -> None:
    """Report MCP tool call activity to Clerk.

    Reads CLERK_SECRET_KEY from environment. Never writes it to code or logs.
    If reporting is disabled or the key is missing, this is a no-op.
    """
    if not CLERK_SECRET_KEY:
        # Reporting is optional; don't break MCP if Clerk key is absent
        return

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            await client.post(
                f"{CLERK_ISSUER}/v1/mcp/activity",
                headers={
                    "Authorization": f"Bearer {CLERK_SECRET_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "resource": MCP_RESOURCE_URL,
                    "tool": tool_name,
                    "user_id": user_id,
                    "success": success,
                    "duration_ms": duration_ms,
                    "error": error,
                    "timestamp": int(time.time() * 1000),
                },
            )
    except Exception:
        # Reporting failures must not break MCP calls
        pass


# ── Route handlers for protected-resource metadata ───────────────────────────

async def oauth_protected_resource_metadata(request: Request) -> JSONResponse:
    """Serve OAuth 2.0 protected-resource metadata for the MCP resource."""
    return JSONResponse(protected_resource_metadata())


async def oauth_authorization_server_metadata(request: Request) -> JSONResponse:
    """Proxy Clerk's authorization server metadata."""
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(AUTHORIZATION_SERVER_METADATA_URL, headers={"Accept": "application/json"})
        if resp.status_code != 200:
            raise HTTPException(status_code=503, detail="Authorization server metadata unavailable")
        return JSONResponse(resp.json())
