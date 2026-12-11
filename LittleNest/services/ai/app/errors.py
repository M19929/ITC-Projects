"""problem+json errors in the same shape as Identity and Commerce:
{ type, title, status, detail, instance, code, traceId, correlationId, errors? }.

Exception messages and stack traces only go to the server log, never to the client.
"""
from __future__ import annotations

import logging
import re
import uuid
from contextvars import ContextVar

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger("littlenest.ai")

CORRELATION_HEADER = "X-Correlation-ID"
correlation_id: ContextVar[str] = ContextVar("correlation_id", default="")

TITLES = {400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed",
          409: "Conflict", 413: "Payload Too Large", 415: "Unsupported Media Type", 429: "Too Many Requests",
          500: "Internal Server Error", 503: "Service Unavailable"}
CODES = {400: "bad_request", 401: "unauthorized", 403: "forbidden", 404: "not_found", 405: "method_not_allowed",
         409: "conflict", 413: "payload_too_large", 415: "unsupported_media_type", 429: "too_many_requests",
         500: "internal_error", 503: "upstream_unavailable"}


class ApiError(Exception):
    def __init__(self, status: int, code: str, detail: str, errors: dict[str, list[str]] | None = None,
                 headers: dict[str, str] | None = None):
        super().__init__(detail)
        self.status, self.code, self.detail, self.errors, self.headers = status, code, detail, errors, headers


def problem(request: Request, status: int, code: str | None = None, detail: str | None = None,
            errors: dict[str, list[str]] | None = None, headers: dict[str, str] | None = None) -> JSONResponse:
    body = {
        "type": f"https://httpstatuses.io/{status}",
        "title": TITLES.get(status, "Error"),
        "status": status,
        "detail": detail,
        "instance": request.url.path,
        "code": code or CODES.get(status, "internal_error"),
        "traceId": getattr(request.state, "trace_id", ""),
        "correlationId": correlation_id.get(),
    }
    if errors:
        body["errors"] = errors
    return JSONResponse(body, status_code=status, media_type="application/problem+json", headers=headers)


def _camel(name: str) -> str:
    head, *rest = name.split("_")
    return head + "".join(w.title() for w in rest)


def install(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(request: Request, exc: ApiError):
        return problem(request, exc.status, exc.code, exc.detail, exc.errors, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def _validation(request: Request, exc: RequestValidationError):
        errors: dict[str, list[str]] = {}
        for err in exc.errors():
            loc = [str(p) for p in err.get("loc", ()) if p not in ("body", "query", "path")]
            field = ".".join(_camel(p) for p in loc) or "body"
            msg = re.sub(r"^Value error, ", "", str(err.get("msg", "Invalid value.")))
            errors.setdefault(field, []).append(msg)
        return problem(request, 400, "validation_failed", "One or more fields are invalid.", errors)

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, exc: StarletteHTTPException):
        detail = {404: "The requested resource was not found.",
                  405: "This HTTP method is not allowed for this endpoint.",
                  413: "The request body is too large."}.get(exc.status_code)
        return problem(request, exc.status_code, None, detail)

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception):
        # pyodbc connection failures surface as OperationalError / InterfaceError.
        name = type(exc).__name__
        if name in ("OperationalError", "InterfaceError"):
            log.error("Database unavailable: %s", exc)
            return problem(request, 503, "upstream_unavailable", "The database is not reachable right now. Try again shortly.")
        log.exception("Unhandled error on %s %s", request.method, request.url.path)
        return problem(request, 500, "internal_error", "Something went wrong on our side. Try again.")


def new_trace_id() -> str:
    return uuid.uuid4().hex
