#!/usr/bin/env node
/**
 * Loads the LittleNest demo data into the REAL backends through their public API (no SQL):
 *   - 6 seller accounts, each applying for a store that the admin approves
 *   - the 58-product storefront catalog with photos, materials, age band and small-parts declaration
 *   - two reviewer accounts with 2 reviews per product
 *   - a demo parent (2 children + an address) for trying the shop
 *
 * Idempotent: existing accounts are signed in, existing SKUs are skipped. Safe to run again.
 * Requires both services running (scripts/dev-up.sh) and in the repository-root .env:
 *   LITTLENEST_ADMIN_EMAIL / LITTLENEST_ADMIN_PASSWORD   (the seeded admin)
 *   LITTLENEST_DEMO_PASSWORD                             (password given to every demo account, >= 8 chars)
 *
 * Usage: node scripts/seed-demo-catalog.mjs
 */
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// ── configuration (.env, real environment wins) ─────────────────────────────
function readEnv() {
  const file = process.env.LITTLENEST_ENV_FILE ?? join(ROOT, ".env");
  const values = {};
  if (existsSync(file)) {
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m) values[m[1]] = m[2].replace(/\s+#.*$/, "").trim();
    }
  }
  return (key, fallback) => process.env[key] ?? values[key] ?? fallback;
}
const env = readEnv();
const IDENTITY = env("LITTLENEST_IDENTITY_BASE_URL", "http://localhost:5101").replace(/\/$/, "");
const COMMERCE = env("LITTLENEST_COMMERCE_BASE_URL", "http://localhost:5102").replace(/\/$/, "");
const ADMIN_EMAIL = env("LITTLENEST_ADMIN_EMAIL");
const ADMIN_PASSWORD = env("LITTLENEST_ADMIN_PASSWORD");
const DEMO_PASSWORD = env("LITTLENEST_DEMO_PASSWORD");

function fail(message) {
  console.error(`seed-demo-catalog: ${message}`);
  process.exit(1);
}
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) fail("LITTLENEST_ADMIN_EMAIL and LITTLENEST_ADMIN_PASSWORD must be set (see .env.example).");
if (!DEMO_PASSWORD || DEMO_PASSWORD.length < 8 || DEMO_PASSWORD.includes("CHANGE_ME")) fail("Set LITTLENEST_DEMO_PASSWORD (>= 8 characters, not the CHANGE_ME placeholder) in .env.");

const catalog = JSON.parse(readFileSync(join(ROOT, "scripts/seed/demo-catalog.json"), "utf8"));

// ── tiny API client ─────────────────────────────────────────────────────────
async function api(base, path, { method = "GET", token, body, form } = {}) {
  const headers = { Accept: "application/json", "X-Correlation-ID": "seed-demo-catalog" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${base}${path}`, { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  return { status: res.status, data };
}
const ok = (r, what) => {
  if (r.status >= 400) fail(`${what} failed: HTTP ${r.status} ${r.data?.code ?? ""} ${r.data?.detail ?? r.data?.title ?? ""}`);
  return r.data;
};

/** Registers the account, or signs in when it already exists. Returns the access token. */
async function account(email, fullName, phone = "01000000000") {
  const reg = await api(IDENTITY, "/api/v1/auth/register", { method: "POST", body: { fullName, email, password: DEMO_PASSWORD, phone } });
  if (reg.status === 201) return reg.data.accessToken;
  if (reg.status !== 409) ok(reg, `register ${email}`);
  return ok(await api(IDENTITY, "/api/v1/auth/login", { method: "POST", body: { email, password: DEMO_PASSWORD } }), `login ${email}`).accessToken;
}

// ── material names in the storefront data → the backend's reference materials ──
const MATERIAL_RULES = [
  [/organic cotton/i, "Organic Cotton"], [/recycled .*polyester/i, "Recycled Polyester"], [/cotton/i, "Cotton"],
  [/polyester/i, "Polyester"], [/elastane/i, "Elastane"], [/acrylic/i, "Acrylic"], [/leather/i, "Leather"],
  [/natural rubber/i, "Natural Rubber"], [/rubber/i, "Rubber"], [/silicone/i, "Silicone"], [/borosilicate|glass tools/i, "Borosilicate Glass"],
  [/plastic|tritan|polypropylene|abs|pvc/i, "BPA-free Plastic"], [/beech/i, "Beech Wood"], [/wood|pine|walnut/i, "Solid Wood"],
  [/alumin/i, "Aluminium"], [/foam/i, "Foam"], [/mesh/i, "Mesh"], [/paper|card/i, "Paper & Card"], [/wax/i, "Wax"],
  [/plant|preservative|bristle|pla\b/i, "Plant-based"], [/electronic|magnet/i, "Electronics"], [/wool/i, "Wool"], [/bamboo/i, "Bamboo"], [/linen/i, "Linen"],
];
const canonicalMaterial = (name) => MATERIAL_RULES.find(([re]) => re.test(name))?.[1];

const AGE_BAND_NAMES = { "0-12m": "Newborns (0-12 months)", "1-3y": "Toddlers (1-3 years)", "3-5y": "Preschool (3-5 years)", "6-9y": "Kids (6-9 years)" };
const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

// ── run ─────────────────────────────────────────────────────────────────────
const t0 = Date.now();
console.log(`Seeding demo data into ${IDENTITY} and ${COMMERCE}`);
for (const [name, base] of [["Identity", IDENTITY], ["Commerce", COMMERCE]]) {
  const r = await fetch(`${base}/health/ready`).catch(() => null);
  if (!r?.ok) fail(`${name} is not ready at ${base} (start it with scripts/dev-up.sh).`);
}

const admin = ok(await api(IDENTITY, "/api/v1/auth/login", { method: "POST", body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } }), "admin login").accessToken;

// Sellers: register → apply → admin approves.
const sellerIds = {};
for (const s of catalog.sellers) {
  const token = await account(`${s.key}@sellers.littlenest.local`, `${s.storeName} Owner`);
  let seller = await api(IDENTITY, "/api/v1/seller", { token });
  if (seller.status === 404 || seller.data?.approvalStatus === "Rejected") {
    seller = { data: ok(await api(IDENTITY, "/api/v1/seller/application", { method: "POST", token, body: { storeName: s.storeName, storeDescription: s.description } }), `apply ${s.storeName}`) };
  } else ok(seller, `seller ${s.storeName}`);
  if (seller.data.approvalStatus === "Pending") ok(await api(IDENTITY, `/api/v1/admin/sellers/${seller.data.sellerId}/approve`, { method: "POST", token: admin }), `approve ${s.storeName}`);
  sellerIds[s.key] = seller.data.sellerId;
}
console.log(`  ${catalog.sellers.length} sellers approved`);

const categories = Object.fromEntries(ok(await api(COMMERCE, "/api/v1/categories"), "categories").map((c) => [c.categoryName, c.categoryId]));
const materials = Object.fromEntries(ok(await api(COMMERCE, "/api/v1/materials"), "materials").map((m) => [m.materialName, m.materialId]));
const ageGroups = Object.fromEntries(ok(await api(COMMERCE, "/api/v1/age-groups"), "age groups").map((g) => [g.groupName, g.ageGroupId]));
for (const name of Object.values(AGE_BAND_NAMES)) if (!ageGroups[name]) fail(`age group "${name}" is missing: restart Commerce so ReferenceDataSeeder runs.`);

const reviewers = [await account("mona@reviewers.littlenest.local", "Mona Ahmed"), await account("omar@reviewers.littlenest.local", "Omar Said")];

let created = 0;
let skipped = 0;
for (const p of catalog.products) {
  const categoryId = categories[p.category];
  if (!categoryId) fail(`category "${p.category}" is missing in Commerce.`);
  const res = await api(COMMERCE, "/api/v1/products", {
    method: "POST",
    token: admin,
    body: { productName: p.name, description: p.description, price: p.price, stockQuantity: p.stock, sku: p.sku, minAgeMonths: p.minAgeMonths, maxAgeMonths: p.maxAgeMonths, categoryId, sellerId: sellerIds[p.seller] },
  });
  if (res.status === 409) {
    skipped++;
    continue;
  }
  const productId = ok(res, `create ${p.sku}`).productId;

  for (const [i, path] of p.images.entries()) {
    const file = join(ROOT, path);
    const form = new FormData();
    form.append("file", new Blob([readFileSync(file)], { type: MIME[extname(file).toLowerCase()] ?? "image/jpeg" }), file.split("/").pop());
    form.append("isPrimary", i === 0 ? "true" : "false");
    ok(await api(COMMERCE, `/api/v1/products/${productId}/images`, { method: "POST", token: admin, form }), `image ${p.sku}`);
  }

  const merged = new Map();
  for (const m of p.materials) {
    const name = canonicalMaterial(m.name);
    if (name && materials[name]) merged.set(materials[name], Math.min(100, (merged.get(materials[name]) ?? 0) + m.percent));
  }
  let total = 0;
  const list = [...merged].map(([materialId, percentage]) => {
    const pct = Math.max(0, Math.min(percentage, 100 - total));
    total += pct;
    return { materialId, percentage: pct };
  }).filter((m) => m.percentage > 0);
  ok(await api(COMMERCE, `/api/v1/products/${productId}/materials`, { method: "PUT", token: admin, body: { materials: list } }), `materials ${p.sku}`);
  ok(await api(COMMERCE, `/api/v1/products/${productId}/age-groups`, { method: "PUT", token: admin, body: { ageGroupIds: [ageGroups[AGE_BAND_NAMES[p.ageBand]]] } }), `age group ${p.sku}`);
  ok(await api(COMMERCE, `/api/v1/products/${productId}/safety`, { method: "PUT", token: admin, body: { hasSmallParts: p.hasSmallParts } }), `safety ${p.sku}`);

  for (const [i, r] of p.reviews.slice(0, reviewers.length).entries()) {
    const rr = await api(COMMERCE, `/api/v1/products/${productId}/reviews`, { method: "POST", token: reviewers[i], body: { rating: r.rating, title: r.title, comment: r.comment } });
    if (rr.status !== 409) ok(rr, `review ${p.sku}`);
  }
  created++;
  process.stdout.write(`\r  products: ${created} created, ${skipped} already there`);
}
console.log(`\r  products: ${created} created, ${skipped} already there        `);

// Products that already existed keep their data, except the price: bring it in line with the catalog
// (prices are Egyptian pounds; older databases were seeded in USD).
if (skipped) {
  const wanted = new Map(catalog.products.map((p) => [p.sku, p.price]));
  let repriced = 0;
  for (const sellerId of new Set(Object.values(sellerIds))) {
    const mine = ok(await api(COMMERCE, `/api/v1/seller/products?sellerId=${sellerId}`, { token: admin }), "seller products");
    for (const cur of mine) {
      const price = wanted.get(cur.sku);
      if (price === undefined || Number(cur.price) === price) continue;
      ok(await api(COMMERCE, `/api/v1/products/${cur.productId}`, {
        method: "PUT",
        token: admin,
        body: { productName: cur.productName, description: cur.description, price, stockQuantity: cur.stockQuantity, sku: cur.sku, isActive: cur.isActive, minAgeMonths: cur.minAgeMonths, maxAgeMonths: cur.maxAgeMonths, categoryId: cur.categoryId },
      }), `price ${cur.sku}`);
      repriced++;
    }
  }
  if (repriced) console.log(`  prices: ${repriced} updated to EGP`);
}

// Demo parent with two children and a delivery address (only added once).
const parent = await account("parent@littlenest.local", "Demo Parent", "01001234567");
const kids = ok(await api(IDENTITY, "/api/v1/children", { token: parent }), "children");
const monthsAgo = (m) => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - m);
  return d.toISOString().slice(0, 10);
};
if (!kids.some((k) => k.childName === "Lina")) ok(await api(IDENTITY, "/api/v1/children", { method: "POST", token: parent, body: { childName: "Lina", dateOfBirth: monthsAgo(18), gender: "Female", interests: "stacking, music, bath time" } }), "child Lina");
if (!kids.some((k) => k.childName === "Yassin")) ok(await api(IDENTITY, "/api/v1/children", { method: "POST", token: parent, body: { childName: "Yassin", dateOfBirth: monthsAgo(76), gender: "Male", interests: "science, puzzles, trains" } }), "child Yassin");
const addresses = ok(await api(IDENTITY, "/api/v1/addresses", { token: parent }), "addresses");
if (addresses.length === 0) ok(await api(IDENTITY, "/api/v1/addresses", { method: "POST", token: parent, body: { city: "Cairo", street: "26th of July St", buildingNumber: "14", apartmentNumber: "5", postalCode: "11511" } }), "address");

console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)} s. Demo accounts (password = LITTLENEST_DEMO_PASSWORD):`);
console.log("  parent@littlenest.local                     shopper with 2 children and an address");
console.log("  smartplay-toys@sellers.littlenest.local     approved seller (also the other <store>@sellers.littlenest.local)");
console.log(`  ${ADMIN_EMAIL}  admin`);
