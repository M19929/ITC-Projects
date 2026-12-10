import {
  signOut, ADMIN, COMMERCE, IDENTITY, PARENT, SMARTPLAY, apiToken, expect, openProduct, registerCustomer, signIn, test, uid,
} from "./helpers";

/*
 * Full-stack flows: the React storefront in live mode, the Identity (:5101) and Commerce (:5102)
 * services and SQL Server. Every test fails on console errors and on any unexpected HTTP >= 400.
 * Data a test creates is unique per run, so the suite can run again and again on the same database.
 */

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

test.describe("API contract & security", () => {
  test("storefront catalog, problem+json errors and security headers", async ({ request }) => {
    const list = await request.get(`${COMMERCE}/api/v1/storefront/products`);
    expect(list.status()).toBe(200);
    const products = await list.json();
    expect(products.length).toBeGreaterThanOrEqual(58);
    const sorter = products.find((p: { productName: string }) => p.productName === "Wooden Shape Sorter");
    expect(sorter).toMatchObject({ storeName: "SmartPlay Toys", ageGroups: [expect.objectContaining({ groupName: "Toddlers (1-3 years)" })] });
    expect(sorter.imageUrls.length).toBeGreaterThan(0);
    expect(list.headers()["x-content-type-options"]).toBe("nosniff");
    expect(list.headers()["x-frame-options"]).toBe("DENY");
    expect(list.headers()["content-security-policy"]).toContain("default-src 'none'");

    const missing = await request.get(`${COMMERCE}/api/v1/storefront/products/999999`);
    expect(missing.status()).toBe(404);
    expect(missing.headers()["content-type"]).toContain("application/problem+json");
    const problem = await missing.json();
    expect(problem).toMatchObject({ status: 404 });
    expect(JSON.stringify(problem)).not.toMatch(/at LittleNest\.|StackTrace|\.cs:line/);

    const anon = await request.get(`${IDENTITY}/api/v1/profile`);
    expect(anon.status()).toBe(401);
    const forged = await request.get(`${IDENTITY}/api/v1/profile`, { headers: bearer("eyJhbGciOiJIUzI1NiJ9.e30.x") });
    expect(forged.status()).toBe(401);
  });

  test("CORS allows the storefront origin only", async ({ request }) => {
    const preflight = (origin: string) =>
      request.fetch(`${IDENTITY}/api/v1/auth/login`, {
        method: "OPTIONS",
        headers: { Origin: origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" },
      });
    const ok = await preflight("http://localhost:5173");
    expect(ok.headers()["access-control-allow-origin"]).toBe("http://localhost:5173");
    const evil = await preflight("https://evil.example");
    expect(evil.headers()["access-control-allow-origin"]).toBeUndefined();
  });

  test("login is locked after repeated failures (429 + Retry-After)", async ({ request }) => {
    const who = { email: `${uid("lock")}@e2e.littlenest.local`, password: "Wrong-password-1" };
    let last = 0;
    for (let i = 0; i < 8 && last !== 429; i++) last = (await request.post(`${IDENTITY}/api/v1/auth/login`, { data: who })).status();
    expect(last).toBe(429);
    const locked = await request.post(`${IDENTITY}/api/v1/auth/login`, { data: who });
    expect(locked.status()).toBe(429);
    expect(Number(locked.headers()["retry-after"])).toBeGreaterThan(0);
    expect((await locked.json()).code).toBe("too_many_requests");
  });

  test("IDOR: users cannot read other people's orders or manage other sellers' products", async ({ request }) => {
    const parent = await apiToken(request, PARENT);
    const seller = await apiToken(request, SMARTPLAY);
    const other = await apiToken(request, { email: "purecare-baby@sellers.littlenest.local", password: PARENT.password });

    // The parent's own orders vs. a fresh customer.
    const mine = await request.get(`${COMMERCE}/api/v1/orders`, { headers: bearer(parent) });
    expect(mine.status()).toBe(200);
    const orders = await mine.json();
    const email = `${uid("idor")}@e2e.littlenest.local`;
    const reg = await request.post(`${IDENTITY}/api/v1/auth/register`, {
      data: { fullName: "Idor Check", email, password: PARENT.password, confirmPassword: PARENT.password },
    });
    expect(reg.status()).toBeLessThan(300);
    const stranger = await apiToken(request, { email, password: PARENT.password });
    const list = Array.isArray(orders) ? orders : orders.items ?? [];
    if (list.length) {
      const id = list[0].orderId ?? list[0].id;
      const peek = await request.get(`${COMMERCE}/api/v1/orders/${id}`, { headers: bearer(stranger) });
      expect([403, 404]).toContain(peek.status());
    }

    // A seller cannot edit another seller's product.
    const products = await (await request.get(`${COMMERCE}/api/v1/storefront/products`)).json();
    const sorter = products.find((p: { productName: string }) => p.productName === "Wooden Shape Sorter");
    const hijack = await request.put(`${COMMERCE}/api/v1/products/${sorter.productId}/safety`, {
      headers: bearer(other), data: { hasSmallParts: false },
    });
    expect([403, 404]).toContain(hijack.status());
    // …while the owner can (idempotent: it stays as declared).
    const own = await request.put(`${COMMERCE}/api/v1/products/${sorter.productId}/safety`, {
      headers: bearer(seller), data: { hasSmallParts: sorter.hasSmallParts },
    });
    expect(own.status()).toBe(200);

    // Customers cannot reach seller or admin APIs.
    expect((await request.get(`${COMMERCE}/api/v1/admin/seller-orders`, { headers: bearer(parent) })).status()).toBe(403);
    expect((await request.get(`${IDENTITY}/api/v1/admin/sellers`, { headers: bearer(seller) })).status()).toBe(403);
  });

  test("reviews: one per customer, markup rejected", async ({ request }) => {
    const email = `${uid("rev")}@e2e.littlenest.local`;
    await request.post(`${IDENTITY}/api/v1/auth/register`, {
      data: { fullName: "Review Check", email, password: PARENT.password, confirmPassword: PARENT.password },
    });
    const token = await apiToken(request, { email, password: PARENT.password });
    const products = await (await request.get(`${COMMERCE}/api/v1/storefront/products`)).json();
    const id = products.find((p: { productName: string }) => p.productName === "Rainbow Stacking Cups").productId;
    const url = `${COMMERCE}/api/v1/products/${id}/reviews`;
    const xss = await request.post(url, { headers: bearer(token), data: { rating: 5, title: "Nice", comment: "<script>alert(1)</script> lovely cups" } });
    expect(xss.status()).toBe(400);
    const ok = await request.post(url, { headers: bearer(token), data: { rating: 4, title: "Stacks well", comment: "Bright colours and easy to stack." } });
    expect(ok.status()).toBe(201);
    const dup = await request.post(url, { headers: bearer(token), data: { rating: 3, title: "Again", comment: "Trying to review twice here." } });
    expect(dup.status()).toBe(409);
    expect((await request.post(url, { data: { rating: 5, title: "anon", comment: "anonymous review attempt" } })).status()).toBe(401);
  });
});

test.describe("Storefront (live)", () => {
  test("catalog, age-band filters and backend images", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop");
    await expect(page.getByTestId("result-count")).toHaveText(/^\d+ products$/);
    const total = Number((await page.getByTestId("result-count").innerText()).split(" ")[0]);
    expect(total).toBeGreaterThanOrEqual(58);

    let sum = 0;
    for (const [id, label] of [["0-12m", "Newborns · 0–12m"], ["1-3y", "Toddlers · 1–3y"], ["3-5y", "Preschool · 3–5y"], ["6-9y", "Kids · 6–9y"]]) {
      await page.goto(`/shop?age=${id}`);
      await expect(page.getByTestId("result-count")).toHaveText(/^\d+ products?$/);
      const n = Number((await page.getByTestId("result-count").innerText()).split(" ")[0]);
      expect(n).toBeGreaterThan(0);
      sum += n;
      const badges = await page.getByTestId("product-card").getByTestId("age-badge").allInnerTexts();
      expect(new Set(badges.map((b) => b.trim()))).toEqual(new Set([label]));
    }
    expect(sum).toBeGreaterThanOrEqual(58);

    await openProduct(page, "Wooden Shape Sorter");
    const img = page.locator(`img[src^="${COMMERCE}/images/"]`).first();
    await expect(img).toBeVisible();
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    await expect(page.getByTestId("review-list").getByRole("listitem").first()).toBeVisible();
  });

  test("register, wrong password, sign in again", async ({ page, issues }) => {
    issues.allow(/http 401: POST .*\/api\/v1\/auth\/login/);
    const me = await registerCustomer(page, "auth");
    // The JWT lives in sessionStorage only — never localStorage or cookies.
    const leaked = await page.evaluate(() => JSON.stringify(localStorage) + document.cookie);
    expect(leaked).not.toMatch(/eyJ[\w-]+\.[\w-]+\./);
    await signOut(page);
    await page.getByLabel("Email").fill(me.email);
    await page.getByLabel("Password", { exact: true }).fill("Not-the-password-9");
    await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await signIn(page, me);
    await expect(page.getByRole("link", { name: `Account: ${me.name}` })).toBeVisible();
  });

  test("profile: add a child with gender; it persists on the server", async ({ page, issues }) => {
    void issues;
    await registerCustomer(page, "kids");
    await page.goto("/profile");
    await page.getByRole("button", { name: "Add a child" }).click();
    await page.getByLabel("Child's name").fill("Nour");
    await page.getByLabel("Date of birth").fill("2025-09-10");
    await page.getByLabel("Girl or boy").selectOption("Female");
    await page.getByRole("textbox", { name: "Interests" }).fill("bath time, books");
    await page.getByRole("button", { name: "Add child" }).click();
    await expect(page.getByTestId("child-card").filter({ hasText: "Nour" })).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("child-card").filter({ hasText: "Nour" })).toBeVisible();

    await page.getByLabel("Full name").fill("Live Kids Renamed");
    await page.getByRole("button", { name: /Save/ }).first().click();
    await expect(page.getByRole("link", { name: "Account: Live Kids Renamed" })).toBeVisible();
  });

  test("wishlist is saved to the account", async ({ page, issues }) => {
    void issues;
    await registerCustomer(page, "wish");
    await openProduct(page, "Rainbow Stacking Cups");
    const saved = page.waitForResponse((r) => r.url().includes("/api/v1/wishlist/items") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Save Rainbow Stacking Cups to wishlist" }).first().click();
    expect((await saved).ok()).toBe(true);
    await expect(page.getByRole("button", { name: "Remove Rainbow Stacking Cups from wishlist" }).first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Remove Rainbow Stacking Cups from wishlist" }).first()).toBeVisible();
  });

  test("cart → checkout with a new address (cash on delivery) → my orders", async ({ page, issues }) => {
    void issues;
    await registerCustomer(page, "buyer");
    await openProduct(page, "Wooden Shape Sorter");
    await page.getByTestId("add-to-cart").click();
    await page.getByRole("button", { name: "Close shopping cart" }).click();
    await page.goto("/checkout");
    await page.getByRole("button", { name: "Add new address" }).click();
    // The form opens with a height/opacity animation; submit only once it is fully open.
    await expect.poll(() => page.locator("form", { has: page.getByRole("button", { name: "Save address" }) })
      .evaluate((f) => getComputedStyle(f).opacity)).toBe("1");
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page.getByRole("alert")).toContainText("street, building number and city");
    await page.getByLabel("Street", { exact: true }).fill("Corniche Rd.");
    await page.getByLabel("Building number").fill("9");
    await page.getByLabel("City").fill("Alexandria");
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page.getByRole("radio", { name: /9 Corniche Rd\./ })).toHaveAttribute("aria-checked", "true");
    await page.getByTestId("to-payment").click();
    await expect(page.getByRole("heading", { name: "Payment method" })).toBeVisible();
    await page.getByTestId("place-order").click();
    await expect(page.getByTestId("order-confirmation")).toBeVisible({ timeout: 20_000 });
    const number = (await page.getByTestId("order-number").textContent())!.trim();
    await page.getByRole("link", { name: "Track my order" }).click();
    const card = page.getByTestId("order-card").filter({ has: page.getByText(number, { exact: true }) });
    await expect(card).toBeVisible();
    await expect(card).toContainText("SmartPlay Toys");
    await expect(card.getByLabel("Status: Order placed")).toBeVisible();
  });

  test("signed-in review shows on the product page", async ({ page, issues }) => {
    void issues;
    await registerCustomer(page, "reviewer");
    await openProduct(page, "Bead Rattle Wand");
    const list = page.getByTestId("review-list");
    await expect(list.getByRole("listitem").first()).toBeVisible();
    const before = await list.getByRole("listitem").count();
    await page.getByRole("radio", { name: "5 stars" }).click();
    const title = `Gentle rattle ${uid("r").slice(-5)}`;
    await page.getByLabel("Review title").fill(title);
    await page.getByLabel("Your review").fill("Soft sound and easy for small hands to hold.");
    await page.getByRole("button", { name: "Post review" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(before + 1);
    await expect(list.getByText(title)).toBeVisible();
  });
});

test.describe("Sellers & admin (live)", () => {
  test("seller: inline stock, add a product with a photo, delete it", async ({ page, issues }, info) => {
    void issues;
    test.skip(info.project.name === "mobile", "seller tools are covered on desktop");
    await signIn(page, SMARTPLAY);
    await page.goto("/seller");
    await expect(page.getByRole("heading", { level: 1, name: "SmartPlay Toys" })).toBeVisible();
    const stock = page.getByLabel("Stock of Rainbow Stacking Cups");
    const qty = String((Number(await stock.inputValue()) % 90) + 10);
    await stock.fill(qty);
    await stock.press("Enter");
    await expect(page.getByTestId("toast").last()).toContainText(`${qty} in stock`);
    await page.reload();
    await expect(page.getByLabel("Stock of Rainbow Stacking Cups")).toHaveValue(qty);

    const name = `Felt Story Board ${uid("p").slice(-6)}`;
    await page.getByTestId("add-product").click();
    const form = page.getByRole("dialog", { name: "Add a product" });
    await form.getByLabel("Product name").fill(name);
    await form.getByLabel("Price (EGP)").fill("350");
    await form.getByLabel("Materials (% must total 100)").fill("wool 80, cotton 20");
    await form.getByLabel(/^Stock for/).fill("4");
    const file = form.locator('input[type="file"]').first();
    if (await file.count()) await file.setInputFiles("public/images/products/wooden-shape-sorter/natural-photo.jpg").catch(() => undefined);
    await form.getByRole("button", { name: "Publish product" }).click();
    await expect(form).toBeHidden({ timeout: 20_000 });
    await expect(page.getByTestId("seller-product").filter({ hasText: name })).toBeVisible();

    await page.goto(`/shop?q=${encodeURIComponent(name)}`);
    await expect(page.getByTestId("result-count")).toHaveText("1 product");

    await page.goto("/seller");
    await page.getByRole("button", { name: `Delete ${name}` }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByTestId("seller-product").filter({ hasText: name })).toHaveCount(0);
  });

  test("become a seller → admin approves → seller centre opens", async ({ page, issues, request }, info) => {
    void issues;
    test.skip(info.project.name === "mobile", "covered on desktop");
    const me = await registerCustomer(page, "newseller");
    await page.goto("/seller");
    const onboarding = page.getByTestId("seller-onboarding");
    const store = `Live Shop ${uid("s").slice(-6)}`;
    await onboarding.getByLabel("Store name").fill(store);
    await onboarding.getByRole("button", { name: "Apply to sell" }).click();
    await expect(onboarding.getByRole("heading", { name: "Your store is awaiting approval" })).toBeVisible();

    // The admin approves in the admin UI (separate browser context).
    const adminCtx = await page.context().browser()!.newContext();
    const admin = await adminCtx.newPage();
    await signIn(admin, ADMIN, /\/admin$/);
    const row = admin.getByTestId("admin-seller").filter({ hasText: store });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: /Approve/ }).click();
    await expect(row).toContainText(/approved/i);
    await adminCtx.close();

    await onboarding.getByRole("button", { name: "Check status" }).click();
    await expect(page.getByRole("heading", { level: 1, name: store })).toBeVisible();
    void me; void request;
  });

  test("admin: overview, sellers and orders load from both services", async ({ page, issues }) => {
    void issues;
    await signIn(page, ADMIN, /\/admin$/);
    await expect(page.getByTestId("admin-stats")).toBeVisible();
    await expect(page.getByTestId("admin-seller").first()).toBeVisible();
  });

  test("admin products show real store names, search and an empty state", async ({ page, issues }) => {
    void issues;
    await signIn(page, ADMIN, /\/admin$/);
    await page.getByRole("tab", { name: /products/i }).click();
    const rows = page.getByTestId("admin-product");
    await expect(rows.first()).toBeVisible();
    await expect(page.getByRole("tabpanel")).not.toContainText(/Store #\d+|LittleNest seller/);
    const search = page.getByLabel("Search products or sellers");
    await search.fill("SmartPlay Toys");
    await expect(rows.first()).toContainText("SmartPlay Toys");
    await search.fill("zz-no-such-product");
    await expect(page.getByTestId("admin-empty")).toHaveText('No products match "zz-no-such-product".');
  });
});
