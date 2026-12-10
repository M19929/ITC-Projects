# LittleNest security model

This covers the React storefront (`frontend/`), the Identity service (:5101), the Commerce service (:5102) and the AI service (:5103).
Every control listed here is exercised by an automated test: `tests/LittleNest.Shared.Tests` (xUnit),
`tests/e2e` (API Playwright), `frontend/tests/e2e/security.spec.ts` (UI, mock mode) and
`frontend/tests/live/*.spec.ts` (UI + API against the real services) and `services/ai/tests` (pytest).

## 1. Authentication

| Topic | How it works |
|---|---|
| Passwords | 8–128 characters (server and client). Hashed by ASP.NET Core `PasswordHasher` (PBKDF2, salted, versioned). Never logged or returned. |
| Login errors | One message for an unknown email and a wrong password ("Invalid email or password."), so accounts cannot be enumerated. |
| Brute force | `LoginThrottle`: after `LITTLENEST_LOGIN_MAX_FAILURES` (default 5) failures for one email from one IP, login returns `429 too_many_requests` with `Retry-After` for 15 minutes. The key is a SHA-256 of email + IP, so no raw emails sit in memory. A successful login clears it. The legacy MVC login uses the same throttle. |
| Registration abuse | ASP.NET rate limiter: `LITTLENEST_REGISTER_PER_MINUTE` (default 60) per IP → `429` + `Retry-After: 60`. |
| Tokens | JWT HS256, signed with `LITTLENEST_JWT_SECRET` (≥ 32 characters, required at startup). Issuer, audience, signature and lifetime are validated, with 30 s clock skew. Lifetime is `LITTLENEST_JWT_LIFETIME_MINUTES` (default 60, 5–1440). Other algorithms, including `none`, are rejected. |
| Session in the browser | The live token is kept in **`sessionStorage`** (gone when the tab closes, never in `localStorage` or a cookie). The app schedules a timer for the `exp` claim and signs the user out with a notice when it passes. Any `401` from the API does the same. A test checks that no JWT appears in `localStorage` or `document.cookie`. |
| Role changes | `POST /auth/refresh` issues a token with the user's *current* role (after a seller is approved). Seller approval is also checked live by Commerce before every seller write, so a revoked seller loses access at once, even with an older token. |
| Cookies / CSRF | The JSON APIs set **no cookies** and read the token only from the `Authorization` header, so cross-site requests carry no credentials and CSRF does not apply. Identity's legacy Razor pages use a cookie (`HttpOnly`, `SameSite=Lax`, `Secure` when HTTPS is enforced) plus `AutoValidateAntiforgeryToken`. |

## 2. Authorization (RBAC and ownership)

Roles: **Customer**, **Seller**, **Admin** (claims in the JWT; policies `SellerOrAdmin`, `AdminOnly`).

| Resource | Rule | Wrong user gets |
|---|---|---|
| Profile, addresses, children, wishlist, cart, orders, payments | owner only (the user id always comes from the token, never from the URL or body) | `404` (the item "does not exist" for them) |
| Products, images, materials, age groups, safety declaration, stock | owning seller or admin | `403` |
| Seller orders and shipment status | owning seller or admin | `403` / `404` |
| Seller approval, categories, admin order feed, payment status | admin only | `403` |
| `/internal/v1/*` | other service only: `X-Internal-Api-Key` (constant-time compare) **and** the forwarded user JWT | `401` |
| AI conversations, recommendations, suitability, child profiles used by the AI service | owner only; the user id is the JWT `sub`, a `userId` in the body is rejected (`400`) | `404` |

The React app mirrors these rules in `ProtectedRoute` (account / seller / admin areas, safe `?next=` redirect
that only accepts same-site paths), but the server is the authority: the IDOR tests call the APIs directly
with another user's token.

## 3. Input validation and output encoding

- **Server:** DataAnnotations plus `IValidatableObject` and business rules on every request DTO (lengths, ranges,
  enums, stock, SKU uniqueness, material totals ≤ 100 %, age range order, address ownership). Invalid input
  returns `400 validation_failed` with per-field `errors`.
- **Reviews:** rating 1–5, title ≤ 80, comment 10–1000 characters; text containing `<` or `>` is rejected,
  and control characters are stripped. One review per customer and product (`409`). Authors are shown by
  public name only ("Sara A."), never by email.
- **Client:** `validate.ts` trims and limits every field to the same lengths as the API, and `sanitize.ts`
  removes markup and control characters before anything is sent or stored. React escapes all output; the app
  never uses `dangerouslySetInnerHTML` for user content.
- **SQL:** all data access goes through EF Core LINQ (parameterised). There is no string-built SQL in the services.
- **Database rules:** 13 CHECK constraints (price, stock, quantities, amounts, ratings, percentages, age ranges),
  FKs and unique indexes back up the API validation. A violation becomes `409 conflict`, never a 500 with details.
- **No hand-written accounts:** the SQL scripts in `database/` insert no users or password hashes. Every account is
  created through the Identity API so passwords are PBKDF2-hashed; placeholder hashes such as `hash123` (as in the
  team's original `SQLQuery1.sql`) are not allowed (see [DATABASE.md](DATABASE.md)).
- **Uploads:** product images only (`jpg`, `jpeg`, `png`, `webp`, ≤ 5 MB). The extension, the declared content type
  and the file's magic bytes must agree. Files get a random GUID name in `wwwroot/images/products/`, so a
  client never chooses a path. Kestrel and form limits reject larger bodies with `413 payload_too_large`.

## 4. Transport, browser and headers

| Control | Setting |
|---|---|
| CORS | Exact origins from `LITTLENEST_CORS_ALLOWED_ORIGINS` (default `http://localhost:5173`, `http://127.0.0.1:5173`). `*` is refused at startup. Other origins get no `Access-Control-Allow-Origin`. |
| Response headers (both services) | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone, geolocation, payment off). API responses: `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`. Authenticated responses: `Cache-Control: no-store`. Images: `Cross-Origin-Resource-Policy: cross-origin` so the storefront can show them. The `Server` header is removed. |
| HTTPS | `LITTLENEST_ENFORCE_HTTPS=true` turns on HSTS and HTTPS redirection (use it behind TLS in production). |
| Storefront CSP | `vite.config.ts` writes a CSP meta tag: `default-src 'self'; script-src 'self'`, no inline scripts, `connect-src`/`img-src` limited to the app and the two API origins, `object-src 'none'`, `base-uri 'self'`. In production also send it, plus `frame-ancestors 'none'`, as real HTTP headers from the web server. |

## 5. Errors and logging

- Every error is `application/problem+json` with `type`, `title`, `status`, `detail`, `code`, `traceId` and
  `correlationId`. `GlobalExceptionHandler` turns unexpected exceptions into a generic `500 internal_error`; stack
  traces and exception messages are only written to the server log. A test asserts that no response contains a stack trace.
- The React client shows `detail` for 4xx errors (or the first field error) and a generic message for 5xx.
- Logs are structured JSON with a correlation id. Passwords, tokens and internal keys are never logged.

## 6. Secrets and configuration

- All secrets live in the repository-root **`.env`** (git-ignored, excluded from the release zip):
  `LITTLENEST_JWT_SECRET`, `LITTLENEST_INTERNAL_API_KEY`, `SA_PASSWORD` / `LITTLENEST_DB_CONNECTION`,
  `LITTLENEST_ADMIN_PASSWORD`, `LITTLENEST_DEMO_PASSWORD`.
- **`.env.example`** documents every variable with `CHANGE_ME_…` placeholders. The services refuse to start
  (exit code 78, every problem listed) when a required value is missing, too short or still a placeholder.
- The frontend has no secrets. `frontend/.env.example` holds only public settings (`VITE_USE_MOCKS`,
  `VITE_IDENTITY_API`, `VITE_COMMERCE_API`, `VITE_AI_API`), because everything prefixed `VITE_` ends up in the browser bundle.
- Generate fresh values per environment, for example `openssl rand -base64 48`.

## 6b. AI service (`services/ai`)

Fixes made while integrating the team's original AI service:

| Original behaviour | Risk | Now |
|---|---|---|
| `user_id` taken from the request body, no authentication | Anyone could read or write any family's conversations and recommendations (IDOR) | Same Identity JWT as the other services; the user is the token's `sub`; unknown body fields → `400` |
| `/suitability` loaded any `child_id` | Leaked another family's child name and age | The child must belong to the caller, otherwise `404` |
| Status `NeedsReview` written to `ProductSuitabilityAssessments` | Identity crashes reading the row (not an enum value) | Only `Suitable` / `PartiallySuitable` / `NotSuitable` |
| Exception text in 500 responses and in `/health` | SQL, server names and stack traces exposed | problem+json with a generic message; DB errors → `503 upstream_unavailable`; details only in the server log |
| No CORS, body limit or rate limit | Unusable from the storefront; easy to abuse | Exact CORS origins with credentials, 16 KB body limit (`413`), JSON only (`415`), `LITTLENEST_AI_CHAT_PER_MINUTE` per user/IP (`429` + `Retry-After`) |
| Windows trusted connection only, settings hard-coded | Did not run against the shared SQL Server | Reads the repository `.env` (`LITTLENEST_DB_CONNECTION`), validates it, exits `78` on bad config; the legacy `DB_*` settings still work |
| Raw prices | Mixed currency | Every price is EGP (`priceText`, `currency: "EGP"`) |

Guests can chat, compare and read safety/fabric data; nothing is stored for them. Messages reject `<` and `>`, are
limited to 1,000 characters and are only ever rendered as text by the React app.

## 7. Known limits and production to-dos

- There are no refresh tokens: a session lasts at most `LITTLENEST_JWT_LIFETIME_MINUTES`, then the user signs in again.
- The login throttle and rate limiters (including the AI service's) are in memory, per instance. With several instances, move them to a
  distributed store (Redis) or the API gateway.
- Card payments are recorded, not charged: integrate a PCI-compliant provider (tokenised card fields) before
  taking real payments. The app only ever sends the last 4 digits.
- Persist and protect the ASP.NET Data Protection keys (legacy MVC cookies) when running more than one Identity instance.
- Put the services behind TLS, set `LITTLENEST_ENFORCE_HTTPS=true`, and serve the storefront's CSP as an HTTP header.
