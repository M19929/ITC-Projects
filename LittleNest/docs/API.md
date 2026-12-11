# LittleNest API – frontend handoff guide (Identity, Commerce, AI · prices in EGP)

Two backends, one login. The React app talks to both directly. Both accept the same JWT, return the same
JSON conventions and use the same error format.

| Service      | Base URL (dev)          | Owns                                                                                       |
|--------------|-------------------------|--------------------------------------------------------------------------------------------|
| **Identity** | `http://localhost:5101` | accounts, login/JWT, profile, addresses, child profiles, seller applications, wishlist     |
| **Commerce** | `http://localhost:5102` | catalog (products, categories, images, materials, age groups), cart, checkout, orders, payments, shipments, inventory |

All endpoints are versioned under `/api/v1`. `/internal/v1/*` is service-to-service only. A browser can
never call it, because it needs `X-Internal-Api-Key`.

---

## 1. Frontend setup

```bash
# .env.local in the React (Vite) app
VITE_IDENTITY_API=http://localhost:5101
VITE_COMMERCE_API=http://localhost:5102
VITE_AI_API=http://localhost:5103   # AI service; the app falls back to built-in rules when it is down
```

The backends allow the origins listed in `LITTLENEST_CORS_ALLOWED_ORIGINS`, which defaults to
`http://localhost:5173` and `http://127.0.0.1:5173` (the Vite defaults). For another port, add it in the
repository-root `.env` and restart the services. `*` is rejected, because credentials are allowed.

CORS lets the browser send `Authorization`, `Content-Type`, `Accept` and `X-Correlation-ID`. It also lets the app
read the response headers `X-Correlation-ID`, `Location` and `WWW-Authenticate`. Preflight results are cached for 10 minutes.

### Minimal client (fetch)

```ts
const IDENTITY = import.meta.env.VITE_IDENTITY_API;
const COMMERCE = import.meta.env.VITE_COMMERCE_API;

export class ApiError extends Error {
  constructor(public status: number, public problem: Problem) { super(problem.detail ?? problem.title); }
}
export interface Problem {
  type: string; title: string; status: number; detail?: string; instance: string;
  code: string; traceId: string; correlationId: string;
  errors?: Record<string, string[]>;           // only for code === "validation_failed"
}

async function call<T>(base: string, path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.token) headers.set('Authorization', `Bearer ${init.token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${base}${path}`, { ...init, headers });
  if (res.status === 204) return undefined as T;
  const body = await res.json();
  if (!res.ok) throw new ApiError(res.status, body as Problem);
  return body as T;
}

export const identity = <T>(p: string, i?: RequestInit & { token?: string }) => call<T>(IDENTITY, p, i);
export const commerce = <T>(p: string, i?: RequestInit & { token?: string }) => call<T>(COMMERCE, p, i);
```

---

## 2. Conventions (both services)

| Topic | Rule |
|---|---|
| JSON | camelCase properties. Enums are **strings** (`"CashOnDelivery"`, `"Pending"`). `null` is sent, not omitted. |
| Timestamps | ISO 8601 **UTC** with milliseconds: `"2026-12-09T22:07:33.343Z"`. Convert to local time in the UI. |
| Dates | Child `dateOfBirth` is a date only: `"2025-11-20"`. |
| Money | JSON numbers with 2 decimals (`decimal(10,2)`), e.g. `399.5`, `799`. Format them in the UI. |
| IDs | Integers. |
| Created | `201` with a `Location` header pointing to the new resource. |
| Deleted / no body | `204`. |
| Images | Always **absolute** URLs (`http://localhost:5102/images/products/<guid>.png`), usable directly in `<img src>`. |
| Tracing | Send `X-Correlation-ID: <your id>` (max 64 chars of `A-Za-z0-9._-`) to trace a request. Otherwise one is generated. It is echoed in the response header and in every error body, so log it with errors. |

### Status codes

| Code | When |
|---|---|
| 200 | OK (GET / PUT / PATCH / action) |
| 201 | Created (`Location` header set) |
| 204 | Done, no body (DELETE, clear cart, change password) |
| 400 | Invalid input or business rule (`validation_failed` with `errors`, or `bad_request`) |
| 401 | No / invalid / expired token (`unauthorized`), wrong login (`invalid_credentials`), session can no longer be refreshed (`session_expired`) |
| 403 | Authenticated but not allowed (`forbidden`): wrong role, not your resource, seller not approved |
| 404 | Not found, or not yours (other users' orders and payments read as 404) |
| 405 | Wrong HTTP method on an existing route (`method_not_allowed`) |
| 409 | Conflict (`conflict`): duplicate email, SKU or category name, a resource in use, a status change that is not allowed, or any database constraint violation (CHECK, FK, unique), e.g. stock changed under you. Also when a parallel request locked or changed the same rows (deadlock, lock timeout): nothing was saved, retry |
| 413 / 415 | Upload too large / wrong content type |
| 500 | Unexpected server error (`internal_error`). Details are only in the server log; quote `correlationId`. |
| 502 / 503 / 504 | The other backend is failing / down / too slow (`upstream_error` / `upstream_unavailable` / `upstream_timeout`). Safe to retry later. |

### Error format: RFC 7807 `application/problem+json`, always

```json
{
  "type": "https://tools.ietf.org/html/rfc9110#section-15.5.1",
  "title": "One or more validation errors occurred.",
  "status": 400,
  "instance": "/api/v1/cart/items",
  "errors": {
    "quantity": ["The field Quantity must be between 1 and 1000."],
    "productId": ["The field ProductId must be between 1 and 2147483647."]
  },
  "traceId": "00-99fa1abdda42d0856d6320c476634c8b-053ac8ce0cff9403-00",
  "code": "validation_failed",
  "correlationId": "b7b3fa876d504a79b7b506a48d8a94e6"
}
```

- Switch on **`code`** (stable), not `title` (human-readable).
- Codes: `validation_failed`, `bad_request`, `unauthorized`, `invalid_credentials`, `session_expired`, `forbidden`,
  `not_found`, `method_not_allowed`, `conflict`, `payload_too_large`, `unsupported_media_type`,
  `upstream_unavailable`, `upstream_timeout`, `upstream_error`, `internal_error`
  (and `invalid_internal_key`, which only service-to-service calls can get).
- `errors` keys are camelCase field names that match your form fields, so map them straight to inputs.
  Cross-field rules (e.g. `minAgeMonths` ≤ `maxAgeMonths`) are reported only once all single fields are valid.
- `detail` is a user-presentable sentence for `bad_request`, `conflict`, `forbidden` and `not_found`.

---

## 3. Authentication

1. `POST {IDENTITY}/api/v1/auth/register` or `/login` → `{ accessToken, expiresAt, expiresIn, user }`.
2. Send `Authorization: Bearer <accessToken>` to **both** services.
3. Tokens last `LITTLENEST_JWT_LIFETIME_MINUTES` (default 60). There is no refresh token: on a `401` from
   an authenticated call, send the user to login.
4. `POST /api/v1/auth/refresh` (with a still-valid token) re-issues a token with the **current** role and
   seller status. Call it after a seller application is approved, so the UI gets `role: "Seller"`.
   A refreshed token never lasts past `LITTLENEST_JWT_MAX_SESSION_HOURS` (default 24) after the original
   sign-in, and refresh answers `401 session_expired` when that time is up, the password was changed since the
   sign-in, or the account no longer exists: send the user to login.

Keep the token in memory (React state/context) and, if needed, `sessionStorage`. The APIs never set cookies.

JWT claims (decode with `jwt-decode` for UI hints only, never as a security decision):
`sub` (user id), `email`, `name`, `role` (`Customer` | `Seller` | `Admin`), `seller_id`, `seller_status`, `exp`.

**Roles**
- **Customer**: shop, wishlist, orders, own profile, addresses, children.
- **Seller**: an approved seller application. Manages own products, images, stock, shipments. Commerce checks
  approval **live** with Identity on every seller write, so a status change is effective immediately.
- **Admin**: approves sellers, manages categories and payment status, sees all orders. The first admin comes
  from `LITTLENEST_ADMIN_EMAIL` / `LITTLENEST_ADMIN_PASSWORD` (created at Identity startup).

---

## 4. Identity API: `http://localhost:5101`

Legend: 🔓 anonymous · 👤 any signed-in user · 🛍 Seller/Admin · 🛡 Admin

### Auth: `/api/v1/auth`
| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/register` | 🔓 | `{ fullName, email, password, phone? }` (password 8–128) | 201 `AuthResponse` | 400, 409 email exists |
| POST | `/login` | 🔓 | `{ email, password }` | 200 `AuthResponse` | 400, 401 `invalid_credentials`, 429 `too_many_requests` (`Retry-After`: after `LITTLENEST_LOGIN_MAX_FAILURES` failures for the email from one IP, or 4× that for the email from any IPs) |
| POST | `/refresh` | 👤 | – | 200 `AuthResponse` | 401 (`session_expired`: session too old, password changed, account removed) |
| GET | `/me` | 👤 | – | 200 `User` | 401 |

```json
// AuthResponse
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "tokenType": "Bearer",
  "expiresAt": "2026-12-09T23:07:31.976Z",
  "expiresIn": 3600,
  "user": {
    "userId": 22, "fullName": "Sara Ahmed", "email": "sara@example.com", "phone": "01000000000",
    "role": "Customer", "createdAt": "2026-12-09T22:07:31.182Z",
    "seller": null            // or { "sellerId": 6, "storeName": "...", "approvalStatus": "Approved" }
  }
}
```

### Profile: `/api/v1/profile`
| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | `/` | 👤 | – | 200 `User` | |
| PUT | `/` | 👤 | `{ fullName, email, phone? }` | 200 `User` | 400, 409 email taken |
| POST | `/change-password` | 👤 | `{ currentPassword, newPassword }` | 204 | 400 wrong current password |

### Addresses: `/api/v1/addresses`
| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | `/` | 👤 | – | 200 `Address[]` | |
| GET | `/{addressId}` | 👤 | – | 200 `Address` | 404 |
| POST | `/` | 👤 | `{ city, street, buildingNumber, apartmentNumber?, postalCode? }` | 201 `Address` | 400 |
| PUT | `/{addressId}` | 👤 | same | 200 `Address` | 400, 404 |
| DELETE | `/{addressId}` | 👤 | – | 204 | 404, 409 used by an order |

```json
{ "addressId": 5, "city": "Cairo", "street": "26th of July St", "buildingNumber": "14",
  "apartmentNumber": "5", "postalCode": "11511", "isUsedByOrder": false }
```
Limits: city 100, street 150, buildingNumber 20, apartmentNumber 20, postalCode 20.
Use `isUsedByOrder` to disable the delete button.

### Children: `/api/v1/children`
| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| GET | `/` | 👤 | – | 200 `Child[]` |
| GET | `/{childId}` | 👤 | – | 200 / 404 |
| POST | `/` | 👤 | `{ childName, dateOfBirth: "YYYY-MM-DD", gender: "Male"\|"Female", interests? }` | 201 |
| PUT | `/{childId}` | 👤 | same | 200 / 400 / 404 |
| DELETE | `/{childId}` | 👤 | – | 204 / 404 |

```json
{ "childId": 2, "childName": "Omar", "dateOfBirth": "2025-11-20", "ageMonths": 12, "gender": "Male", "interests": "animals, music" }
```
`ageMonths` can be passed straight to the product search (`?ageMonths=12`).

### Seller onboarding: `/api/v1/seller`
| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | `/` | 👤 | – | 200 `Seller` | 404 never applied |
| POST | `/application` | 👤 | `{ storeName, storeDescription? }` | 201 new / 200 re-submitted after rejection | 400, 409 already approved |
| PUT | `/store` | approved seller | `{ storeName, storeDescription? }` | 200 `Seller` | 403 |

```json
{ "sellerId": 6, "storeName": "Little Leaves", "storeDescription": "Organic baby clothes",
  "approvalStatus": "Pending", "role": "Customer", "createdAt": "2026-12-09T22:07:32.204Z" }
```
`approvalStatus`: `Pending` → `Approved` | `Rejected`. After approval, call `POST /api/v1/auth/refresh`.

### Admin: `/api/v1/admin/sellers` 🛡
| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/?status=Pending\|Approved\|Rejected` | 200 `SellerApplication[]` (pending first) | |
| POST | `/{sellerId}/approve` | 200 `SellerApplication` | 404, 409 not pending |
| POST | `/{sellerId}/reject` | 200 `SellerApplication` | 404, 409 not pending |

`SellerApplication`: `{ sellerId, userId, fullName, email, storeName, storeDescription, approvalStatus, role, createdAt }`

### Wishlist: `/api/v1/wishlist` (product data is checked live against Commerce)
| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | `/` | 👤 | – | 200 `Wishlist` | |
| POST | `/items` | 👤 | `{ productId }` | 201 `Wishlist` (idempotent: adding an item already in the wishlist returns 201 with the same wishlist) | 404 unknown product, 400 inactive/out of stock, 503 Commerce down |
| DELETE | `/items/{productId}` | 👤 | – | 204 | 404 |
| POST | `/items/{productId}/move-to-cart` | 👤 | `{ quantity }` (1–1000, default 1) | 200 **Commerce `Cart`** (item removed from wishlist) | 400 stock, 404, 503 |

```json
{ "wishlistId": 2, "totalItems": 1, "items": [
  { "productId": 5, "productName": "Bamboo Sleep Sack", "sku": "SS-001", "price": 399.5, "stockQuantity": 8,
    "isActive": true, "isAvailable": true, "addedAt": "2026-12-09T22:07:33.047Z" } ] }
```

---

## 5. Commerce API: `http://localhost:5102`

### Products: `/api/v1/products`
| Method | Path | Auth | Body / query | Success | Errors |
|---|---|---|---|---|---|
| GET | `/` | 🔓 | `?keyword&categoryId&minPrice&maxPrice&ageMonths&materialId&inStockOnly=true` | 200 `Product[]` (active only) | 400 |
| GET | `/{productId}` | 🔓 | – | 200 `Product` (also inactive, see `isActive`) | 404 |
| POST | `/` | 🛍 | `ProductCreate` | 201 `Product` | 400, 403 not approved, 409 SKU exists, 503 Identity down |
| PUT | `/{productId}` | 🛍 owner | `ProductCreate` + `isActive` (required) + `expectedStockQuantity?` | 200 `Product` | 400, 403, 404, 409 (SKU exists, or the stock changed since `expectedStockQuantity` was read) |
| DELETE | `/{productId}` | 🛍 owner | – | 204 (soft delete: `isActive=false`) | 403, 404 |

```json
// ProductCreate
{ "productName": "Bamboo Sleep Sack", "description": "TOG 1.0", "price": 399.5, "stockQuantity": 8,
  "sku": "SS-001", "minAgeMonths": 0, "maxAgeMonths": 18, "categoryId": 3,
  "sellerId": null }            // admins only: the seller the product belongs to (required for admins)
```
Rules: `productName` ≤ 200, `description` ≤ 2000, `price` 0.01–99,999,999.99, `sku` 1–100 and unique,
ages 0–600 months with min ≤ max, `categoryId` must exist.

Stock on `PUT`: leave `stockQuantity` out (or `null`) to keep the current stock, so editing a product's details
never resets it. To change it, send `stockQuantity` together with `expectedStockQuantity` (the value you showed
the user): if checkout or another edit changed the stock in the meantime you get `409` instead of overwriting
it. Use `/api/v1/inventory/{productId}/adjust` for relative changes.

```json
// Product
{ "productId": 5, "productName": "Bamboo Sleep Sack", "description": "TOG 1.0", "price": 399.5,
  "stockQuantity": 8, "sku": "SS-001", "isActive": true, "isAvailable": true,
  "minAgeMonths": 0, "maxAgeMonths": 18, "categoryId": 3, "categoryName": "Sleepwear", "sellerId": 6,
  "storeName": "Little Leaves",
  "primaryImageUrl": "http://localhost:5102/images/products/e36f3bf3a00b45b5a8571fdb4db13aab.png",
  "imageUrls": ["http://localhost:5102/images/products/e36f3bf3a00b45b5a8571fdb4db13aab.png"] }
```
`isAvailable` = active **and** in stock. Use it for the "Add to cart" button.
`storeName` is the seller's real store name (every product response: public, seller and admin lists). Admins may
update any seller's product, stock, safety flag, materials and age groups; sellers only their own.

### Product images, materials, age groups
| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | `/api/v1/products/{id}/images` | 🔓 | – | 200 `Image[]` | 404 |
| POST | `/api/v1/products/{id}/images` | 🛍 owner | **multipart/form-data**: `file` (jpg/jpeg/png/webp, ≤ 5 MB, content is checked), `isPrimary` (`true`/`false`) | 201 `Image` | 400 (`errors.file`: type, content or > 5 MB), 403, 404, 413 `payload_too_large` (body above the server limit, ≈ 5 MB + 64 KB) |
| PUT | `/api/v1/products/{id}/images/{imageId}/primary` | 🛍 owner | – | 200 `Image[]` | 403, 404 |
| DELETE | `/api/v1/products/{id}/images/{imageId}` | 🛍 owner | – | 204 (the next image becomes primary) | 403, 404 |
| GET | `/api/v1/products/{id}/materials` | 🔓 | – | 200 `[{ materialId, materialName, percentage }]` | 404 |
| PUT | `/api/v1/products/{id}/materials` | 🛍 owner | `{ materials: [{ materialId, percentage }] }` (no duplicates, total ≤ 100) | 200 | 400, 403 |
| GET | `/api/v1/products/{id}/age-groups` | 🔓 | – | 200 `AgeGroup[]` | 404 |
| PUT | `/api/v1/products/{id}/age-groups` | 🛍 owner | `{ ageGroupIds: [1, 2] }` | 200 `AgeGroup[]` | 400, 403 |

```ts
// upload from React
const form = new FormData();
form.append('file', fileInput.files[0]);
form.append('isPrimary', 'true');
await commerce(`/api/v1/products/${id}/images`, { method: 'POST', body: form, token }); // do NOT set Content-Type
```
`Image`: `{ imageId, productId, imageUrl, isPrimary }`

### Categories and reference data
| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | `/api/v1/categories` | 🔓 | – | 200 `Category[]` | |
| GET | `/api/v1/categories/{id}` | 🔓 | – | 200 | 404 |
| POST | `/api/v1/categories` | 🛡 | `{ categoryName (2–100), description?, parentCategoryId? }` | 201 | 400, 409 name exists at that level |
| PUT | `/api/v1/categories/{id}` | 🛡 | same | 200 | 400 invalid parent/cycle, 404, 409 |
| DELETE | `/api/v1/categories/{id}` | 🛡 | – | 204 | 404, 409 has products/children |
| GET | `/api/v1/materials` | 🔓 | – | 200 `[{ materialId, materialName, description }]` | |
| GET | `/api/v1/age-groups` | 🔓 | – | 200 `[{ ageGroupId, groupName, minAgeMonths, maxAgeMonths }]` | |
| GET | `/api/v1/payment-methods` | 🔓 | – | 200 `["CashOnDelivery","CreditCard","DebitCard","Wallet"]` | |

`Category`: `{ categoryId, categoryName, description, parentCategoryId, parentCategoryName }`. Build the tree on
the client from `parentCategoryId`.

### Cart: `/api/v1/cart` 👤
| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| GET | `/` | – | 200 `Cart` (empty cart: `cartId: 0`) | |
| POST | `/items` | `{ productId, quantity (1–1000) }` (adds to an existing line) | 200 `Cart` | 400 unavailable / "Only N in stock", 404 |
| PUT | `/items/{productId}` | `{ quantity }` | 200 `Cart` | 400 stock, 404 not in cart |
| DELETE | `/items/{productId}` | – | 200 `Cart` | 404 |
| DELETE | `/` | – | 204 | |

```json
{ "cartId": 3, "userId": 22, "totalAmount": 799, "totalItems": 2, "items": [
  { "productId": 5, "productName": "Bamboo Sleep Sack",
    "imageUrl": "http://localhost:5102/images/products/e36f3bf3a00b45b5a8571fdb4db13aab.png",
    "unitPrice": 399.5, "quantity": 2, "stockQuantity": 8, "subtotal": 799 } ] }
```

### Checkout and orders: `/api/v1/orders` 👤
| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| POST | `/` | `{ addressId, paymentMethod }` | 201 `OrderDetails` (cart emptied, stock reserved) | 400 empty cart / stock / unknown payment method / total above EGP 99,999,999.99 / `errors.addressId` (not your address), 409 `conflict` (a parallel request changed the same stock: retry), 503/504 Identity unavailable |
| GET | `/` | – | 200 `OrderSummary[]` (newest first) | |
| GET | `/{orderId}` | – | 200 `OrderDetails` (owner or admin) | 404 |
| GET | `/{orderId}/payments` | – | 200 `Payment[]` | 404 |

`paymentMethod` is case-insensitive. Get the list from `/api/v1/payment-methods`. The address is verified with
Identity, so the user must create it there first (`POST {IDENTITY}/api/v1/addresses`).

```json
// OrderDetails (one sellerOrder per seller in the cart, each with its own shipment)
{ "orderId": 2, "addressId": 5, "orderDate": "2026-12-09T22:07:33.343Z", "totalAmount": 799, "orderStatus": "Pending",
  "sellerOrders": [ {
      "sellerOrderId": 2, "sellerId": 6, "storeName": "Little Leaves", "subtotal": 799, "status": "Pending",
      "items": [ { "productId": 5, "productName": "Bamboo Sleep Sack", "imageUrl": "http://localhost:5102/images/products/e36f....png",
                   "quantity": 2, "unitPrice": 399.5, "subtotal": 799 } ],
      "shipments": [ { "shipmentId": 2, "sellerOrderId": 2, "trackingNumber": null, "shippingStatus": "Pending",
                       "shippedAt": null, "deliveredAt": null } ] } ],
  "payments": [ { "paymentId": 2, "orderId": 2, "amount": 799, "paymentMethod": "CashOnDelivery",
                  "paymentStatus": "Pending", "transactionReference": null, "paymentDate": null } ] }

// OrderSummary
{ "orderId": 2, "addressId": 5, "orderDate": "2026-12-09T22:07:33.343Z", "totalAmount": 799, "orderStatus": "Pending" }
```

Status values:
- `orderStatus` / `sellerOrders[].status`: `Pending`, `Processing`, `Shipped`, `InTransit`, `PartiallyShipped`,
  `PartiallyDelivered`, `Delivered`, `Cancelled`. These are derived automatically from the shipments.
- `shippingStatus`: `Pending`, `Shipped`, `InTransit`, `Delivered`, `Cancelled`
- `paymentStatus`: `Pending`, `Paid`, `Failed`, `Refunded`

### Payments: `/api/v1/payments`
| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | `/{paymentId}` | 👤 owner/admin | – | 200 `Payment` | 404 |
| PATCH | `/{paymentId}/status` | 🛡 | `{ paymentStatus, transactionReference? }` | 200 `Payment` (`paymentDate` set when Paid) | 400, 404, 409 transition not allowed (allowed: Pending → Paid \| Failed, Failed → Pending \| Paid, Paid → Refunded) |

### Seller workspace 🛍
| Method | Path | Query | Success | Errors |
|---|---|---|---|---|
| GET | `/api/v1/seller/products` | admins: `?sellerId=` | 200 `Product[]` (incl. inactive) | 403 not approved |
| GET | `/api/v1/seller/orders` | admins: `?sellerId=` | 200 `SellerOrderSummary[]` | 403 |
| GET | `/api/v1/seller-orders/{sellerOrderId}/shipments` | – | 200 `Shipment[]` | 403, 404 |
| PATCH | `/api/v1/shipments/{shipmentId}/status` | body `{ shippingStatus }` | 200 `Shipment` (`shippedAt` / `deliveredAt` set automatically; `Cancelled` puts the items back in stock) | 400, 403 other store, 404, 409 transition not allowed (forward only: Pending → Shipped → InTransit → Delivered; Cancelled only from Pending) |
| GET | `/api/v1/inventory` | `?lowStockOnly=true&threshold=5` | 200 `Inventory[]` (own products; admin: all) | 400, 403 |
| PUT | `/api/v1/inventory/{productId}` | body `{ stockQuantity }` | 200 `Inventory` | 400, 403, 404 |
| POST | `/api/v1/inventory/{productId}/adjust` | body `{ quantityChange }` (≠ 0, e.g. `+10`, `-2`) | 200 `Inventory` | 400 would go below 0, 403, 404 |

```json
// SellerOrderSummary
{ "sellerOrderId": 2, "orderId": 2, "orderDate": "2026-12-09T22:07:33.343Z", "subtotal": 799, "status": "Pending",
  "items": [ { "productId": 5, "productName": "Bamboo Sleep Sack", "imageUrl": "http://localhost:5102/images/products/e36f....png",
               "quantity": 2, "unitPrice": 399.5, "subtotal": 799 } ],
  "shipments": [ { "shipmentId": 2, "sellerOrderId": 2, "trackingNumber": null, "shippingStatus": "Pending", "shippedAt": null, "deliveredAt": null } ] }

// Inventory
{ "productId": 5, "sellerId": 6, "productName": "Bamboo Sleep Sack", "sku": "SS-001", "categoryName": "Sleepwear",
  "stockQuantity": 6, "price": 399.5, "isActive": true, "isLowStock": false }
```

---

### Storefront (added for the React app): `/api/v1/storefront`, reviews, safety, admin order feed

One call loads everything a product card or product page needs (store name, images, materials, age groups,
safety flag and rating), so the shop never has to make N+1 requests.

| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | `{C}/storefront/products[?ids=1,2,3]` | 🔓 | – | 200 `StorefrontProduct[]` (active products only, max 500) | 400 |
| GET | `{C}/storefront/products/{id}` | 🔓 | – | 200 `StorefrontProduct` | 404 |
| GET | `{C}/products/{productId}/reviews` | 🔓 | – | 200 `Review[]` (newest first, max 100) | 404 |
| POST | `{C}/products/{productId}/reviews` | 👤 | `{ rating: 1-5, title: ≤80, comment: 10-1000 }` | 201 `Review` | 400 (out of range, or `<`/`>` markup), 401, 404, 409 (one review per customer and product) |
| PUT | `{C}/products/{id}/safety` | 🛍 owner / 🛡 | `{ hasSmallParts: true }` | 200 `{ productId, hasSmallParts }` | 400, 403, 404 |
| GET | `{C}/admin/seller-orders?take=50` | 🛡 | – | 200 `AdminSellerOrder[]` | 401, 403 |

```jsonc
// GET /api/v1/storefront/products/33
{
  "productId": 33, "productName": "Junior Chemistry Lab", "description": "…", "price": 899, "stockQuantity": 12,
  "sku": "LN-028", "isAvailable": true, "minAgeMonths": 96, "maxAgeMonths": 144,
  "categoryId": 2, "categoryName": "Educational Toys", "sellerId": 12, "storeName": "SmartPlay Toys",
  "primaryImageUrl": "http://localhost:5102/images/products/24f9….jpg", "imageUrls": ["…"],
  "materials": [{ "materialName": "Borosilicate Glass", "percentage": 80 }, { "materialName": "Paper & Card", "percentage": 20 }],
  "ageGroups": [{ "ageGroupId": 4, "groupName": "Kids (6-9 years)", "minAgeMonths": 72, "maxAgeMonths": 108 }],
  "hasSmallParts": true, "averageRating": 4.5, "reviewCount": 2, "createdAt": "2026-12-09T10:12:03Z"
}

// POST /api/v1/products/33/reviews        → 201
{ "rating": 5, "title": "Great first kit", "comment": "Clear instructions and everything was in the box." }
// → { "reviewId": 91, "productId": 33, "author": "Sara A.", "rating": 5, "title": "Great first kit", "comment": "Clear …",
//     "verifiedPurchase": true, "createdAt": "…" }
```

Reviews show only a public name ("Sara A."), never an email. `verifiedPurchase` is true when the author has an
order containing the product. The safety declaration is stored in `ProductSafetyAssessments`
(`SourceReference = "seller-declaration"`, `SafetyStatus` = `Caution` | `Safe`, the shared vocabulary both services
read). A product that has small parts also gets the warning "Contains small parts: choking hazard for children under 3."

### Abuse protection

| Case | Response |
|---|---|
| `LITTLENEST_LOGIN_MAX_FAILURES` (default 5) wrong passwords for one email from one IP (attempts still being checked count too, so parallel guesses cannot get past it) | `429 too_many_requests` + `Retry-After` for 15 minutes; a successful login resets the counter |
| 4 × `LITTLENEST_LOGIN_MAX_FAILURES` wrong passwords for one email from any number of IPs | `429 too_many_requests` + `Retry-After` for 15 minutes for that account |
| More than `LITTLENEST_REGISTER_PER_MINUTE` (default 60) registrations per minute from one IP | `429 too_many_requests` + `Retry-After: 60` |

The client IP is the TCP peer address. Behind a reverse proxy, list the proxy addresses in
`LITTLENEST_TRUSTED_PROXIES` so the services (and the AI service) take it from `X-Forwarded-For` instead;
the header is ignored from anyone else, so clients cannot choose their own IP.

---

## 5b. AI service: `http://localhost:5103`

FastAPI (`services/ai`). Same conventions as the .NET services: JSON in camelCase, problem+json errors with
`code`/`traceId`/`correlationId`, `X-Correlation-ID`, the same security headers and CORS origins, and the **same
JWT** from Identity (HS256, issuer, audience, 30 s skew). The user is always the token's `sub`: a `userId` in a
body is rejected (`400 validation_failed`, unknown fields are not allowed). All prices are **EGP**.

| Method & path | Auth | Body → response |
|---|---|---|
| `POST /api/v1/ai/chat` | optional | `{ message (1–1000, no markup), childId?, conversationId? }` → `{ conversationId, reply, items[], understood{ageMonths,budget,categories,childName}, suggestions[], currency:"EGP" }`. Guests: nothing saved, `childId`/`conversationId` → 401. Signed in: saved to `AIConversations`/`AIMessages` |
| `GET /api/v1/ai/conversations` | 👤 | your conversations (`conversationId, title, childId, startedAt, messageCount`) |
| `GET /api/v1/ai/conversations/{id}/messages` | 👤 owner | `[{ messageId, sender: "User"\|"AI", text, sentAt }]`; someone else's → 404 |
| `POST /api/v1/ai/recommendations` | 👤 | `{ childId?, topN 1–20 }` → `{ recommendationId, child, items[], currency }` (saved) |
| `POST /api/v1/ai/compare` | optional | `{ productIds: 2–4 distinct, childId? }` → `{ comparisonId, insights[{icon,text}], products[] }`; a missing product → 404 |
| `POST /api/v1/ai/suitability` | 👤 own child | `{ productId, childId, save? }` → `{ status: Suitable\|PartiallySuitable\|NotSuitable, reasons[], explanation, suitabilityId }` |
| `GET /api/v1/ai/products/{id}/safety` | public | `{ hasSmallParts, minAgeMonths, maxAgeMonths, summary, assessments[], notice }` |
| `GET /api/v1/ai/products/{id}/fabric` | public | `{ materials[], cottonPercent, naturalPercent, summary, analyses[] }` |
| `GET /health/live`, `/health/ready` | public | as below; ready is 503 when the database is unreachable |

Every product item carries `productId, name, price, priceText ("EGP 1,299"), currency, storeName, categoryId,
minAgeMonths, maxAgeMonths, hasSmallParts, rating, reviewCount, score, reasons[]`. The assistant understands
English and Egyptian Arabic ("لطفل عنده سنتين", "أقل من ٨٠٠ جنيه"), never suggests small parts under 3 years, and
says that safety data is the seller's declaration. Errors: 400 validation, 401, 404 (also for another family's
child or conversation), 413 body over 16 KB, 415 non-JSON, 429 with `Retry-After` (`LITTLENEST_AI_CHAT_PER_MINUTE`
per user or IP), 503 `upstream_unavailable` when the database is down. Stack traces and SQL never reach clients.

## 6. Typical screens → calls

| Screen | Calls |
|---|---|
| Sign up / sign in | `POST {I}/auth/register` or `/auth/login` → store `accessToken` + `user` |
| App bootstrap | `GET {I}/auth/me` (token still valid?), `GET {C}/categories`, `GET {C}/cart` |
| Catalog / search | `GET {C}/storefront/products` (the React app caches it for 30 s and filters on the client) or `GET {C}/products?keyword=&categoryId=&ageMonths=&minPrice=&maxPrice=&materialId=&inStockOnly=true` |
| Reviews | `GET {C}/products/{id}/reviews`, `POST` when signed in |
| Product page | `GET {C}/products/{id}`, `/materials`, `/age-groups`; wishlist ♥ → `POST {I}/wishlist/items` |
| Cart | `GET/POST/PUT/DELETE {C}/cart...` |
| Checkout | `GET {I}/addresses` (or `POST` a new one) → `GET {C}/payment-methods` → `POST {C}/orders` → go to `/orders/{orderId}` |
| My orders | `GET {C}/orders`, `GET {C}/orders/{id}` |
| Kids | `GET/POST {I}/children` → use `ageMonths` for recommendations/search |
| AI assistant | `POST {AI}/ai/chat` (signed in: with `childId`, keep the returned `conversationId`) |
| Compare / product "AI check" | `POST {AI}/ai/compare`; `GET {AI}/ai/products/{id}/fabric` + `/safety`, `POST {AI}/ai/suitability` |
| Become a seller | `POST {I}/seller/application` → poll `GET {I}/seller` → when `Approved`: `POST {I}/auth/refresh` |
| Seller dashboard | `GET {C}/seller/products`, `/seller/orders`, `/inventory?lowStockOnly=true`, product CRUD + image upload, `PATCH {C}/shipments/{id}/status` |
| Admin | `GET {I}/admin/sellers?status=Pending` → approve/reject; `GET {C}/admin/seller-orders`; `POST/PUT/DELETE {C}/categories`; `PATCH {C}/payments/{id}/status` |

`{I}` = Identity `/api/v1`, `{C}` = Commerce `/api/v1`, `{AI}` = AI service `/api/v1`.

## 7. Health

`GET /health/live` (process up) and `GET /health/ready` (database reachable) on all three services, anonymous:

```json
{ "service": "littlenest-commerce", "status": "Healthy", "totalDurationMs": 79.7,
  "checks": { "self": { "status": "Healthy", "description": "process is running", "durationMs": 0.1 },
              "database": { "status": "Healthy", "description": null, "durationMs": 74.8 } } }
```


## 8. The React client in this repository (`frontend/`)

The storefront never calls `fetch` directly from a page. Pages call typed functions in
`frontend/src/services/api/endpoints.ts`; those clean their input (`validate.ts`) and hand it to an adapter:

| `VITE_USE_MOCKS` | Adapter | Use |
|---|---|---|
| `true` (default in `frontend/.env.example`) | `services/api/mock/*` (in-browser data, `localStorage`) | design work and the offline Playwright suite |
| `false` | `services/api/live/index.ts` → `http.ts` (`fetch` with timeout, bearer token, problem+json → `ApiError`) | the real Identity + Commerce services |

```ts
import { authApi, productsApi, ordersApi, ApiError } from "@/services/api";

const session = await authApi.login({ email, password });   // POST {I}/auth/login → token kept in sessionStorage
const page = await productsApi.list({ ageGroupId: "1-3y", sort: "price-asc", page: 1 }); // {C}/storefront/products
try {
  // clears {C}/cart, adds each line, then POST {C}/orders
  await ordersApi.create({ addressId, paymentMethod: "cod", items: [{ productId: "33", colorId: "33--default", size: "", quantity: 1 }] });
} catch (e) {
  if (e instanceof ApiError && e.code === "validation_failed") showFieldErrors(e.fieldErrors);
}
```

The live adapter maps backend DTOs (`live/contracts.ts`) to the app's types: `productId` → `id`, the four
age groups → the app's bands (`0-12m`, `1-3y`, `3-5y`, `6-9y`), order statuses → the 4-step timeline
(`Pending` → Order placed, `Processing`/`Shipped` → Shipped, `InTransit` → In transit, `Delivered`). Features the
backend does not offer (promo codes, shipping fees, demo login, admin user blocking, colour variants, guest
checkout and guest reviews) are switched off by `FEATURES` in `services/api/config.ts`, so the UI never shows a
button that would fail.
