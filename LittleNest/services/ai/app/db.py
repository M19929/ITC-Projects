"""Thin, parameterised data access over pyodbc (connection pooling is on by default in pyodbc).

Every query uses '?' placeholders; no SQL is ever built from user input.
"""
from __future__ import annotations

import datetime as dt
from contextlib import contextmanager
from decimal import Decimal
from typing import Any, Iterator

import pyodbc

_conn_str = ""
_timeout = 30


def configure(connection_string: str, command_timeout: int) -> None:
    global _conn_str, _timeout
    _conn_str = connection_string
    _timeout = command_timeout


def _plain(value: Any) -> Any:
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, dt.datetime):
        return value.replace(tzinfo=dt.timezone.utc).isoformat().replace("+00:00", "Z")
    if isinstance(value, dt.date):
        return value
    return value


@contextmanager
def connection() -> Iterator[pyodbc.Connection]:
    conn = pyodbc.connect(_conn_str, timeout=5, autocommit=False)
    conn.timeout = _timeout
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def rows(cur: pyodbc.Cursor) -> list[dict[str, Any]]:
    cols = [c[0] for c in cur.description] if cur.description else []
    return [{k: _plain(v) for k, v in zip(cols, r)} for r in cur.fetchall()]


def fetch_all(sql: str, params: tuple = ()) -> list[dict[str, Any]]:
    with connection() as conn:
        cur = conn.cursor()
        cur.execute(sql, params)
        return rows(cur)


def fetch_one(sql: str, params: tuple = ()) -> dict[str, Any] | None:
    found = fetch_all(sql, params)
    return found[0] if found else None


def ping() -> str:
    row = fetch_one("SELECT DB_NAME() AS name")
    return row["name"] if row else ""
