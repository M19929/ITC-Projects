# LittleNest: kids' marketplace (React storefront + .NET services + AI service)

A full-stack marketplace for children's products: a React + TypeScript storefront with customer accounts,
child profiles, an AI shopping assistant, a seller centre and an admin dashboard, backed by two ASP.NET Core
(.NET 10) services and a Python AI service on one SQL Server database. All prices are in Egyptian pounds (EGP).

| Part | URL (dev) | What it owns |
|---|---|---|
| **Storefront** (`frontend/`) | http://localhost:5173 | React 18, TypeScript, Vite, Tailwind, GSAP, Lenis |
| **Identity** (`services/identity`) | http://localhost:5101 | accounts, JWT, profile, addresses, children, seller onboarding, wishlist, admin sellers |
| **Commerce** (`services/commerce`) | http://localhost:5102 | catalog, images, reviews, cart, checkout, orders, payments, shipments, inventory; owns the DB migrations |
| **AI** (`services/ai`) | http://localhost:5103 | assistant chat (English + Arabic), recommendations, compare insights, child suitability, safety and fabric analysis (FastAPI) |

Docs: [API reference + React client](docs/API.md) · [AI service](services/ai/README.md) · [Architecture](docs/ARCHITECTURE.md) ·
[Security model](docs/SECURITY.md) · [Frontend guide](frontend/README.md)

## Quick start (storefront only, VS Code)

No backend, database or `.env` needed: the storefront runs on an in-browser mock API with the full demo data.
Requires Node.js 18.18+ (20 LTS or 22 LTS recommended).

1. Open the `frontend` folder in VS Code (**File → Open Folder…** → `littlenest-fullstack/frontend`).
2. **Terminal → New Terminal**, then:

```bash
npm install
```

```bash
npm run dev
```

3. Open http://localhost:5173.

## Prerequisites

.NET SDK 10, Docker (SQL Server 2022 runs in a container), Node.js 20+, Python 3.11+ with the
[Microsoft ODBC Driver 18 for SQL Server](https://learn.microsoft.com/sql/connect/odbc/download-odbc-driver-for-sql-server)
(Linux: `sudo apt-get install -y msodbcsql18 unixodbc-dev`; Windows: install "ODBC Driver 18 for SQL Server").

## Start in 3 steps

**1. Configure and start the database + the three services** (from the repository root):

```bash
cp .env.example .env
```

Edit `.env` and replace every `CHANGE_ME…` value (the services refuse to start while a placeholder is left).
Generate secrets with `openssl rand -base64 48` (JWT secret) and `openssl rand -hex 32` (internal key).

```bash
scripts/dev-up.sh
```

This starts SQL Server, builds the solution, starts Commerce (applies the EF migrations and seeds age groups,
materials and categories), Identity (creates the admin from `.env`) and the AI service (creates
`services/ai/.venv` and installs its requirements on the first run). Each waits until `/health/ready` is green.
Logs: `.logs/commerce.log`, `.logs/identity.log`, `.logs/ai.log`. The AI service reads the same `.env`
(`LITTLENEST_DB_CONNECTION`, JWT settings, CORS origins) plus `LITTLENEST_AI_*`.

**2. Load the demo catalog** (58 products, 6 approved sellers, reviews, a demo parent with 2 children):

```bash
node scripts/seed-demo-catalog.mjs
```

It is idempotent: running it again skips what already exists. After running the test suites (they add test
sellers, products and orders), get back to a clean demo database with:

```bash
scripts/reset-demo.sh
```

**3. Start the storefront against the services:**

In `frontend/`, copy `.env.example` to `.env` and set `VITE_USE_MOCKS=false`, then:

```bash
cd frontend && npm install && npm run dev
```

(On macOS/Linux the one-liner `VITE_USE_MOCKS=false npm run dev` also works without a `.env`.)

Open http://localhost:5173 (keep this port: it is the origin the services allow through CORS). The storefront
calls the AI service at `VITE_AI_API` (default http://localhost:5103); if it is down, the assistant, compare
summary and product "AI check" fall back to built-in rules and say so ("Quick picks (AI service offline)").

Demo accounts (password = `LITTLENEST_DEMO_PASSWORD` from your `.env`):

| Email | Role |
|---|---|
| `parent@littlenest.local` | customer with children Lina (18 months) and Yassin (6 years) and a saved address |
| `smartplay-toys@sellers.littlenest.local` (and the other `<store>@sellers.littlenest.local`) | approved seller |
| `LITTLENEST_ADMIN_EMAIL` with `LITTLENEST_ADMIN_PASSWORD` | admin |

Stop everything with `scripts/dev-down.sh` (graceful, 20 s drain).

To work on the UI without any backend, run `npm run dev` in `frontend/` with the default
`VITE_USE_MOCKS=true`: an in-browser mock API serves the same demo data.

## Tests

| Command | What it runs |
|---|---|
| `scripts/verify.sh` (add `--reset-db` to start from an empty database) | zero-warning build, 48 xUnit unit tests, 4 schema tests on SQL Server, AI service pytest suite, Playwright API/browser tests for all three services (`tests/e2e`, run `npm ci` there once), then the schema tests again over every row the suites wrote |
| `services/ai/.venv/bin/python -m pytest services/ai/tests` | AI service: engine unit tests + HTTP contract against the real database (auth, privacy, validation, CORS, rate limit, DB-down, config) |
| `cd frontend && npm run typecheck && npm test` | TypeScript strict + Vitest unit tests (cart maths in EGP, AI parsing, formatting) |
| `cd frontend && npm run test:e2e` | Playwright UI suite against the mock backend (desktop, tablet, mobile) |
| `cd frontend && npm run test:live` | Playwright full-stack suite (desktop + mobile): real UI ↔ Identity, Commerce, AI ↔ SQL Server, for visitor, parent, seller and admin; every test fails on console errors, page errors, failed requests and unexpected HTTP errors (needs steps 1–2 above) |
| `cd frontend && VITE_USE_MOCKS=false npm run build` | type-check + production build (`VITE_USE_MOCKS` must be set to `false` or `true`, in the environment or `frontend/.env`) |

## Layout

```
frontend/                           React storefront (src/services/api/live = real API adapter, mock/ = offline)
  tests/e2e/                        Playwright UI suite (mock mode)
  tests/live/                       Playwright full-stack suite
services/ai/                        FastAPI AI service (app/ = config, auth, db, engine, repository, main; tests/ = pytest)
shared/LittleNest.Shared/           config, auth, login throttle, security headers, errors, service clients
services/identity/                  Identity.DAL / .BLL / .Web (Web/Api = JSON API, Controllers+Views = legacy MVC)
services/commerce/                  Commerce.DAL (+Migrations, seeders) / .BLL / .Web (Web/Api = JSON API)
tests/LittleNest.Shared.Tests/      xUnit unit tests
tests/LittleNest.Integration.Tests/ xUnit schema-compatibility tests (needs the database)
tests/e2e/                          Playwright API + browser tests for the three services
scripts/                            dev-up.sh, dev-down.sh, verify.sh, reset-demo.sh, seed-demo-catalog.mjs (+ seed/demo-catalog.json)
database/                           01-schema.sql, 02-reference-data.sql (plain idempotent SQL, same as the migrations)
docs/                               API.md, ARCHITECTURE.md, SECURITY.md, DATABASE.md
docker-compose.yml                  local SQL Server
.claude/skills/                     project skills for Claude Code
```

## Database migrations (Commerce owns the schema)

```bash
dotnet tool restore
```

```bash
dotnet ef migrations add <Name> --project services/commerce/LittleNest.Commerce.DAL --startup-project services/commerce/LittleNest.Commerce.DAL --context LittleNestDbContext --output-dir Migrations
```

Then regenerate `database/01-schema.sql` (see [docs/DATABASE.md](docs/DATABASE.md)). After a schema change, update Identity's model too: `tests/LittleNest.Integration.Tests` fails if they diverge.
