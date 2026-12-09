"""Additive Clerk authentication with verified session checks and Basic fallback.

Existing Basic credentials remain valid. A Clerk session is accepted only when
Clerk verifies it, and only when the verified user has platform owner/admin
role or organization administration permission. No request-supplied role or
identity header is trusted.
"""
from __future__ import annotations

import os
import secrets
from types import SimpleNamespace
from typing import Any

import httpx

from clerk_backend_api import Clerk
from clerk_backend_api.security.types import AuthenticateRequestOptions
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPBasic, HTTPBasicCredentials

security = HTTPBasic(auto_error=False)

PLATFORM_ADMIN_ROLES = {"owner", "admin"}
ORG_ADMIN_ROLES = {"org:admin"}
ORG_ADMIN_PERMISSIONS = {"org:sys_memberships:manage", "org:sys_profile:manage"}
DEFAULT_AUTHORIZED_PARTIES = [
    "https://fsmarketing.pro",
    "https://www.fsmarketing.pro",
    "https://admin.fsmarketing.pro",
    "https://portal.fsmarketing.pro",
    "https://accounts.fsmarketing.pro",
]
WWW_AUTHENTICATE = 'Basic realm="FSMarketing"'


def _unauthorized() -> HTTPException:
    return HTTPException(status_code=401, detail="Authentication required", headers={"WWW-Authenticate": WWW_AUTHENTICATE})


def _basic_valid(credentials: HTTPBasicCredentials | None) -> bool:
    password = os.getenv("APP_PASSWORD", "")
    username = os.getenv("APP_USER", "admin")
    if not password or credentials is None:
        return False
    return secrets.compare_digest(credentials.username.encode(), username.encode()) and secrets.compare_digest(
        credentials.password.encode(), password.encode()
    )


def _authorized_parties() -> list[str]:
    configured = os.getenv("CLERK_AUTHORIZED_PARTIES", "").strip()
    if not configured:
        return list(DEFAULT_AUTHORIZED_PARTIES)
    return [part.strip() for part in configured.split(",") if part.strip()]


def _public_metadata(user: Any) -> dict[str, Any]:
    metadata = getattr(user, "public_metadata", None)
    if metadata is None and isinstance(user, dict):
        metadata = user.get("public_metadata")
    return metadata if isinstance(metadata, dict) else {}


def _clerk_options(secret_key: str) -> AuthenticateRequestOptions:
    return AuthenticateRequestOptions(
        secret_key=secret_key,
        jwt_key=os.getenv("CLERK_JWT_KEY") or None,
        authorized_parties=_authorized_parties(),
        audience=os.getenv("CLERK_AUDIENCE") or None,
    )


def _clerk_request(req: Request) -> Request | SimpleNamespace:
    """Remove non-Bearer Authorization headers that hide a Clerk __session cookie."""
    authorization = req.headers.get("authorization", "")
    if not authorization or authorization.startswith("Bearer "):
        return req
    headers = [(key, value) for key, value in req.headers.items() if key.lower() != "authorization"]
    return SimpleNamespace(headers=httpx.Headers(headers))


def _verified_clerk_identity(req: Request) -> dict[str, Any] | None:
    """Return identity only after Clerk has verified the session token."""
    secret_key = os.getenv("CLERK_SECRET_KEY", "").strip()
    if not secret_key:
        return None

    try:
        clerk = Clerk(bearer_auth=secret_key)
        request_state = clerk.authenticate_request(_clerk_request(req), _clerk_options(secret_key))
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Clerk verification unavailable") from exc

    if not request_state.is_signed_in:
        return None

    payload = request_state.payload if isinstance(request_state.payload, dict) else {}
    user_id = payload.get("sub")
    if not isinstance(user_id, str) or not user_id:
        return None

    try:
        user = clerk.users.get(user_id=user_id)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Clerk user verification unavailable") from exc

    metadata = _public_metadata(user)
    platform_role = metadata.get("role", "")
    platform_role = platform_role.lower() if isinstance(platform_role, str) else ""
    org_role = payload.get("org_role") if isinstance(payload.get("org_role"), str) else None
    org_permissions_value = payload.get("org_permissions")
    org_permissions = [x for x in org_permissions_value if isinstance(x, str)] if isinstance(org_permissions_value, list) else []

    return {
        "type": "clerk",
        "user_id": user_id,
        "platform_role": platform_role,
        "org_id": payload.get("org_id") if isinstance(payload.get("org_id"), str) else None,
        "org_slug": payload.get("org_slug") if isinstance(payload.get("org_slug"), str) else None,
        "org_role": org_role,
        "org_permissions": org_permissions,
        "email": payload.get("email") if isinstance(payload.get("email"), str) else None,
    }


def _clerk_is_admin(identity: dict[str, Any]) -> bool:
    platform_role = identity.get("platform_role")
    org_role = identity.get("org_role")
    org_permissions = identity.get("org_permissions")
    permissions = set(org_permissions) if isinstance(org_permissions, list) else set()
    return (
        platform_role in PLATFORM_ADMIN_ROLES
        or org_role in ORG_ADMIN_ROLES
        or bool(permissions & ORG_ADMIN_PERMISSIONS)
    )


def authorize(req: Request, credentials: HTTPBasicCredentials | None = Depends(security)) -> dict[str, Any]:
    """Accept verified Clerk admins or existing Basic-auth users; reject all others."""
    if _basic_valid(credentials):
        username = credentials.username if credentials else os.getenv("APP_USER", "admin")
        return {"type": "basic", "user": username, "role": "owner"}

    identity = _verified_clerk_identity(req)
    if identity and _clerk_is_admin(identity):
        return identity

    raise _unauthorized()
