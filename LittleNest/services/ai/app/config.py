"""Configuration for the AI service.

Reads the same repository-root `.env` as the .NET services (or the file named by LITTLENEST_ENV_FILE).
Real environment variables always win. Invalid or missing values stop the service at start-up with
exit code 78 and a list of every problem, like Identity and Commerce do.
"""
from __future__ import annotations

import ipaddress
import os
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

EXIT_CONFIG = 78


def _find_env_file() -> Path | None:
    explicit = os.environ.get("LITTLENEST_ENV_FILE")
    if explicit:
        return Path(explicit)
    here = Path.cwd().resolve()
    for folder in (here, *here.parents):
        candidate = folder / ".env"
        if candidate.is_file():
            return candidate
    return None


def _read_env_file(path: Path | None) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path or not path.is_file():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        # Inline comments: "VALUE   # comment" (a '#' inside a value needs no surrounding space).
        value = re.sub(r"\s+#.*$", "", value).strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
            value = value[1:-1]
        values[key.strip()] = value
    return values


def _parse_ado_connection(conn: str) -> dict[str, str]:
    """'Server=localhost,1433;Database=X;User Id=sa;Password=...' -> lower-cased key/value pairs."""
    parts: dict[str, str] = {}
    for piece in conn.split(";"):
        if "=" in piece:
            k, v = piece.split("=", 1)
            parts[k.strip().lower()] = v.strip()
    return parts


def _odbc_escape(value: str) -> str:
    # ODBC values containing ; { } or spaces must be wrapped in braces, with } doubled.
    return "{" + value.replace("}", "}}") + "}" if re.search(r"[;{}\s=]", value) else value


@dataclass(frozen=True)
class Settings:
    port: int
    bind_host: str
    cors_origins: list[str]
    jwt_secret: str
    jwt_issuer: str
    jwt_audience: str
    odbc_connection: str = field(repr=False)
    db_timeout: int
    chat_per_minute: int
    log_format: str
    # Reverse proxies (exact IPs) whose X-Forwarded-For is trusted for the client IP (rate limits).
    # Empty (default): the header is ignored and the TCP peer address is used, so it cannot be spoofed.
    trusted_proxies: tuple[str, ...] = ()


def build_odbc_connection(env: dict[str, str]) -> tuple[str | None, list[str]]:
    """ODBC connection string from LITTLENEST_DB_CONNECTION (the .NET setting), or from the
    DB_SERVER / DB_NAME / DB_TRUSTED_CONNECTION / DB_USERNAME / DB_PASSWORD settings the original
    AI service used (handy for Windows + SQL Express with Windows authentication)."""
    errors: list[str] = []
    driver = env.get("LITTLENEST_AI_ODBC_DRIVER") or env.get("DB_DRIVER") or "ODBC Driver 18 for SQL Server"
    ado = env.get("LITTLENEST_DB_CONNECTION", "")
    if ado:
        p = _parse_ado_connection(ado)
        server = p.get("server") or p.get("data source") or p.get("addr") or ""
        database = p.get("database") or p.get("initial catalog") or ""
        user = p.get("user id") or p.get("uid") or p.get("user") or ""
        password = p.get("password") or p.get("pwd") or ""
        trusted = (p.get("integrated security") or p.get("trusted_connection") or "").lower() in ("true", "yes", "sspi")
        encrypt = "yes" if (p.get("encrypt") or "true").lower() in ("true", "yes", "mandatory", "strict") else "no"
        trust_cert = "yes" if (p.get("trustservercertificate") or "false").lower() in ("true", "yes") else "no"
    else:
        server = env.get("DB_SERVER", "")
        database = env.get("DB_NAME", "LittleNestDB")
        user = env.get("DB_USERNAME", "")
        password = env.get("DB_PASSWORD", "")
        trusted = env.get("DB_TRUSTED_CONNECTION", "no").lower() in ("yes", "true", "1")
        encrypt = env.get("DB_ENCRYPT", "yes")
        trust_cert = "yes"
    if not server:
        errors.append("LITTLENEST_DB_CONNECTION is required (or DB_SERVER for the legacy settings).")
        return None, errors
    if not database:
        errors.append("The database connection has no Database name.")
    if not trusted and not (user and password):
        errors.append("The database connection needs User Id and Password (or Windows/trusted authentication).")
    parts = [
        f"DRIVER={{{driver}}}",
        f"SERVER={_odbc_escape(server)}",
        f"DATABASE={_odbc_escape(database)}",
        f"Encrypt={encrypt}",
        f"TrustServerCertificate={trust_cert}",
        "APP=LittleNest.AI",
    ]
    parts += ["Trusted_Connection=yes"] if trusted else [f"UID={_odbc_escape(user)}", f"PWD={_odbc_escape(password)}"]
    return ";".join(parts), errors


def _int(env: dict[str, str], key: str, default: int, lo: int, hi: int, errors: list[str]) -> int:
    raw = env.get(key, "")
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        errors.append(f"{key} must be a whole number.")
        return default
    if not lo <= value <= hi:
        errors.append(f"{key} must be between {lo} and {hi}.")
    return value


def load_settings(overrides: dict[str, str] | None = None) -> Settings:
    env = _read_env_file(_find_env_file())
    env.update({k: v for k, v in os.environ.items() if k.startswith(("LITTLENEST_", "DB_"))})
    if overrides:
        env.update(overrides)
    errors: list[str] = []

    secret = env.get("LITTLENEST_JWT_SECRET", "")
    if len(secret) < 32 or secret.startswith("CHANGE_ME"):
        errors.append("LITTLENEST_JWT_SECRET must be set (>= 32 characters, same value as Identity and Commerce).")
    issuer = env.get("LITTLENEST_JWT_ISSUER", "")
    audience = env.get("LITTLENEST_JWT_AUDIENCE", "")
    if not issuer:
        errors.append("LITTLENEST_JWT_ISSUER is required.")
    if not audience:
        errors.append("LITTLENEST_JWT_AUDIENCE is required.")

    origins = [o.strip().rstrip("/") for o in env.get("LITTLENEST_CORS_ALLOWED_ORIGINS", "").split(",") if o.strip()]
    if any(o == "*" or not re.match(r"^https?://[^/\s]+$", o) for o in origins):
        errors.append("LITTLENEST_CORS_ALLOWED_ORIGINS must list exact origins like http://localhost:5173 (no '*').")

    odbc, db_errors = build_odbc_connection(env)
    errors += db_errors

    proxies = tuple(p.strip() for p in env.get("LITTLENEST_TRUSTED_PROXIES", "").split(",") if p.strip())
    for p in proxies:
        try:
            ipaddress.ip_address(p)
        except ValueError:
            errors.append(f"LITTLENEST_TRUSTED_PROXIES must list IP addresses (comma separated); '{p}' is not one.")

    settings = Settings(
        port=_int(env, "LITTLENEST_AI_PORT", 5103, 1, 65535, errors),
        bind_host=env.get("LITTLENEST_BIND_HOST", "localhost") or "localhost",
        cors_origins=origins,
        jwt_secret=secret,
        jwt_issuer=issuer,
        jwt_audience=audience,
        odbc_connection=odbc or "",
        db_timeout=_int(env, "LITTLENEST_DB_COMMAND_TIMEOUT_SECONDS", 30, 1, 600, errors),
        chat_per_minute=_int(env, "LITTLENEST_AI_CHAT_PER_MINUTE", 30, 1, 1000, errors),
        log_format=(env.get("LITTLENEST_LOG_FORMAT") or "json").lower(),
        trusted_proxies=proxies,
    )
    if errors:
        print("LittleNest AI service: invalid configuration:", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        raise SystemExit(EXIT_CONFIG)
    return settings
