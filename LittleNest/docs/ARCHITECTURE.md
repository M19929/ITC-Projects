# LittleNest architecture (React storefront + Identity + Commerce + AI)

```
      React + TypeScript storefront (frontend/, Vite, http://localhost:5173)
      pages → services/api/endpoints.ts → live adapter → http.ts (fetch, timeout, problem+json → ApiError)
                 Authorization: Bearer <JWT>  ·  X-Correlation-ID
                    │                                     │
                    ▼                                     ▼
 ┌─────────────────────────────────┐   ┌─────────────────────────────────────┐
 │ Identity service  :5101         │   │ Commerce service  :5102             │
 │ (uploaded backend 1)            │   │ (uploaded backend 2)                │
 │ /api/v1  auth, profile,         │   │ /api/v1  products, categories,      │
 │   addresses, children, seller   │   │   images, cart, orders, payments,   │
 │   onboarding, admin, wishlist   │   │   shipments, inventory, seller      │
 │ issues JWT (HS256)              │   │ validates JWT (same secret)         │
 │ legacy Razor MVC (cookie auth)  │   │ legacy MVC disabled (no auth)       │
 │                                 │   │                                     │
 │ CommerceClient ─────────────────┼──►│ GET  /api/v1/products/{id}          │
 │   (wishlist checks, move-to-cart)│  │ POST /internal/v1/cart/items  🔑+JWT │
 │ /internal/v1/users/{id}/seller ◄┼───┼─ IdentityClient (live seller check) │
 │ /internal/v1/users/{id}/        ◄┼───┼─ IdentityClient (checkout address)  │
 │        addresses/{aid}  🔑+JWT  │   │                                     │
 └───────────────┬─────────────────┘   └──────────────────┬──────────────────┘
                 │  EF Core (hand-written model)          │  EF Core (DB-first scaffold, owns migrations)
                 └──────────────► SQL Server: LittleNestDB ◄┘
                                  (one shared database, 31 tables)
                                          ▲
                                          │ pyodbc (ODBC Driver 18): reads the catalog + the caller's
                                          │ children, writes only the AI tables
 ┌────────────────────────────────────────┴──────────────────────────────────────┐
 │ AI service  :5103  (services/ai, FastAPI)                                    │
 │ /api/v1/ai  chat (EN + Egyptian Arabic), recommendations, compare,           │
 │   suitability, products/{id}/safety, products/{id}/fabric · prices in EGP    │
 │ validates the same Identity JWT (user = token sub), same CORS/headers/errors │
 └──────────────────────────────────────────────────────────────────────────────┘
       ▲ React calls it directly (VITE_AI_API); when it is down the app falls back to built-in rules
```

🔑 = `X-Internal-Api-Key` (shared secret, compared in constant time). JWT = the end user's token, forwarded so
the callee can enforce ownership.

## Projects (`LittleNest.sln`)

| Project | Role |
|---|---|
| `shared/LittleNest.Shared` | Everything both services must agree on: `.env` loading and validation (`LittleNestSettings`), JWT issuing and validation, roles and claims, internal-key filter, RFC 7807 error handling, correlation IDs, JSON options, CORS, health checks, logging, graceful shutdown, `ServiceClientBase` |
| `services/identity/LittleNest.Identity.{DAL,BLL,Web}` | Identity service. `Web/Api` = JSON API (new), `Web/Controllers` + `Views` = original Razor MVC (kept) |
| `services/commerce/LittleNest.Commerce.{DAL,BLL,Web}` | Commerce service. `DAL/Migrations` = schema owner. `Web/Api` = JSON API (new), original MVC kept but off by default |
| `services/ai` (Python, not in the .sln) | AI service: `config.py` (same `.env`, exit 78 on bad config), `auth.py` (JWT), `db.py`, `repository.py` (SQL), `engine.py` (pure rules: understanding EN/AR, fit, safety-first recommendations, compare, fabric), `main.py` (routes, middleware, rate limit). Tests in `services/ai/tests` (pytest) |
| `frontend/` | React 18 + TypeScript + Vite + Tailwind storefront, customer account, seller centre and admin (see below) |
| `tests/LittleNest.Shared.Tests` | xUnit: configuration, security, login throttle and service-client policy (48 tests) |
| `tests/LittleNest.Integration.Tests` | xUnit against the real database: migrations applied, Identity model ↔ schema compatibility, FKs, full-row materialization (4 tests) |
| `tests/e2e` | Playwright: API, browser, CORS, legacy-MVC, storefront, AI and resilience tests against the three running services |
| `frontend/tests/e2e` | Playwright: the whole UI against the in-browser mock backend (desktop, tablet, mobile) |
| `frontend/tests/live` | Playwright: the real UI against the three real services and the database, per role (visitor, parent, seller, admin) and AI flows (desktop + mobile) |
| `scripts/seed-demo-catalog.mjs` | Loads the 58-product demo catalog, 6 approved sellers, reviews and a demo parent through the public API |

## Key decisions

1. **One database, one schema owner.** Both uploads target the same `LittleNestDB`. Commerce's scaffold is
   the canonical schema, so Commerce owns the EF migrations (`InitialCreate`: 31 tables, 42 FKs; `AddDomainCheckConstraints`: the team's 13 CHECK constraints) and applies
   them at startup when `LITTLENEST_DB_AUTO_MIGRATE=true`. Identity's hand-written model was aligned to it
   (table names, Shipment → SellerOrder FK, nullability, lengths, `decimal(10,2)`, enum values).
   `SharedSchemaTests` fails the build if the two drift apart again. Commerce must start first on an empty database.
   `database/01-schema.sql` + `02-reference-data.sql` are the same schema as plain, idempotent SQL; see [DATABASE.md](DATABASE.md).
2. **Identity issues tokens, both validate.** HS256 only, issuer, audience, lifetime and 30 s clock skew.
   Seller approval is **not** trusted from the token: Commerce asks Identity live before every seller write,
   so an approval change applies immediately. Admins skip the lookup.
3. **Service-to-service calls** go through `ServiceClientBase`. Each attempt gets a timeout
   (`LITTLENEST_HTTP_TIMEOUT_SECONDS`). Retries use exponential backoff with jitter and apply only to idempotent
   methods, on connection errors, timeouts and 502/503/504. Correlation IDs are propagated. Every attempt is
   logged as structured JSON. Failures map to 503 `upstream_unavailable`, 504 `upstream_timeout` or 502
   `upstream_error`, never to a 500. A rejected internal key is reported as a configuration mismatch.
4. **Errors are always problem+json** with stable `code`, `traceId` and `correlationId`, from controllers,
   model validation, auth challenges, 404/405 routing, body-size limits and unhandled exceptions alike.
   Internal exception details never reach the client.
5. **Ownership rules live in the API layer.** Customers only see their own cart, orders, payments, addresses and
   children (other users' items read as 404). Sellers only touch their own products, images, stock and seller
   orders (403). Admins see everything.
6. **Uploaded images** are validated (extension ↔ content type ↔ magic bytes, size), stored as
   `wwwroot/images/products/<guid>.<ext>`, served by `UseStaticFiles`, and returned as absolute URLs built from
   `LITTLENEST_COMMERCE_PUBLIC_URL`.
7. **Legacy MVC.** Identity's Razor pages (cookie auth, antiforgery) keep working next to the JWT API through
   a policy scheme: JWT for `/api`, `/internal` and `/health`; the cookie for pages. Commerce's original MVC
   screens trust `?userId=` and have no authentication, so they are disabled (`LITTLENEST_COMMERCE_LEGACY_MVC=false`).

8. **Storefront read model.** `GET /api/v1/storefront/products` returns one EF projection per product
   (store, images, materials, age groups, safety flag, rating), so a catalog page is one request instead of
   N+1. The React app caches it for 30 s and filters, sorts and pages it on the client (`productQuery.ts`, shared
   with the mock backend so both modes behave the same).
9. **Reference data is seeded and idempotent.** `ReferenceDataSeeder` keeps exactly four age groups
   (Newborns 0–12 m, Toddlers 1–3 y, Preschool 3–5 y, Kids 6–9 y), 24 materials and 8 starter categories;
   `AdminSeedService` creates the admin from `.env`. Both run at every start and only add what is missing.
10. **AI service = rules over real data, not a black box.** It answers only from active catalog products and the
    caller's own child profiles, never suggests small parts under 3 years, writes only the shared enum values
    (`User`/`AI`, `Suitable`/`PartiallySuitable`/`NotSuitable`) and stores conversations only for signed-in users.
    The frontend's offline rules (`src/utils/ai.ts`) mirror it, so the assistant keeps working if the service is down.
11. **Currency is EGP end to end**: the database values, every API, AI answers (`EGP 1,299` / `1,299 جنيه`) and the
    UI (`money()` in `src/utils/format.ts`).

## Frontend (`frontend/`)

| Layer | Files | Notes |
|---|---|---|
| Routing | `src/app/router.tsx` | lazy routes with chunk-reload recovery; `ProtectedRoute` per area (account, seller, admin) with safe `?next=` |
| State | `src/context/*` | `AuthContext` (session in `sessionStorage`, expiry timer → `auth:expired`), cart, wishlist/compare (server-synced when signed in), UI/toasts |
| API | `src/services/api/` | `endpoints.ts` (typed calls + input cleaning), `live/` (real services), `mock/` (offline), `http.ts`, `config.ts` (`USE_MOCKS`, base URLs, `FEATURES`) |
| Validation | `src/services/api/validate.ts`, `src/utils/sanitize.ts` | trims, length limits that mirror the API, strips markup and control characters before sending |
| UI | `src/components`, `src/pages` | Tailwind theme, `motion`, GSAP and Lenis; accessible dialogs, focus management, reduced-motion support |

Mode switch: `VITE_USE_MOCKS=true` runs the whole app in the browser (design work, the Playwright UI suite);
`false` uses the services. In live mode the CSP built by `vite.config.ts` adds the three API origins to
`connect-src` and `img-src`.

## Hardening checklist

| Concern | Where |
|---|---|
| Missing or invalid config fails fast and lists every problem (exit 78) | `LittleNestSettings.Load`, `LoadSettingsOrExit` |
| Secrets only in `.env` (gitignored); `.env.example` documents every variable | repo root |
| Ports from env, conflict-checked (Identity ≠ Commerce) | `LITTLENEST_*_PORT` |
| CORS: explicit origins only, credentials, preflight cache, exposed headers | `AddLittleNestDefaults` |
| Input validation: DataAnnotations + `IValidatableObject` + business checks (stock, SKU, category, payment method, address ownership, material totals) | `Web/Api/Contracts.cs`, controllers |
| Upload limits: Kestrel body limit, form limit, per-file 5 MB, magic-byte check | `ProductImageStorage`, `InvalidModelStateResponses` |
| Graceful shutdown: SIGTERM → stop accepting → drain up to 20 s → log `stopped cleanly` | `HostOptions`, lifetime events |
| Health: `/health/live` (process) and `/health/ready` (database) | all three services |
| Structured JSON logs with UTC ISO 8601 timestamps and a `CorrelationId` scope | `AddLittleNestDefaults`, `CorrelationIdMiddleware` |
| `Server` header removed; HSTS and HTTPS redirect when `LITTLENEST_ENFORCE_HTTPS=true` | `AddLittleNestDefaults`, `UseLittleNestDefaults` |
| Timestamps stored as UTC (`getutcdate()` defaults, `DateTime.UtcNow`) | Commerce DbContext, services |
| Login lockout (per email + IP) and registration rate limit, both `429` + `Retry-After` | `LoginThrottle`, `AddRateLimiter` |
| Security headers on every response (nosniff, DENY framing, referrer policy, permissions policy, API CSP, `no-store` for authenticated calls) | `SecurityHeadersMiddleware` |

See [SECURITY.md](SECURITY.md) for the full security model.

## Production notes

- Generate new `LITTLENEST_JWT_SECRET` and `LITTLENEST_INTERNAL_API_KEY` values per environment.
- Set `LITTLENEST_ENFORCE_HTTPS=true` behind TLS, `LITTLENEST_BIND_HOST=0.0.0.0` in containers, and
  `LITTLENEST_COMMERCE_PUBLIC_URL` to the public (CDN or proxy) origin.
- ASP.NET Data Protection keys (used only by Identity's cookie and antiforgery for the MVC pages) are kept unencrypted on the
  local file system by default, which the startup warning `No XML encryptor configured` reports. For
  multi-instance or production hosting, persist them to shared storage and protect them with a certificate.
- Uploaded images are on the local disk of the Commerce instance. With more than one instance, switch
  `ProductImageStorage` to object storage (S3/Azure Blob) and keep returning absolute URLs.
- Run migrations as a deployment step (`dotnet ef database update`) and set `LITTLENEST_DB_AUTO_MIGRATE=false`.
