"""Shared fixtures. API tests use the real LittleNestDB from the repository-root .env (the same
database Identity and Commerce use) and sign their own JWTs with the shared secret, so they need
SQL Server running and the demo data seeded (scripts/dev-up.sh + scripts/seed-demo-catalog.mjs)."""
import time

import jwt
import pytest

from app import db
from app.config import load_settings


@pytest.fixture(scope="session")
def settings():
    return load_settings()


@pytest.fixture(scope="session")
def client(settings):
    from fastapi.testclient import TestClient

    from app.main import create_app
    try:
        db.configure(settings.odbc_connection, 5)
        db.ping()
    except Exception:  # noqa: BLE001
        pytest.skip("SQL Server is not reachable: start it with scripts/dev-up.sh")
    return TestClient(create_app(settings))


@pytest.fixture(scope="session")
def token(settings):
    def make(user_id: int, role: str = "Customer", **overrides) -> str:
        now = int(time.time())
        claims = {"sub": str(user_id), "role": role, "iss": settings.jwt_issuer, "aud": settings.jwt_audience,
                  "iat": now, "exp": now + 600, **overrides}
        return jwt.encode(claims, overrides.pop("secret", settings.jwt_secret), algorithm="HS256")
    return make


@pytest.fixture(scope="session")
def family(client):
    """The demo parent and their first child, plus another user who does not own that child."""
    parent = db.fetch_one("SELECT UserID FROM Users WHERE Email = ?", ("parent@littlenest.local",))
    if not parent:
        pytest.skip("Demo data missing: run scripts/dev-up.sh")
    kid = db.fetch_one("SELECT TOP 1 ChildID, ChildName FROM ChildProfiles WHERE UserID = ? ORDER BY ChildID",
                       (parent["UserID"],))
    other = db.fetch_one("SELECT TOP 1 UserID FROM Users WHERE UserID <> ? ORDER BY UserID", (parent["UserID"],))
    product = db.fetch_one("SELECT TOP 1 ProductID FROM Products WHERE IsActive = 1 ORDER BY ProductID")
    return {"parent": parent["UserID"], "child": kid["ChildID"] if kid else None,
            "childName": kid["ChildName"] if kid else None, "other": other["UserID"], "product": product["ProductID"]}
