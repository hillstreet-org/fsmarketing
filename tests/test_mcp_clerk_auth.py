"""Tests for MCP Clerk OAuth authentication."""

import json
import time
from unittest.mock import patch, AsyncMock, MagicMock

from jwt.algorithms import RSAAlgorithm

import pytest
from fastapi import HTTPException

from mcp_clerk_auth import (
    MCP_RESOURCE_URL,
    protected_resource_metadata,
    require_mcp_bearer,
    validate_clerk_bearer_token,
    mcp_resource_path,
)


def test_mcp_resource_path():
    """Protected-resource metadata path is derived from the resource URI."""
    assert mcp_resource_path("https://mcp.fsmarketing.pro/mcp") == "/mcp.json"
    assert mcp_resource_path("https://example.com/mcp") == "/mcp.json"


def test_protected_resource_metadata():
    """Protected-resource metadata contains the correct resource and authorization server."""
    metadata = protected_resource_metadata()
    assert metadata["resource"] == MCP_RESOURCE_URL
    assert metadata["authorization_servers"] == ["https://clerk.fsmarketing.pro"]
    assert metadata["bearer_methods_supported"] == ["header"]
    assert "mcp:read" in metadata["scopes_supported"]
    assert "mcp:write" in metadata["scopes_supported"]


def test_mcp_resource_url():
    """MCP_RESOURCE_URL is set correctly."""
    assert MCP_RESOURCE_URL == "https://mcp.fsmarketing.pro/mcp"


@pytest.mark.asyncio
async def test_require_mcp_bearer_missing_token():
    """Missing Bearer token returns 401 with WWW-Authenticate challenge."""
    from starlette.requests import Request
    scope = {"type": "http", "method": "POST", "path": "/mcp", "headers": []}
    request = Request(scope)

    with pytest.raises(HTTPException) as exc:
        await require_mcp_bearer(request)
    assert exc.value.status_code == 401
    assert "WWW-Authenticate" in exc.value.headers
    assert 'Bearer realm="mcp"' in exc.value.headers["WWW-Authenticate"]
    assert 'error="invalid_token"' in exc.value.headers["WWW-Authenticate"]


@pytest.mark.asyncio
async def test_require_mcp_bearer_invalid_format():
    """Invalid authorization header format returns 401."""
    from starlette.requests import Request
    scope = {"type": "http", "method": "POST", "path": "/mcp", "headers": [(b"authorization", b"Basic abc123")]}
    request = Request(scope)

    with pytest.raises(HTTPException) as exc:
        await require_mcp_bearer(request)
    assert exc.value.status_code == 401


@pytest.mark.asyncio
async def test_session_token_rejected():
    """Clerk session tokens are rejected as OAuth access tokens."""
    from starlette.requests import Request
    scope = {"type": "http", "method": "POST", "path": "/mcp", "headers": [(b"authorization", b"Bearer __session_abc123")]}
    request = Request(scope)

    with pytest.raises(HTTPException) as exc:
        await require_mcp_bearer(request)
    assert exc.value.status_code == 401
    assert "session_token_not_accepted" in exc.value.headers.get("WWW-Authenticate", "")


@pytest.mark.asyncio
@patch("mcp_clerk_auth._fetch_jwks")
async def test_validate_clerk_bearer_token_valid(mock_fetch_jwks):
    """Valid Clerk JWT with correct issuer, audience, and expiry is accepted."""
    import jwt
    from cryptography.hazmat.primitives.asymmetric.rsa import RSAPublicKey
    from cryptography.hazmat.primitives import serialization
    from jwt.algorithms import RSAAlgorithm

    # Generate a real RSA key pair
    from cryptography.hazmat.primitives.asymmetric import rsa
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = private_key.public_key()
    pem = public_key.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("utf-8")

    # Create JWKS mock
    from jwt.algorithms import RSAAlgorithm as RA
    jwk = RA.from_jwk(None) if False else None
    # Build JWKS from the public key
    jwks_public = RSAAlgorithm.to_jwk(public_key)
    jwks_dict = json.loads(jwks_public)
    jwks_dict["kid"] = "test-kid-1"
    mock_fetch_jwks.return_value = {"keys": [jwks_dict]}

    now = int(time.time())
    token = jwt.encode(
        {
            "iss": "https://clerk.fsmarketing.pro",
            "sub": "user_1",
            "aud": "https://mcp.fsmarketing.pro/mcp",
            "exp": now + 3600,
            "iat": now,
        },
        private_key,
        algorithm="RS256",
        headers={"kid": "test-kid-1"},
    )

    payload = await validate_clerk_bearer_token(token)
    assert payload["sub"] == "user_1"
    assert payload["aud"] == "https://mcp.fsmarketing.pro/mcp"
    assert payload["iss"] == "https://clerk.fsmarketing.pro"


@pytest.mark.asyncio
@patch("mcp_clerk_auth._fetch_jwks")
async def test_validate_clerk_bearer_token_wrong_audience(mock_fetch_jwks):
    """Token with wrong audience is rejected."""
    import jwt
    from cryptography.hazmat.primitives.asymmetric import rsa

    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    from jwt.algorithms import RSAAlgorithm
    jwks_public = RSAAlgorithm.to_jwk(private_key.public_key())
    jwks_dict = json.loads(jwks_public)
    jwks_dict["kid"] = "test-kid-2"
    mock_fetch_jwks.return_value = {"keys": [jwks_dict]}

    now = int(time.time())
    token = jwt.encode(
        {
            "iss": "https://clerk.fsmarketing.pro",
            "sub": "user_1",
            "aud": "https://wrong-audience.example.com",
            "exp": now + 3600,
            "iat": now,
        },
        private_key,
        algorithm="RS256",
        headers={"kid": "test-kid-2"},
    )

    with pytest.raises(HTTPException) as exc:
        await validate_clerk_bearer_token(token)
    assert exc.value.status_code == 401


@pytest.mark.asyncio
@patch("mcp_clerk_auth._fetch_jwks")
async def test_validate_clerk_bearer_token_expired(mock_fetch_jwks):
    """Expired token is rejected."""
    import jwt
    from cryptography.hazmat.primitives.asymmetric import rsa

    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    from jwt.algorithms import RSAAlgorithm
    jwks_public = RSAAlgorithm.to_jwk(private_key.public_key())
    jwks_dict = json.loads(jwks_public)
    jwks_dict["kid"] = "test-kid-3"
    mock_fetch_jwks.return_value = {"keys": [jwks_dict]}

    now = int(time.time())
    token = jwt.encode(
        {
            "iss": "https://clerk.fsmarketing.pro",
            "sub": "user_1",
            "aud": "https://mcp.fsmarketing.pro/mcp",
            "exp": now - 3600,  # Expired 1 hour ago
            "iat": now - 7200,
        },
        private_key,
        algorithm="RS256",
        headers={"kid": "test-kid-3"},
    )

    with pytest.raises(HTTPException) as exc:
        await validate_clerk_bearer_token(token)
    assert exc.value.status_code == 401


@pytest.mark.asyncio
@patch("mcp_clerk_auth._fetch_jwks")
async def test_validate_clerk_bearer_token_invalid_signature(mock_fetch_jwks):
    """Token signed with wrong key is rejected."""
    import jwt
    from cryptography.hazmat.primitives.asymmetric import rsa

    key1 = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    key2 = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    from jwt.algorithms import RSAAlgorithm
    jwks_public = RSAAlgorithm.to_jwk(key2.public_key())
    jwks_dict = json.loads(jwks_public)
    jwks_dict["kid"] = "test-kid-4"
    mock_fetch_jwks.return_value = {"keys": [jwks_dict]}

    now = int(time.time())
    token = jwt.encode(
        {
            "iss": "https://clerk.fsmarketing.pro",
            "sub": "user_1",
            "aud": "https://mcp.fsmarketing.pro/mcp",
            "exp": now + 3600,
            "iat": now,
        },
        key1,  # Signed with key1, but JWKS has key2's public key
        algorithm="RS256",
        headers={"kid": "test-kid-4"},
    )

    with pytest.raises(HTTPException) as exc:
        await validate_clerk_bearer_token(token)
    assert exc.value.status_code == 401


@pytest.mark.asyncio
async def test_report_mcp_activity_no_secret_key(monkeypatch):
    """report_mcp_activity is a no-op when CLERK_SECRET_KEY is not set."""
    monkeypatch.delenv("CLERK_SECRET_KEY", raising=False)
    # Reload module to pick up env change
    import importlib
    import mcp_clerk_auth
    importlib.reload(mcp_clerk_auth)

    # Should not raise
    await mcp_clerk_auth.report_mcp_activity("mcp.test", "user_1", True, 100)
