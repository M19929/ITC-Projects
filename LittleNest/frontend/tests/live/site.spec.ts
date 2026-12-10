import type { Page } from "@playwright/test";
import {
  ADMIN, SMARTPLAY, egp, expect, expectImagesLoaded, expectNoHorizontalOverflow, openProduct, registerCustomer, signIn, test,
} from "./helpers";

/*
 * Whole-site coverage on the real stack, per role: visitor (home, navigation, search, filters, product
 * page, cart drawer, mobile layout), parent (cart maths, checkout totals, orders), seller (store profile,
 * price change visible in the shop, order status reaching the customer) and admin (tabs, moderation).
 * Every test also fails on console errors, page errors and unexpected HTTP errors (the `issues` fixture).
 */

const prices = (page: Page) =>
  page.getByTestId("product-card").evaluateAll((cards) => cards.map((c) => c.textContent ?? ""));

test.describe("Visitor (live)", () => {
  test("home: edge-to-edge hero video, sections, EGP prices, no stray overflow", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    const video = page.getByTestId("hero-video");
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
    const box = (await video.boundingBox())!;
    // The video spans the full viewport width with no side margins.
    const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(box.x).toBeLessThanOrEqual(1);
    expect(box.width).toBeGreaterThanOrEqual(viewportWidth - 1);
    const hero = (await page.getByRole("region", { name: "LittleNest brand video" }).boundingBox())!;
    const h1 = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    expect(h1.y).toBeGreaterThanOrEqual(hero.y + hero.height - 1);
    await expect(page.getByRole("heading", { name: "Shop by age" })).toBeVisible();
    const showcase = page.getByTestId("home-showcase");
    await showcase.scrollIntoViewIfNeeded();
    await expect(showcase.getByTestId("product-card")).toHaveCount(8); // the curated picks resolve on the live catalog
    const cards = await prices(page);
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      expect(c).toMatch(/EGP [\d,]+/);
      expect(c).not.toContain("$");
    }
    await expectNoHorizontalOverflow(page);
  });

  test("menu drawer and header search reach the catalog", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Main menu" });
    await expect(menu).toBeVisible();
    await menu.getByRole("navigation", { name: "Main", exact: true }).getByRole("link", { name: "Shop catalog" }).click();
    await expect(page).toHaveURL(/\/shop$/);
    await expect(menu).toBeHidden();

    await page.getByRole("button", { name: "Search" }).click();
    await page.getByLabel("Search products").fill("stacking");
    await expect(page).toHaveURL(/\/shop\?q=stacking/);
    await expect(page.getByTestId("product-card").filter({ hasText: "Rainbow Stacking Cups" })).toBeVisible();
    await page.getByLabel("Search products").fill("zzzz-nothing-here");
    await expect(page.getByText("No products match")).toBeVisible();
  });

  test("filters: category, price cap in EGP, small parts, sort by price", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop?category=shoes");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Shoes");
    await expect(page.getByTestId("result-count")).toHaveText(/^\d+ products?$/);

    await page.goto("/shop?max=300");
    await expect(page.getByRole("button", { name: "Remove filter ≤ EGP 300" })).toBeVisible();
    await expect(page.getByTestId("product-card").first()).toBeVisible();
    const capped = await prices(page);
    expect(capped.length).toBeGreaterThan(0);
    for (const c of capped) expect(egp(c)).toBeLessThanOrEqual(300);

    await page.goto("/shop?noSmallParts=true&sort=price-asc");
    await expect(page.getByTestId("small-parts-badge")).toHaveCount(0);
    await expect.poll(async () => {
      const p = (await prices(page)).map(egp);
      return p.length > 1 && p.every((v, i) => i === 0 || p[i - 1] <= v);
    }).toBe(true);
  });

  test("product page: gallery, materials, safety, reviews, quantity → cart drawer in EGP", async ({ page, issues }) => {
    void issues;
    await openProduct(page, "Rainbow Stacking Cups");
    await expect(page.locator("main")).toContainText("EGP 199");
    await expect(page.getByTestId("product-highlights")).toBeVisible();
    await expect(page.locator("main")).toContainText(/Materials|materials/);
    await expect(page.getByTestId("review-list").getByRole("listitem").first()).toBeVisible();
    await expectImagesLoaded(page);
    await page.getByRole("button", { name: /^Increase quantity of / }).first().click();
    await page.getByTestId("add-to-cart").click();
    const drawer = page.getByRole("dialog", { name: "Shopping cart" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId("line-total").first()).toHaveText("EGP 398");
    await expect(page.getByTestId("cart-count")).toHaveText("2");
    await drawer.getByRole("button", { name: "Close shopping cart" }).click();
    await expect(drawer).toBeHidden();
    await expectNoHorizontalOverflow(page);
  });

  test("guests are asked to sign in for account pages", async ({ page, issues }) => {
    void issues;
    for (const path of ["/profile", "/orders", "/seller", "/admin"]) {
      await page.goto(path);
      await expect(page.getByTestId("role-gate").or(page.getByRole("heading", { name: "Welcome back" }))).toBeVisible();
    }
  });
});

test.describe("Parent (live)", () => {
  test("cart maths, checkout totals and the order card are all in EGP", async ({ page, issues }) => {
    void issues;
    await registerCustomer(page, "egp");
    await openProduct(page, "Chunky Crayon Set (12)");
    await page.getByTestId("add-to-cart").click();
    await page.getByRole("button", { name: "Close shopping cart" }).click();
    await openProduct(page, "Kids Baseball Cap");
    await page.getByTestId("add-to-cart").click();
    await page.getByRole("button", { name: "Close shopping cart" }).click();

    await page.goto("/cart");
    await expect(page.getByTestId("cart-line")).toHaveCount(2);
    const lines = (await page.getByTestId("line-total").allInnerTexts()).map(egp);
    expect(lines.sort((a, b) => a - b)).toEqual([129, 179]);
    const subtotal = egp(await page.getByTestId("summary-subtotal").innerText());
    expect(subtotal).toBe(308);
    const total = egp(await page.getByTestId("summary-total").innerText());
    expect(total).toBeGreaterThanOrEqual(subtotal);

    await page.goto("/checkout");
    await page.getByRole("button", { name: "Add new address" }).click();
    // The form opens with a height/opacity animation; submit only once it is fully open.
    await expect.poll(() => page.locator("form", { has: page.getByRole("button", { name: "Save address" }) })
      .evaluate((f) => getComputedStyle(f).opacity)).toBe("1");
    await page.getByLabel("Street", { exact: true }).fill("Tahrir St.");
    await page.getByLabel("Building number").fill("12");
    await page.getByLabel("City").fill("Cairo");
    await page.getByRole("button", { name: "Save address" }).click();
    await page.getByTestId("to-payment").click();
    await expect(page.getByTestId("summary-total")).toHaveText(new RegExp(`^EGP ${total.toLocaleString("en-US")}`));
    await page.getByTestId("place-order").click();
    await expect(page.getByTestId("order-confirmation")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("order-confirmation")).not.toContainText("$");
    await page.getByRole("link", { name: "Track my order" }).click();
    await expect(page.getByTestId("order-card").first()).toContainText("EGP");
  });
});

test.describe("Seller & admin (live)", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name === "mobile", "dashboards are covered on desktop"));

  test("seller: price change in EGP shows in the shop; store profile saves", async ({ page, issues }) => {
    void issues;
    await signIn(page, SMARTPLAY);
    await page.goto("/seller");
    const price = page.getByLabel("Price of Wooden Burr Puzzle");
    const before = Number(await price.inputValue());
    const next = before === 249 ? 279 : 249;
    await price.fill(String(next));
    await price.press("Enter");
    await expect(page.getByTestId("toast").last()).toContainText("EGP");
    await openProduct(page, "Wooden Burr Puzzle");
    await expect(page.locator("main")).toContainText(`EGP ${next}`);

    await page.goto("/seller");
    await page.getByLabel("Price of Wooden Burr Puzzle").fill("249");
    await page.getByLabel("Price of Wooden Burr Puzzle").press("Enter");
    if (next !== 249) await expect(page.getByTestId("toast").last()).toContainText("EGP 249");

    const about = page.getByLabel("About your store");
    const text = `Wooden toys and puzzles for curious minds. ${Date.now() % 1000}`;
    await about.fill(text);
    await page.getByRole("button", { name: "Save store" }).click();
    await expect(page.getByTestId("toast").last()).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("About your store")).toHaveValue(text);
    await page.goto("/seller/orders");
    await expect(page.getByTestId("seller-stats")).toContainText("EGP");
    await expect(page.getByTestId("sales-chart")).toBeVisible();
  });

  test("seller ships an order → the customer sees it on their timeline", async ({ page, issues }) => {
    void issues;
    await registerCustomer(page, "ship");
    await openProduct(page, "Textured Sensory Ball");
    await page.getByTestId("add-to-cart").click();
    await page.getByRole("button", { name: "Close shopping cart" }).click();
    await page.goto("/checkout");
    await page.getByRole("button", { name: "Add new address" }).click();
    // The form opens with a height/opacity animation; submit only once it is fully open.
    await expect.poll(() => page.locator("form", { has: page.getByRole("button", { name: "Save address" }) })
      .evaluate((f) => getComputedStyle(f).opacity)).toBe("1");
    await page.getByLabel("Street", { exact: true }).fill("Nile St.");
    await page.getByLabel("Building number").fill("3");
    await page.getByLabel("City").fill("Giza");
    await page.getByRole("button", { name: "Save address" }).click();
    await page.getByTestId("to-payment").click();
    await page.getByTestId("place-order").click();
    const number = (await page.getByTestId("order-number").textContent())!.trim();

    const ctx = await page.context().browser()!.newContext();
    const seller = await ctx.newPage();
    await signIn(seller, SMARTPLAY);
    await seller.goto("/seller/orders");
    const row = seller.getByTestId("order-row").filter({ hasText: number });
    await expect(row).toBeVisible();
    await expect(row).toContainText("EGP 159");
    await row.getByRole("combobox").selectOption({ label: "Shipped" });
    await expect(seller.getByTestId("toast").last()).toContainText("Shipped");
    await ctx.close();

    await page.goto("/orders");
    const card = page.getByTestId("order-card").filter({ has: page.getByText(number, { exact: true }) });
    await expect(card.getByLabel("Status: Shipped")).toBeVisible();
  });

  test("admin: overview in EGP, categories, orders, remove and restore a product", async ({ page, issues }) => {
    void issues;
    await signIn(page, ADMIN, /\/admin$/);
    await expect(page.getByTestId("admin-stats")).toBeVisible();
    await expect(page.locator("main")).not.toContainText("$");

    await page.getByRole("tab", { name: "Categories" }).click();
    await expect(page.getByRole("link", { name: /Strollers & Travel/ })).toBeVisible();
    await page.getByRole("tab", { name: "Orders" }).click();
    // Orders from other tests may not exist yet on a fresh database: either rows in EGP or the empty state.
    await expect(page.getByTestId("order-row").first().or(page.getByTestId("admin-empty"))).toBeVisible();
    if (await page.getByTestId("order-row").count()) await expect(page.getByTestId("order-row").first()).toContainText("EGP");

    await page.getByRole("tab", { name: "Products" }).click();
    await page.getByLabel("Search products or sellers").fill("Wide-Brim Straw Sun Hat");
    await page.getByRole("button", { name: "Remove Wide-Brim Straw Sun Hat" }).click();
    await expect(page.getByTestId("admin-product").first()).toContainText("Removed");
    const shop = await page.context().newPage();
    await shop.goto("/shop?q=Wide-Brim%20Straw%20Sun%20Hat");
    await expect(shop.getByText("No products match")).toBeVisible();
    await page.getByRole("button", { name: "Restore Wide-Brim Straw Sun Hat" }).click();
    await expect(page.getByTestId("admin-product").first()).toContainText("Live");
    await shop.reload();
    await expect(shop.getByTestId("result-count")).toHaveText("1 product");
    await shop.close();
  });
});
