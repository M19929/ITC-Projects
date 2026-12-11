"""HTTP contract of the AI service against the real database."""
import pytest

from app import db
from app.config import load_settings

ORIGIN = "http://localhost:5173"
PROBLEM_KEYS = {"type", "title", "status", "detail", "instance", "code", "traceId", "correlationId"}


def auth(t):
    return {"Authorization": f"Bearer {t}"}


def test_health(client):
    assert client.get("/health/live").json()["status"] == "Healthy"
    ready = client.get("/health/ready")
    assert ready.status_code == 200 and ready.json()["checks"]["database"]["status"] == "Healthy"


def test_guest_chat_returns_egp_products(client):
    r = client.post("/api/v1/ai/chat", json={"message": "Educational toys for a 2 year old under EGP 500"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["conversationId"] is None and body["currency"] == "EGP"
    assert body["understood"]["ageMonths"] == 24 and body["understood"]["budget"] == 500
    assert body["items"], "expected at least one match"
    for item in body["items"]:
        assert item["price"] <= 500 and item["priceText"].startswith("EGP ")
        assert not (item["hasSmallParts"] and item["minAgeMonths"] < 36)
    assert "$" not in r.text


def test_signed_in_chat_is_saved_and_private(client, token, family):
    if family["child"] is None:
        pytest.skip("demo parent has no child")
    parent = auth(token(family["parent"]))
    first = client.post("/api/v1/ai/chat", headers=parent,
                        json={"message": "ملابس قطن", "childId": family["child"]}).json()
    cid = first["conversationId"]
    assert isinstance(cid, int)
    again = client.post("/api/v1/ai/chat", headers=parent, json={"message": "and shoes?", "conversationId": cid})
    assert again.json()["conversationId"] == cid
    msgs = client.get(f"/api/v1/ai/conversations/{cid}/messages", headers=parent).json()
    assert [m["sender"] for m in msgs][:4] == ["User", "AI", "User", "AI"]
    assert any(c["conversationId"] == cid for c in client.get("/api/v1/ai/conversations", headers=parent).json())

    stranger = auth(token(family["other"]))
    assert client.get(f"/api/v1/ai/conversations/{cid}/messages", headers=stranger).status_code == 404
    r = client.post("/api/v1/ai/chat", headers=stranger, json={"message": "hi", "conversationId": cid})
    assert r.status_code == 404
    r = client.post("/api/v1/ai/chat", headers=stranger, json={"message": "hi", "childId": family["child"]})
    assert r.status_code == 404 and r.json()["code"] == "not_found"


def test_guest_cannot_use_child_or_conversation(client, family):
    r = client.post("/api/v1/ai/chat", json={"message": "hi", "childId": family["child"] or 1})
    assert r.status_code == 401 and r.headers["content-type"].startswith("application/problem+json")


def test_auth_errors(client, token, family, settings):
    assert client.get("/api/v1/ai/conversations").status_code == 401
    bad = auth(token(family["parent"], secret="x" * 40))
    r = client.get("/api/v1/ai/conversations", headers=bad)
    assert r.status_code == 401 and PROBLEM_KEYS <= set(r.json())
    expired = auth(token(family["parent"], exp=1))
    assert client.get("/api/v1/ai/conversations", headers=expired).status_code == 401
    wrong_aud = auth(token(family["parent"], aud="someone-else"))
    assert client.get("/api/v1/ai/conversations", headers=wrong_aud).status_code == 401
    ghost = auth(token(987654321))
    assert client.post("/api/v1/ai/chat", headers=ghost, json={"message": "hi"}).status_code == 401


def test_validation_problem_shape(client):
    r = client.post("/api/v1/ai/chat", json={"message": "", "userId": 1})
    assert r.status_code == 400
    body = r.json()
    assert body["code"] == "validation_failed" and PROBLEM_KEYS <= set(body)
    assert "message" in body["errors"] and "userId" in body["errors"]
    assert client.post("/api/v1/ai/chat", json={"message": "<script>"}).status_code == 400
    assert client.post("/api/v1/ai/compare", json={"productIds": [1, 1]}).status_code == 400
    r = client.post("/api/v1/ai/chat", content="message=hi", headers={"Content-Type": "text/plain"})
    assert r.status_code == 415
    r = client.post("/api/v1/ai/chat", content="{" + " " * 20000 + "}", headers={"Content-Type": "application/json"})
    assert r.status_code == 413


def test_body_limit_counts_streamed_bytes(client):
    # A streamed (chunked) body has no Content-Length: the 16 KB limit must apply to the bytes received.
    def big():
        yield b'{"message": "'
        for _ in range(40):
            yield b"x" * 1024
        yield b'"}'

    r = client.post("/api/v1/ai/chat", content=big(), headers={"Content-Type": "application/json"})
    assert r.status_code == 413, r.text
    assert r.json()["code"] == "payload_too_large"
    assert r.headers["x-correlation-id"]

    def small():
        yield b'{"message": "soft toys"}'

    assert client.post("/api/v1/ai/chat", content=small(), headers={"Content-Type": "application/json"}).status_code == 200


def test_rate_limiter_forgets_idle_callers():
    from app.main import RateLimiter

    clock = [1000.0]
    limiter = RateLimiter(5, clock=lambda: clock[0])
    for i in range(200):
        limiter.check(f"ip:10.0.0.{i}")
    assert len(limiter.hits) == 200
    clock[0] += 61  # every caller has been idle for longer than the window
    limiter.check("ip:10.0.1.1")
    assert set(limiter.hits) == {"ip:10.0.1.1"}


def test_recommendations_and_suitability_persist_enum_values(client, token, family):
    if family["child"] is None:
        pytest.skip("demo parent has no child")
    parent = auth(token(family["parent"]))
    rec = client.post("/api/v1/ai/recommendations", headers=parent, json={"childId": family["child"], "topN": 3})
    assert rec.status_code == 200 and isinstance(rec.json()["recommendationId"], int)
    assert len(rec.json()["items"]) <= 3

    r = client.post("/api/v1/ai/suitability", headers=parent,
                    json={"productId": family["product"], "childId": family["child"], "save": True})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] in {"Suitable", "PartiallySuitable", "NotSuitable"}
    row = db.fetch_one("SELECT SuitabilityStatus FROM ProductSuitabilityAssessments WHERE SuitabilityID = ?",
                       (body["suitabilityId"],))
    assert row["SuitabilityStatus"] == body["status"]

    stranger = auth(token(family["other"]))
    r = client.post("/api/v1/ai/suitability", headers=stranger,
                    json={"productId": family["product"], "childId": family["child"]})
    assert r.status_code == 404


def test_compare_safety_fabric(client, family):
    ids = [p["ProductID"] for p in db.fetch_all("SELECT TOP 2 ProductID FROM Products WHERE IsActive = 1 ORDER BY ProductID")]
    r = client.post("/api/v1/ai/compare", json={"productIds": ids})
    assert r.status_code == 200 and r.json()["comparisonId"] is None
    assert len(r.json()["products"]) == 2 and r.json()["insights"]
    assert client.post("/api/v1/ai/compare", json={"productIds": [ids[0], 99999999]}).status_code == 404

    s = client.get(f"/api/v1/ai/products/{family['product']}/safety").json()
    assert "notice" in s and isinstance(s["hasSmallParts"], bool)
    f = client.get(f"/api/v1/ai/products/{family['product']}/fabric").json()
    assert f["summary"] and 0 <= f["cottonPercent"] <= 100
    assert client.get("/api/v1/ai/products/99999999/fabric").status_code == 404


def test_cors_and_security_headers(client):
    pre = client.options("/api/v1/ai/chat", headers={"Origin": ORIGIN, "Access-Control-Request-Method": "POST",
                                                      "Access-Control-Request-Headers": "authorization,content-type"})
    assert pre.status_code == 200
    assert pre.headers["access-control-allow-origin"] == ORIGIN
    assert pre.headers["access-control-allow-credentials"] == "true"
    evil = client.options("/api/v1/ai/chat", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in evil.headers
    r = client.get("/health/live", headers={"X-Correlation-ID": "abc-123"})
    assert r.headers["x-correlation-id"] == "abc-123"
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"
    assert "default-src 'none'" in r.headers["content-security-policy"]


def test_rate_limit(settings):
    from fastapi.testclient import TestClient

    from app.main import create_app
    from dataclasses import replace
    c = TestClient(create_app(replace(settings, chat_per_minute=2)))
    codes = [c.post("/api/v1/ai/compare", json={"productIds": [1, 2, 3, 4][:2]}).status_code for _ in range(3)]
    assert codes[-1] == 429
    last = c.post("/api/v1/ai/compare", json={"productIds": [1, 2]})
    assert last.status_code == 429 and int(last.headers["retry-after"]) >= 1


def test_database_down_is_503_without_details(settings):
    from dataclasses import replace

    from fastapi.testclient import TestClient

    from app.main import create_app
    broken = replace(settings, odbc_connection=settings.odbc_connection.replace("SERVER=", "SERVER=127.0.0.1,1;x=", 1),
                     db_timeout=2)
    c = TestClient(create_app(broken), raise_server_exceptions=False)
    try:
        assert c.get("/health/ready").status_code == 503
        r = c.post("/api/v1/ai/chat", json={"message": "toys"})
        assert r.status_code == 503 and r.json()["code"] == "upstream_unavailable"
        assert "pyodbc" not in r.text and "PWD" not in r.text
    finally:
        db.configure(settings.odbc_connection, settings.db_timeout)


def test_bad_config_exits_78():
    with pytest.raises(SystemExit) as e:
        load_settings({"LITTLENEST_JWT_SECRET": "short", "LITTLENEST_CORS_ALLOWED_ORIGINS": "*"})
    assert e.value.code == 78


def test_trusted_proxies_are_opt_in_and_validated():
    # Default: X-Forwarded-For is ignored, so a client cannot pick its own rate-limit bucket.
    assert load_settings({"LITTLENEST_TRUSTED_PROXIES": ""}).trusted_proxies == ()
    s = load_settings({"LITTLENEST_TRUSTED_PROXIES": "10.0.0.5, ::1"})
    assert s.trusted_proxies == ("10.0.0.5", "::1")
    with pytest.raises(SystemExit) as e:
        load_settings({"LITTLENEST_TRUSTED_PROXIES": "10.0.0.5,not-an-ip"})
    assert e.value.code == 78
