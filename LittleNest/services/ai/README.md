# LittleNest AI service (`services/ai`)

FastAPI service on **http://localhost:5103** that powers the storefront's AI features from the real
`LittleNestDB` data. All prices are in Egyptian pounds (EGP).

- **Assistant chat** in English and Egyptian Arabic: understands age (`2 year old`, `سنتين`, `6 شهور`), budget
  (`under EGP 1,500`, `أقل من ٨٠٠ جنيه`), product type and safety/fabric questions, and answers with in-stock catalog
  products. Small parts are never suggested under 3 years.
- **Recommendations** for a child profile (age + interests + ratings).
- **Compare** 2–4 products in plain language (price in EGP, age fit, small parts, cotton/natural share, ratings).
- **Suitability** of a product for one of your children: `Suitable` / `PartiallySuitable` / `NotSuitable` with reasons.
- **Safety** (seller's small-parts declaration + recorded assessments) and **fabric** (materials, cotton and natural
  share) for any product.

The endpoint reference is in [docs/API.md § 5b](../../docs/API.md). Security notes, including what was fixed in the
original service, are in [docs/SECURITY.md § 6b](../../docs/SECURITY.md).

## Run

Normally `scripts/dev-up.sh` (repository root) starts it with Identity and Commerce: on the first run it creates
`services/ai/.venv` and installs `requirements.txt`. Logs go to `.logs/ai.log`.

By hand:

```bash
cd services/ai
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m app
```

On Windows use `.venv\Scripts\python -m app`.

Prerequisite: **Microsoft ODBC Driver 18 for SQL Server** (Linux: `sudo apt-get install -y msodbcsql18 unixodbc-dev`).

## Configuration

The service reads the repository-root `.env` (the same file as the .NET services; set `LITTLENEST_ENV_FILE` to use
another file). Real environment variables win. It refuses to start (exit code 78) and lists every problem when a
value is missing or invalid.

| Variable | Used for |
|---|---|
| `LITTLENEST_DB_CONNECTION` | the shared database (ADO.NET format, converted to ODBC) |
| `LITTLENEST_JWT_SECRET`, `LITTLENEST_JWT_ISSUER`, `LITTLENEST_JWT_AUDIENCE` | validating Identity's tokens |
| `LITTLENEST_CORS_ALLOWED_ORIGINS` | the storefront origins (exact, no `*`) |
| `LITTLENEST_AI_PORT` (5103), `LITTLENEST_BIND_HOST` | where to listen |
| `LITTLENEST_AI_ODBC_DRIVER` | ODBC driver name (default `ODBC Driver 18 for SQL Server`) |
| `LITTLENEST_AI_CHAT_PER_MINUTE` | rate limit per user or IP (default 30) |
| `LITTLENEST_DB_COMMAND_TIMEOUT_SECONDS`, `LITTLENEST_LOG_FORMAT` | shared with the other services |

The original service's settings (`DB_SERVER`, `DB_NAME`, `DB_TRUSTED_CONNECTION`, `DB_USERNAME`, `DB_PASSWORD`)
still work when `LITTLENEST_DB_CONNECTION` is not set, for example SQL Express with Windows authentication.

## Tests

```bash
services/ai/.venv/bin/python -m pytest services/ai/tests
```

- `test_engine.py`: the pure rules (EGP formatting, English/Arabic understanding, fit vocabulary, safety-first
  filtering, interests, compare, fabric). No database needed.
- `test_api.py`: the HTTP contract against the real database with locally signed JWTs: guest vs signed-in chat,
  saved conversations, privacy (another family's child or conversation → 404), validation problem+json, 413/415,
  enum values stored, CORS, security headers, rate limit 429, database down → 503, bad config → exit 78.
  These skip when SQL Server is not running.

`scripts/verify.sh` runs them, and `tests/e2e/specs/08-ai.spec.ts` checks the service together with real Identity
tokens and the Commerce catalog.

## Layout

```
app/config.py      .env loading and validation (exit 78), ADO.NET → ODBC connection string
app/auth.py        JWT validation (HS256, issuer, audience, lifetime, 30 s skew); user = token sub
app/db.py          pyodbc connection, commit/rollback, row helpers
app/repository.py  SQL: catalog reads, the caller's children, writes to the AI tables only
app/engine.py      pure rules: understanding, fit, recommendations, compare, fabric, EGP formatting
app/schemas.py     request bodies (camelCase, unknown fields rejected)
app/errors.py      problem+json errors, correlation id
app/main.py        routes, middleware (security headers, limits, logging), rate limiter
```
