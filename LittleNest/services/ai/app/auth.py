"""JWT validation identical to the .NET services: HS256 only, issuer, audience, lifetime, 30 s clock skew.

Identity issues the tokens; this service only reads them. The user id always comes from the token's
`sub` claim, never from the request body.
"""
from __future__ import annotations

from dataclasses import dataclass

import jwt
from fastapi import Request

from .errors import ApiError

_secret = ""
_issuer = ""
_audience = ""


def configure(secret: str, issuer: str, audience: str) -> None:
    global _secret, _issuer, _audience
    _secret, _issuer, _audience = secret, issuer, audience


@dataclass(frozen=True)
class Caller:
    user_id: int
    role: str


def _bearer(request: Request) -> str | None:
    header = request.headers.get("authorization", "")
    if not header:
        return None
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise ApiError(401, "unauthorized", "Send 'Authorization: Bearer <accessToken>'.")
    return token.strip()


def optional_caller(request: Request) -> Caller | None:
    """The signed-in caller, or None for guests. A token that is present but invalid is still a 401."""
    token = _bearer(request)
    if token is None:
        return None
    try:
        claims = jwt.decode(
            token, _secret, algorithms=["HS256"], issuer=_issuer, audience=_audience, leeway=30,
            options={"require": ["exp", "iss", "aud", "sub"]},
        )
        return Caller(user_id=int(claims["sub"]), role=str(claims.get("role", "")))
    except (jwt.PyJWTError, ValueError, TypeError):
        raise ApiError(401, "unauthorized", "The access token is invalid or has expired. Sign in again.")


def required_caller(request: Request) -> Caller:
    caller = optional_caller(request)
    if caller is None:
        raise ApiError(401, "unauthorized", "Authentication is required. Send 'Authorization: Bearer <accessToken>'.")
    return caller
