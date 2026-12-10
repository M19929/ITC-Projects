# Database

One SQL Server database, `LittleNestDB`, is shared by the three services (Identity, Commerce, AI). **Commerce owns the schema** through EF Core
migrations (`services/commerce/LittleNest.Commerce.DAL/Migrations`). Identity maps the same tables, and
`tests/LittleNest.Integration.Tests` fails if the two models diverge.

| Migration | What it does |
|---|---|
| `InitialCreate` | 31 tables, 42 foreign keys, 5 unique indexes, UTC defaults (`getutcdate()`) |
| `AddDomainCheckConstraints` | the 13 CHECK constraints from the team's original `SQLQuery1.sql` (see below) |

## Three ways to create the database

1. **Automatic (normal):** `scripts/dev-up.sh`. On start, Commerce applies the migrations, then seeds the reference
   data (`ReferenceDataSeeder`). Identity then seeds the admin from `.env`.
2. **Plain SQL (for SSMS / Azure Data Studio / DBAs):** run the two scripts in `database/`, in order:

   | Script | Contents |
   |---|---|
   | `database/01-schema.sql` | `CREATE DATABASE` if missing, the full schema and `__EFMigrationsHistory`. It is generated from the migrations, so the services start on it without migrating again. |
   | `database/02-reference-data.sql` | the 4 age bands, 8 categories and 24 materials the storefront is built on |

   Both scripts are idempotent: running them twice changes nothing. Both were verified on SQL Server 2022: run twice
   on an empty DB, giving 31 tables, 42 FKs, 13 CHECKs and 4/8/24 reference rows, and the integration tests passed
   against it.
3. **EF CLI:**
   ```bash
   dotnet tool restore
   ```
   ```bash
   dotnet ef database update --project services/commerce/LittleNest.Commerce.DAL --startup-project services/commerce/LittleNest.Commerce.DAL --context LittleNestDbContext
   ```

Regenerate `01-schema.sql` after adding a migration:

```bash
dotnet ef migrations script --idempotent --project services/commerce/LittleNest.Commerce.DAL --startup-project services/commerce/LittleNest.Commerce.DAL --context LittleNestDbContext -o /tmp/schema-body.sql
```

Keep the header block of `01-schema.sql` (database creation, `USE`, `SET QUOTED_IDENTIFIER ON`) and replace the rest
with the generated body.

## Demo data (users, sellers, products, orders)

The SQL scripts deliberately insert **no** accounts, products or orders:

- Passwords must be hashed by the Identity service (ASP.NET Core `PasswordHasher`, PBKDF2). A hand-written hash is
  either a security hole or unusable.
- Sellers must go through the application and admin-approval flow.
- Product photos must go through the upload API, which checks the type and size and stores the files under random
  names.

Load the storefront catalog through the public API instead:

```bash
node scripts/seed-demo-catalog.mjs
```

It creates 6 approved sellers, the 58 products of the React catalog (LN-001 … LN-058) with their photos, age bands,
materials and small-parts flags, 2 reviewers, and the demo parent (2 child profiles). It is idempotent.

To throw away test data and start clean:

```bash
scripts/reset-demo.sh
```

That script stops the services, drops the DB, starts again and re-seeds. The test suites create extra sellers
("Pending …", "Live Shop …"), extra products and test orders, so run it after testing.

## Conventions

- **Currency:** Egyptian pound (EGP) everywhere: database, APIs, AI answers and UI. Prices are `decimal(10,2)`
  in EGP, shown as `EGP 1,299` (or `EGP 1,299.50`) in English and `1,299 جنيه` in Arabic AI answers. The demo
  catalog uses realistic Egyptian retail prices that fit each item: everyday clothes, rattles and stacking toys
  EGP 129–450, bigger sets, outfits and shoes EGP 450–950, larger gear (bathtub, play gym, high chair, crib, stroller)
  EGP 900–1,800. Shipping is EGP 50 per seller package (mock mode), free from EGP 1,000; WELCOME15 needs EGP 1,000.
- **Age bands** (months): Newborns 0–12, Toddlers 12–36, Preschool 36–60, Kids 72–108. Each storefront product has
  one band. `MinAgeMonths`/`MaxAgeMonths` on the product hold the exact range.
- **Status values are stored as strings and must match the C# enums exactly.** Any other value makes the API fail
  when it reads the row.

  | Column | Allowed values |
  |---|---|
  | `Orders.OrderStatus`, `SellerOrders.Status` | Pending, Confirmed, Processing, Shipped, Delivered, Cancelled, InTransit, PartiallyShipped, PartiallyDelivered |
  | `Payments.PaymentMethod` | CashOnDelivery, CreditCard, DebitCard, Wallet |
  | `Payments.PaymentStatus` | Pending, Paid, Failed, Refunded |
  | `Shipments.ShippingStatus` | Pending, Shipped, InTransit, Delivered, Returned, Cancelled |
  | `Sellers.ApprovalStatus` | Pending, Approved, Rejected |
  | `Users.Role` | Customer, Seller, Admin |
  | `ChildProfiles.Gender` | Male, Female |
  | `AIMessages.SenderType` | User, AI |
  | `ProductSuitabilityAssessments.SuitabilityStatus` | Suitable, PartiallySuitable, NotSuitable |
  | `ProductSafetyAssessments.SafetyStatus` | Safe, Caution, Unsafe |

- **Dates:** UTC (`getutcdate()`).
- **Constraint violations** (CHECK, FK, unique) return `409 Conflict` problem+json from the API, never a 500.

## CHECK constraints

| Constraint | Rule |
|---|---|
| `CK_AgeGroups_Age` | `MinAgeMonths >= 0 AND MaxAgeMonths >= MinAgeMonths` |
| `CK_Products_Price` | `Price >= 0` (the API also requires > 0) |
| `CK_Products_Stock` | `StockQuantity >= 0` |
| `CK_Products_Age` | `MaxAgeMonths >= MinAgeMonths` when both are set |
| `CK_ProductMaterials_Percentage` | `Percentage BETWEEN 0 AND 100` |
| `CK_CartItems_Quantity`, `CK_OrderItems_Quantity` | `Quantity > 0` |
| `CK_OrderItems_UnitPrice` | `UnitPrice >= 0` |
| `CK_Orders_TotalAmount`, `CK_SellerOrders_Subtotal`, `CK_Payments_Amount` | amount `>= 0` |
| `CK_Reviews_Rating` | `Rating BETWEEN 1 AND 5` |
| `CK_FabricAnalysis_Cotton` | `CottonPercentage BETWEEN 0 AND 100` |

They are defined in `LittleNestDbContext.Constraints.cs`.

## Reconciliation with the team's `SQLQuery1.sql`

The original script was compared table by table with the EF model, the seeders and the React catalog. It is **not**
shipped, because it contains placeholder password hashes. Its schema and rules were merged into the migrations and
scripts above.

**Kept as is (already identical):** all 31 tables and their columns and types, the 42 foreign keys, and the domain
design (multi-seller orders split into `SellerOrders`, per-product materials and age groups, AI and safety tables).

**Restored:** the 13 CHECK constraints were missing from the EF model. They were added as the
`AddDomainCheckConstraints` migration, with the same names.

**Changed or not carried over:**

| In `SQLQuery1.sql` | Problem | Now |
|---|---|---|
| `PasswordHash` values `'hash123'`, `'hash456'`, … | Not hashes: no security, and login with these accounts throws a 500 (invalid PBKDF2 format) | No accounts in SQL. Demo accounts are created through the Identity API with real hashes; passwords come from `.env` |
| `@test.com` emails and real-looking phone numbers | `test.com` is a real domain; looks like personal data | Demo accounts use `*.littlenest.local` |
| `PaymentMethod = 'Cash'` | Not an enum value: Identity cannot read the row | `CashOnDelivery` |
| `ShippingStatus = 'Preparing'` | Not an enum value | `Pending` |
| 5 overlapping age groups (Newborn 0–6, Infant 6–12, Toddler, Preschool, School Age 60–168) | The storefront filters by 4 bands | The 4 storefront bands. The old names are removed at start-up if no product uses them |
| 4 categories (Clothes, Toys, Shoes, Accessories) | The storefront has 8 | The 8 storefront categories |
| Materials Wood, Plush, Denim, Nylon, … | Not in the storefront's 24 materials | The 24 storefront materials |
| 10 products priced 220–650 EGP, one seller "Little Stars" | Not in the React catalog | The 58 catalog products at realistic EGP prices (129–1,799, the same range as the team's 220–650 sample), from 6 sellers |
| Images `/images/*.jpg` | Files do not exist | Real photos, uploaded through the API |
| Products linked to several age groups (e.g. blocks 24–84 months) | The storefront shows one band per product | One band per product |
| `USE LittleNestDB` with no `CREATE DATABASE`, no `__EFMigrationsHistory` | Fails on a new server; Commerce would then try to create the tables again and crash | `01-schema.sql` creates the DB and records the migrations |
| `GETDATE()` defaults | Server local time | `getutcdate()` |
| Order items joined on `Orders.TotalAmount` | Breaks when two orders have the same total | Orders are created through the API (`POST /orders`), which computes totals from current prices |
| No admin user | Admin area unusable | Admin seeded from `ADMIN_EMAIL`/`ADMIN_PASSWORD` in `.env` |
| Sample rows in AI conversations, recommendations, comparisons, fabric and suitability tables | Hand-written sample rows | Tables kept; the AI service (`services/ai`) writes them for signed-in users |
| AI status `NeedsReview` (team AI service) | Not a `SuitabilityStatus` value: Identity crashes reading the row | Only `Suitable`, `PartiallySuitable`, `NotSuitable` are written |

## Tables written by the AI service

| Table | Written when |
|---|---|
| `AIConversations`, `AIMessages` | a signed-in user chats with the assistant (`SenderType` User / AI) |
| `Recommendations`, `RecommendationProducts` | `POST /api/v1/ai/recommendations` |
| `ProductComparisons`, `ComparisonProducts` | a signed-in user compares products |
| `ProductSuitabilityAssessments` | `POST /api/v1/ai/suitability` with `save: true` |

Guests get the same answers, but nothing is stored. The AI service only reads the catalog (active products, with the
seller's small-parts declaration from `ProductSafetyAssessments`) and the caller's own child profiles.
