from types import SimpleNamespace

import pytest
from fastapi import HTTPException, Request
from fastapi.security import HTTPBasicCredentials

import clerk_auth
from clerk_auth import authorize


def request():
    return Request(scope={"type": "http", "headers": [], "method": "GET", "path": "/"})


def basic(username="admin", password="wrong"):
    return HTTPBasicCredentials(username=username, password=password)


def test_valid_basic_credentials_remain_supported(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "test-only-password")
    monkeypatch.setenv("APP_USER", "admin")
    monkeypatch.setattr(clerk_auth, "_verified_clerk_identity", lambda req: pytest.fail("Clerk must not be called"))

    result = authorize(request(), basic(password="test-only-password"))

    assert result == {"type": "basic", "user": "admin", "role": "owner"}


def test_invalid_basic_credentials_can_use_verified_clerk_owner(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "test-only-password")
    monkeypatch.setattr(
        clerk_auth,
        "_verified_clerk_identity",
        lambda req: {
            "type": "clerk",
            "user_id": "user_1",
            "platform_role": "owner",
            "org_role": None,
            "org_permissions": [],
        },
    )

    result = authorize(request(), basic())

    assert result["type"] == "clerk"
    assert result["user_id"] == "user_1"


@pytest.mark.parametrize("platform_role", ["owner", "admin"])
def test_verified_clerk_platform_admins_are_authorized(monkeypatch, platform_role):
    monkeypatch.setenv("APP_PASSWORD", "test-only-password")
    monkeypatch.setattr(
        clerk_auth,
        "_verified_clerk_identity",
        lambda req: {
            "type": "clerk",
            "user_id": "user_1",
            "platform_role": platform_role,
            "org_role": "org:member",
            "org_permissions": [],
        },
    )

    result = authorize(request(), basic())

    assert result["platform_role"] == platform_role


def test_verified_clerk_organization_admin_is_authorized(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "test-only-password")
    monkeypatch.setattr(
        clerk_auth,
        "_verified_clerk_identity",
        lambda req: {
            "type": "clerk",
            "user_id": "user_1",
            "platform_role": "customer",
            "org_id": "org_1",
            "org_role": "org:admin",
            "org_permissions": [],
        },
    )

    result = authorize(request(), basic())

    assert result["org_role"] == "org:admin"


@pytest.mark.parametrize(
    "identity",
    [
        {"type": "clerk", "user_id": "user_1", "platform_role": "customer", "org_role": "org:member", "org_permissions": []},
        {"type": "clerk", "user_id": "user_1", "platform_role": "", "org_role": None, "org_permissions": []},
        {"type": "clerk", "user_id": "user_1", "platform_role": "customer", "org_role": None, "org_permissions": []},
    ],
)
def test_verified_non_admin_clerk_users_are_rejected(monkeypatch, identity):
    monkeypatch.setenv("APP_PASSWORD", "test-only-password")
    monkeypatch.setattr(clerk_auth, "_verified_clerk_identity", lambda req: identity)

    with pytest.raises(HTTPException) as exc:
        authorize(request(), basic())

    assert exc.value.status_code == 401


def test_signed_out_or_invalid_credentials_are_rejected(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "test-only-password")
    monkeypatch.setattr(clerk_auth, "_verified_clerk_identity", lambda req: None)

    with pytest.raises(HTTPException) as exc:
        authorize(request(), basic())

    assert exc.value.status_code == 401


def test_invalid_basic_header_does_not_hide_clerk_session_cookie():
    req = Request(
        scope={
            "type": "http",
            "headers": [(b"authorization", b"Basic invalid"), (b"cookie", b"__session=jwt")],
            "method": "GET",
            "path": "/",
        }
    )

    prepared = clerk_auth._clerk_request(req)

    assert prepared.headers.get("Authorization") is None
    assert prepared.headers.get("cookie") == "__session=jwt"


def test_verified_clerk_identity_uses_clerk_verification_and_public_metadata(monkeypatch):
    monkeypatch.setenv("CLERK_SECRET_KEY", "test-clerk-secret")
    monkeypatch.setenv("CLERK_AUTHORIZED_PARTIES", "https://fsmarketing.pro, https://admin.fsmarketing.pro")
    captured = {}

    class FakeUsers:
        def get(self, *, user_id):
            captured["user_id"] = user_id
            return SimpleNamespace(public_metadata={"role": "owner"})

    class FakeClerk:
        def __init__(self, *, bearer_auth):
            captured["bearer_auth"] = bearer_auth
            self.users = FakeUsers()

        def authenticate_request(self, req, options):
            captured["options"] = options
            return SimpleNamespace(
                is_signed_in=True,
                payload={
                    "sub": "user_1",
                    "org_id": "org_1",
                    "org_role": "org:admin",
                    "org_permissions": ["org:sys_memberships:manage"],
                },
            )

    monkeypatch.setattr(clerk_auth, "Clerk", FakeClerk)

    identity = clerk_auth._verified_clerk_identity(request())

    assert identity is not None
    assert identity["user_id"] == "user_1"
    assert identity["platform_role"] == "owner"
    assert identity["org_role"] == "org:admin"
    assert identity["org_permissions"] == ["org:sys_memberships:manage"]
    assert captured["user_id"] == "user_1"
    assert captured["bearer_auth"] == "test-clerk-secret"
    assert captured["options"].secret_key == "test-clerk-secret"
    assert captured["options"].authorized_parties == [
        "https://fsmarketing.pro",
        "https://admin.fsmarketing.pro",
    ]


def test_verified_clerk_identity_rejects_signed_out_requests(monkeypatch):
    monkeypatch.setenv("CLERK_SECRET_KEY", "test-clerk-secret")

    class FakeClerk:
        def __init__(self, *, bearer_auth):
            self.users = SimpleNamespace(get=lambda **kwargs: pytest.fail("users.get must not run"))

        def authenticate_request(self, req, options):
            return SimpleNamespace(is_signed_in=False, payload=None)

    monkeypatch.setattr(clerk_auth, "Clerk", FakeClerk)

    assert clerk_auth._verified_clerk_identity(request()) is None


def test_clerk_verification_errors_fail_closed(monkeypatch):
    monkeypatch.setenv("CLERK_SECRET_KEY", "test-clerk-secret")

    class FakeClerk:
        def __init__(self, *, bearer_auth):
            self.users = SimpleNamespace()

        def authenticate_request(self, req, options):
            raise RuntimeError("clerk unavailable")

    monkeypatch.setattr(clerk_auth, "Clerk", FakeClerk)

    with pytest.raises(HTTPException) as exc:
        clerk_auth._verified_clerk_identity(request())

    assert exc.value.status_code == 503
