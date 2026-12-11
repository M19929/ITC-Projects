"""LittleNest AI service (FastAPI, port 5103 by default).

Routes (all JSON, camelCase; errors are problem+json like Identity and Commerce):
  GET  /health/live, /health/ready
  POST /api/v1/ai/chat                         guest or signed in (signed in: saved to AIConversations/AIMessages)
  GET  /api/v1/ai/conversations                signed in: my conversations
  GET  /api/v1/ai/conversations/{id}/messages  signed in: owner only
  POST /api/v1/ai/recommendations              signed in (saved to Recommendations/RecommendationProducts)
  POST /api/v1/ai/compare                      guest or signed in (signed in: saved to ProductComparisons)
  POST /api/v1/ai/suitability                  signed in, own child only (save=true: ProductSuitabilityAssessments)
  GET  /api/v1/ai/products/{id}/safety         public
  GET  /api/v1/ai/products/{id}/fabric         public
"""
from __future__ import annotations

import json
import logging
import sys
import threading
import time
import uuid
from collections import deque
from typing import Callable

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from . import auth, db, engine, errors, repository
from .auth import Caller, optional_caller, required_caller
from .config import Settings, load_settings
from .errors import ApiError
from .schemas import ChatRequest, CompareRequest, RecommendationRequest, SuitabilityRequest

SERVICE = "littlenest-ai"
MAX_BODY_BYTES = 16 * 1024
log = logging.getLogger("littlenest.ai")


class _JsonLog(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        entry = {"ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(record.created)), "level": record.levelname,
                 "service": SERVICE, "msg": record.getMessage(), "correlationId": errors.correlation_id.get()}
        if record.exc_info:
            entry["exception"] = self.formatException(record.exc_info)
        return json.dumps(entry, ensure_ascii=False)


class RateLimiter:
    """Small in-memory sliding window per caller (user id or client IP). Callers idle for longer than the
    window are dropped (swept at most once per window), so the table cannot grow without bound."""

    WINDOW = 60.0

    def __init__(self, per_minute: int, clock: Callable[[], float] = time.monotonic):
        self.per_minute, self.clock, self.lock = per_minute, clock, threading.Lock()
        self.hits: dict[str, deque[float]] = {}
        self._last_sweep = clock()

    def _sweep(self, now: float) -> None:
        for key in [k for k, q in self.hits.items() if not q or now - q[-1] > self.WINDOW]:
            del self.hits[key]
        self._last_sweep = now

    def check(self, key: str) -> None:
        now = self.clock()
        with self.lock:
            if now - self._last_sweep >= self.WINDOW:
                self._sweep(now)
            q = self.hits.setdefault(key, deque())
            while q and now - q[0] > self.WINDOW:
                q.popleft()
            if len(q) >= self.per_minute:
                retry = max(1, int(60 - (now - q[0])) + 1)
                raise ApiError(429, "too_many_requests", "Too many assistant requests. Wait a moment and try again.",
                               headers={"Retry-After": str(retry)})
            q.append(now)


class BodyLimit:
    """Enforces the request-body limit on the bytes actually received. The Content-Length check in the
    context middleware rejects honest large requests early; this also stops a chunked request (no
    Content-Length) before more than `limit` bytes are buffered. The 413 is raised as an HTTPException,
    which FastAPI re-raises from body parsing, so it becomes the usual problem+json response."""

    def __init__(self, app: ASGIApp, limit: int):
        self.app, self.limit = app, limit

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        received = 0

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.limit:
                    raise StarletteHTTPException(413, "The request body is too large.")
            return message

        await self.app(scope, limited_receive, send)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(_JsonLog() if settings.log_format == "json" else logging.Formatter("%(levelname)s %(message)s"))
    log.handlers[:] = [handler]
    log.setLevel(logging.INFO)
    log.propagate = False

    db.configure(settings.odbc_connection, settings.db_timeout)
    auth.configure(settings.jwt_secret, settings.jwt_issuer, settings.jwt_audience)
    limiter = RateLimiter(settings.chat_per_minute)

    app = FastAPI(title="LittleNest AI Service", version="2.0.0",
                  description="Recommendations, assistant chat, comparison, suitability, safety and fabric analysis "
                              "grounded in LittleNestDB. Prices in EGP.")
    errors.install(app)
    # Added first = innermost: the endpoint reads the body straight through it (no BaseHTTPMiddleware task group
    # in between, which would wrap the 413 in an ExceptionGroup), and the response still passes through the
    # context and CORS middleware below.
    app.add_middleware(BodyLimit, limit=MAX_BODY_BYTES)

    @app.middleware("http")
    async def _context(request: Request, call_next):
        incoming = request.headers.get(errors.CORRELATION_HEADER, "")
        cid = incoming if incoming and len(incoming) <= 64 and incoming.replace("-", "").isalnum() else uuid.uuid4().hex
        errors.correlation_id.set(cid)
        request.state.trace_id = errors.new_trace_id()
        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > MAX_BODY_BYTES:
            response = errors.problem(request, 413, "payload_too_large", "The request body is too large.")
        elif request.method in ("POST", "PUT") and not request.headers.get("content-type", "").startswith("application/json"):
            response = errors.problem(request, 415, "unsupported_media_type", "Unsupported content type. Send 'Content-Type: application/json'.")
        else:
            started = time.perf_counter()
            response = await call_next(request)
            if request.url.path.startswith("/api/"):
                log.info("%s %s -> %s in %.0f ms", request.method, request.url.path, response.status_code,
                         (time.perf_counter() - started) * 1000)
        h = response.headers
        h["X-Correlation-ID"] = cid
        h["X-Content-Type-Options"] = "nosniff"
        h["X-Frame-Options"] = "DENY"
        h["Referrer-Policy"] = "strict-origin-when-cross-origin"
        h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=()"
        if not request.url.path.startswith(("/docs", "/openapi.json")):
            h["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        if request.headers.get("authorization"):
            h["Cache-Control"] = "no-store"
        return response

    # Added last = outermost, so CORS headers are present on every response, errors included.
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
                       allow_methods=["GET", "POST", "OPTIONS"],
                       allow_headers=["Authorization", "Content-Type", "Accept", errors.CORRELATION_HEADER],
                       expose_headers=[errors.CORRELATION_HEADER, "Retry-After"], max_age=600)

    # ───────── helpers ─────────

    def signed_in(caller: Caller | None) -> Caller | None:
        if caller is not None and not repository.user_exists(caller.user_id):
            raise ApiError(401, "unauthorized", "This account no longer exists. Sign in again.")
        return caller

    def own_child(caller: Caller | None, child_id: int | None):
        if child_id is None:
            return None
        if caller is None:
            raise ApiError(401, "unauthorized", "Sign in to use a child profile.")
        child = repository.child(caller.user_id, child_id)
        if child is None:
            raise ApiError(404, "not_found", "Child profile not found.")
        return child

    def limit(request: Request, caller: Caller | None) -> None:
        limiter.check(f"user:{caller.user_id}" if caller else f"ip:{request.client.host if request.client else '?'}")

    def card(p: dict) -> dict:
        return {"productId": p["id"], "name": p["name"], "price": p["price"], "priceText": engine.money(p["price"]),
                "currency": "EGP", "storeName": p["storeName"], "categoryId": p["categoryId"],
                "minAgeMonths": p["minAge"], "maxAgeMonths": p["maxAge"], "hasSmallParts": p["hasSmallParts"],
                "rating": p["rating"], "reviewCount": p["reviewCount"]}

    def with_products(items: list[dict], products: list[dict]) -> list[dict]:
        by_id = {p["id"]: p for p in products}
        return [{**card(by_id[i["productId"]]), "score": i["score"], "reasons": i["reasons"]} for i in items if i["productId"] in by_id]

    def child_view(child: dict | None) -> dict | None:
        if not child:
            return None
        return {"childId": child["id"], "name": child["name"], "ageMonths": engine.age_in_months(child["dob"]),
                "interests": child["interests"]}

    # ───────── health ─────────

    @app.get("/health/live", include_in_schema=False)
    def live():
        return {"service": SERVICE, "status": "Healthy", "checks": {"self": {"status": "Healthy"}}}

    @app.get("/health/ready", include_in_schema=False)
    def ready():
        started = time.perf_counter()
        try:
            db.ping()
            status, desc = "Healthy", None
        except Exception as exc:  # noqa: BLE001 - reported as Unhealthy, details only in the log
            log.error("Readiness: database check failed: %s", exc)
            status, desc = "Unhealthy", "database unreachable"
        body = {"service": SERVICE, "status": status, "totalDurationMs": round((time.perf_counter() - started) * 1000, 1),
                "checks": {"self": {"status": "Healthy"}, "database": {"status": status, "description": desc}}}
        return JSONResponse(body, status_code=200 if status == "Healthy" else 503)

    # ───────── assistant ─────────

    @app.post("/api/v1/ai/chat")
    def chat(body: ChatRequest, request: Request, caller: Caller | None = Depends(optional_caller)):
        caller = signed_in(caller)
        limit(request, caller)
        child = own_child(caller, body.child_id)
        if body.conversation_id is not None:
            if caller is None:
                raise ApiError(401, "unauthorized", "Sign in to continue a saved conversation.")
            if repository.conversation_owner(body.conversation_id) != caller.user_id:
                raise ApiError(404, "not_found", "Conversation not found.")
        products = repository.catalog()
        result = engine.recommend(body.message, products, child)
        items = with_products(result["items"], products)
        conversation_id = None
        if caller is not None:
            answer = result["reply"] + "".join(f"\n- {i['name']} ({i['priceText']})" for i in items)
            conversation_id = repository.save_chat(caller.user_id, child["id"] if child else None,
                                                   body.conversation_id, body.message, answer)
        return {"conversationId": conversation_id, "reply": result["reply"], "items": items,
                "understood": result["understood"], "suggestions": result["suggestions"], "currency": "EGP"}

    @app.get("/api/v1/ai/conversations")
    def my_conversations(caller: Caller = Depends(required_caller)):
        signed_in(caller)
        return repository.conversations(caller.user_id)

    @app.get("/api/v1/ai/conversations/{conversation_id}/messages")
    def conversation_messages(conversation_id: int, caller: Caller = Depends(required_caller)):
        signed_in(caller)
        if repository.conversation_owner(conversation_id) != caller.user_id:
            raise ApiError(404, "not_found", "Conversation not found.")
        return repository.messages(conversation_id)

    @app.post("/api/v1/ai/recommendations")
    def recommendations(body: RecommendationRequest, request: Request, caller: Caller = Depends(required_caller)):
        signed_in(caller)
        limit(request, caller)
        child = own_child(caller, body.child_id)
        products = repository.catalog()
        picks = engine.recommend_for_child(products, child, body.top_n)
        reason = f"Picks for {child['name']}" if child else "General picks"
        rec_id = repository.save_recommendation(caller.user_id, child["id"] if child else None, reason, picks)
        return {"recommendationId": rec_id, "child": child_view(child), "items": with_products(picks, products), "currency": "EGP"}

    @app.post("/api/v1/ai/compare")
    def compare(body: CompareRequest, request: Request, caller: Caller | None = Depends(optional_caller)):
        caller = signed_in(caller)
        limit(request, caller)
        child = own_child(caller, body.child_id)
        products = repository.catalog(body.product_ids)
        if len(products) != len(body.product_ids):
            raise ApiError(404, "not_found", "One or more products do not exist or are no longer sold.")
        ordered = sorted(products, key=lambda p: body.product_ids.index(p["id"]))
        comparison_id = repository.save_comparison(caller.user_id, body.product_ids) if caller else None
        return {"comparisonId": comparison_id, "insights": engine.compare(ordered, child),
                "products": [{**card(p), "materials": p["materials"]} for p in ordered], "currency": "EGP"}

    @app.post("/api/v1/ai/suitability")
    def suitability(body: SuitabilityRequest, caller: Caller = Depends(required_caller)):
        signed_in(caller)
        child = own_child(caller, body.child_id)
        product = repository.product(body.product_id)
        if product is None:
            raise ApiError(404, "not_found", "Product not found.")
        age = engine.age_in_months(child["dob"])
        status, reasons = engine.fit(product, age, child["name"])
        explanation = " ".join(reasons)
        saved = repository.save_suitability(product["id"], child["id"], status, explanation) if body.save else None
        return {"suitabilityId": saved, "productId": product["id"], "childId": child["id"], "childName": child["name"],
                "ageMonths": age, "status": status, "explanation": explanation, "reasons": reasons}

    @app.get("/api/v1/ai/products/{product_id}/safety")
    def safety(product_id: int):
        product = repository.product(product_id)
        if product is None:
            raise ApiError(404, "not_found", "Product not found.")
        return {"productId": product_id, "hasSmallParts": product["hasSmallParts"],
                "minAgeMonths": product["minAge"], "maxAgeMonths": product["maxAge"],
                "summary": ("Contains small parts: choking hazard for children under 3. Adult supervision recommended."
                            if product["hasSmallParts"] else "The seller declares no small parts."),
                "assessments": repository.safety_records(product_id),
                "notice": "Based on the seller's declaration and records in LittleNest, not an independent safety certificate."}

    @app.get("/api/v1/ai/products/{product_id}/fabric")
    def fabric(product_id: int):
        product = repository.product(product_id)
        if product is None:
            raise ApiError(404, "not_found", "Product not found.")
        return {"productId": product_id, "materials": product["materials"],
                "cottonPercent": engine.cotton_share(product), "naturalPercent": engine.natural_share(product),
                "summary": engine.fabric_summary(product), "analyses": repository.fabric_records(product_id)}

    return app


def run() -> None:
    import uvicorn

    settings = load_settings()
    # X-Forwarded-For is only honoured from the configured proxies (LITTLENEST_TRUSTED_PROXIES); by default
    # the TCP peer is the client, so a caller cannot choose its own rate-limit bucket.
    proxied = bool(settings.trusted_proxies)
    uvicorn.run(create_app(settings), host=settings.bind_host, port=settings.port, log_level="warning",
                proxy_headers=proxied, forwarded_allow_ips=",".join(settings.trusted_proxies) if proxied else None,
                server_header=False)
