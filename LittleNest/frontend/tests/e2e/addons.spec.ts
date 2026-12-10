import type { Page } from "@playwright/test";
import { expect, expectImagesLoaded, expectNoBlackEdges, expectNoHorizontalOverflow, isMobile, openMenu, test } from "./fixtures";

/*
 * The account, AI, seller and admin add-ons, driven like a real person would.
 * Every test also fails on any console error/warning or failed request (see fixtures).
 */

async function demo(page: Page, role: "parent" | "seller" | "admin") {
  await page.goto("/account");
  await page.getByRole("button", { name: role === "parent" ? "Demo parent login" : `Demo ${role}` }).click();
  await expect(page).toHaveURL(role === "parent" ? /\/$/ : role === "seller" ? /\/seller$/ : /\/admin$/);
}

async function signOut(page: Page) {
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
}

const card = (page: Page, name: string) => page.getByTestId("product-card").filter({ has: page.getByRole("heading", { name, exact: true }) });

test.describe("Wishlist", () => {
  test("guest saves from the shop, removes on the wishlist page, and it merges on sign-in", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop");
    await expect(page.getByTestId("result-count")).toHaveText("58 products");
    await card(page, "Wooden Shape Sorter").getByRole("button", { name: "Save Wooden Shape Sorter to wishlist" }).click();
    await expect(page.getByTestId("toast").last()).toContainText("Saved Wooden Shape Sorter to your wishlist");
    await card(page, "Glass Baby Bottle (240 ml)").getByTestId("wishlist-toggle").click();
    if (!isMobile(page)) await expect(page.getByTestId("wishlist-count")).toHaveText("2");

    await page.goto("/wishlist");
    await expect(page.getByTestId("wishlist-summary")).toContainText("2 saved items");
    await expect(page.getByTestId("product-card")).toHaveCount(2);
    await expectImagesLoaded(page);
    await card(page, "Glass Baby Bottle (240 ml)").getByRole("button", { name: /Remove .* from wishlist/ }).click();
    await expect(page.getByTestId("product-card")).toHaveCount(1);

    // Signing in keeps the guest's item and adds the account's saved items.
    await demo(page, "parent");
    await page.goto("/wishlist");
    await expect(page.getByTestId("wishlist-summary")).toContainText("3 saved items");
    await expect(card(page, "Wooden Shape Sorter")).toBeVisible();
    // The selected child's age fit shows under every saved product.
    await expect(page.getByTestId("child-fit").first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("empty wishlist explains what to do", async ({ page, issues }) => {
    void issues;
    await page.goto("/wishlist");
    await expect(page.getByRole("heading", { name: "Your wishlist is empty" })).toBeVisible();
    await page.getByRole("link", { name: "Browse the shop" }).click();
    await expect(page).toHaveURL(/\/shop$/);
  });
});

test.describe("Compare", () => {
  test("collect from the shop, compare side by side with an AI summary, max three", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop?category=clothing");
    await card(page, "Everyday Cotton Tee").getByTestId("compare-toggle").click();
    await card(page, "Pullover Hoodie").getByTestId("compare-toggle").click();
    const tray = page.getByTestId("compare-tray");
    await expect(tray).toBeVisible();
    await expect(tray).toContainText("2/3");
    await tray.getByTestId("compare-go").click();

    await expect(page).toHaveURL(/\/compare\?ids=/);
    const table = page.getByTestId("compare-table");
    await expect(table).toBeVisible();
    await expect(table.locator("thead th")).toHaveCount(3);
    await expect(table).toContainText("Fabric & materials");
    await expect(table.getByText("Best value")).toHaveCount(1);
    const summary = page.getByTestId("compare-summary");
    await expect(summary).toContainText("best value");
    await expect(summary).toContainText("cotton");

    // Third product from the picker, then a fourth is refused politely.
    await page.getByTestId("compare-picker").selectOption({ label: "Wooden Shape Sorter" });
    await expect(table.locator("thead th")).toHaveCount(4);
    await expect(summary).toContainText(/small parts/i);
    await page.goto("/shop?category=clothing");
    await card(page, "Crew Neck Sweatshirt").getByTestId("compare-toggle").click();
    await expect(page.getByTestId("toast").last()).toContainText("up to 3");
    await expectNoHorizontalOverflow(page);
  });

  test("shared compare links restore the selection", async ({ page, issues }) => {
    void issues;
    await page.goto("/compare?ids=p_016,p_029");
    await expect(page.getByTestId("compare-table").locator("thead th")).toHaveCount(3);
    await expect(page.getByTestId("compare-table")).toContainText("Wooden Pyramid Puzzle");
    await expectImagesLoaded(page);
  });
});

test.describe("AI shopping assistant", () => {
  test("floating widget answers with safe, in-budget picks that can go straight to the cart", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop");
    await page.getByTestId("assistant-fab").click();
    const panel = page.getByRole("dialog", { name: "AI shopping assistant" });
    await expect(panel).toBeVisible();
    await panel.getByTestId("assistant-input").fill("Toys for a 2 year old under EGP 400");
    await panel.getByTestId("assistant-input").press("Enter");
    await expect(panel.getByTestId("chat-user")).toHaveText("Toys for a 2 year old under EGP 400");
    const recs = panel.getByTestId("assistant-rec");
    await expect(recs.first()).toBeVisible({ timeout: 8000 });
    const prices = await recs.locator("b").allInnerTexts();
    expect(prices.length).toBeGreaterThan(0);
    for (const p of prices) expect(Number(p.replace(/[^0-9.]/g, ""))).toBeLessThanOrEqual(400);
    await expect(panel.getByText("No small parts").first()).toBeVisible();

    await recs.first().getByRole("button", { name: /^Add / }).click();
    await expect(page.getByTestId("cart-count")).toHaveText("1");
    if (isMobile(page)) await expectNoBlackEdges(page);
    await panel.getByRole("button", { name: "Close AI assistant" }).click();
    await expect(panel).toBeHidden();
  });

  test("full page: Arabic question, starters, feedback and a fresh chat", async ({ page, issues }) => {
    void issues;
    await page.goto("/assistant");
    await expect(page.getByTestId("assistant-fab")).toHaveCount(0); // the widget steps aside on its own page
    await page.getByTestId("assistant-input").fill("ملابس قطن لطفل 6 شهور أقل من 400 جنيه");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByTestId("chat-bot").last()).toContainText("لقيت", { timeout: 8000 });
    await expect(page.getByTestId("assistant-rec").first()).toBeVisible();
    await page.getByRole("button", { name: "Helpful answer" }).last().click();
    await expect(page.getByRole("button", { name: "Helpful answer" }).last()).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "New chat" }).click();
    await expect(page.getByTestId("chat-user")).toHaveCount(0);
    await page.getByTestId("assistant-starter").first().click();
    await expect(page.getByTestId("assistant-rec").first()).toBeVisible({ timeout: 8000 });
    await expectNoHorizontalOverflow(page);
  });

  test("uses the signed-in parent's selected child", async ({ page, issues }) => {
    void issues;
    await demo(page, "parent");
    await page.goto("/assistant");
    await expect(page.getByTestId("child-picker")).toHaveValue(/.+/);
    await page.getByTestId("assistant-starter").filter({ hasText: "Ideas for Lina" }).click();
    await expect(page.getByTestId("chat-bot").last()).toContainText("for Lina", { timeout: 8000 });
    // Lina is 18 months: nothing with small parts is ever suggested.
    await expect(page.getByTestId("assistant-rec").getByText(/^Small parts:/)).toHaveCount(0);
  });
});

test.describe("Profile & children", () => {
  test("guests are invited to sign in", async ({ page, issues }) => {
    void issues;
    await page.goto("/profile");
    await expect(page.getByTestId("role-gate")).toContainText("Sign in to open your family profile");
    await page.getByRole("button", { name: "Continue as demo parent" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Profile & children" })).toBeVisible();
  });

  test("add, select, edit and remove a child; age warnings follow the selected child", async ({ page, issues }) => {
    void issues;
    await demo(page, "parent");
    await page.goto("/profile");
    await expect(page.getByTestId("child-card")).toHaveCount(2);

    await page.getByRole("button", { name: "Add a child" }).click();
    await page.getByRole("button", { name: "Add child" }).click();
    await expect(page.getByText("Please enter a name.")).toBeVisible();
    await page.getByLabel("Child's name").fill("Nour");
    await page.getByLabel("Date of birth").fill("2025-09-10");
    await page.getByLabel("Girl or boy").selectOption("Female");
    await page.getByRole("textbox", { name: "Interests" }).fill("bath time, books");
    await page.getByRole("button", { name: "Add child" }).click();
    await expect(page.getByTestId("child-card")).toHaveCount(3);
    const nour = page.getByTestId("child-card").filter({ hasText: "Nour" });
    await nour.getByRole("button", { name: "Select" }).click();
    await expect(nour.getByText("Selected")).toBeVisible();

    // A small-parts product warns for a baby.
    await page.goto("/product/junior-chemistry-lab");
    await expect(page.getByTestId("child-fit")).toContainText("Small parts: not safe under 3. Nour is");
    // Switching to the 6-year-old: no choking warning, but still told it's for 8+.
    const yassin = await page.getByTestId("child-picker").locator("option", { hasText: "Yassin" }).getAttribute("value");
    await page.getByTestId("child-picker").selectOption(yassin!);
    await expect(page.getByTestId("child-fit")).toHaveText("Made for ages 8y+. Yassin is 6 years.");
    await page.goto("/product/pullover-hoodie");
    await expect(page.getByTestId("child-fit")).toContainText("Good fit for Yassin");

    await page.goto("/profile");
    await page.getByRole("button", { name: "Edit Nour" }).click();
    await page.getByLabel("Child's name").fill("Nour Ali");
    await page.getByRole("button", { name: "Save child" }).click();
    await expect(page.getByTestId("child-card").filter({ hasText: "Nour Ali" })).toBeVisible();
    await page.getByRole("button", { name: "Remove Nour Ali" }).click();
    await page.getByRole("button", { name: "Yes, remove Nour Ali" }).click();
    await expect(page.getByTestId("child-card")).toHaveCount(2);

    // Account details save and show in the header.
    await page.getByLabel("Full name").fill("Mona Parent");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("link", { name: "Account: Mona Parent" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("Seller centre", () => {
  test("store products: inline price, add with validation, see it in the shop, delete", async ({ page, issues }) => {
    void issues;
    await demo(page, "seller");
    await expect(page.getByRole("heading", { level: 1, name: "SmartPlay Toys" })).toBeVisible();
    await expect(page.getByTestId("seller-product").first()).toBeVisible();
    const count = await page.getByTestId("seller-product").count();
    expect(count).toBeGreaterThanOrEqual(12);

    // Inline price edit is live in the storefront.
    const price = page.getByLabel("Price of Wooden Shape Sorter");
    await price.fill("450");
    await price.press("Enter");
    await expect(page.getByTestId("toast").last()).toContainText("price set to EGP 450");
    await page.goto("/product/wooden-shape-sorter");
    await expect(page.getByText("EGP 450").first()).toBeVisible();
    // Inline stock for a single-colour product shows on the product page too.
    await page.goto("/seller");
    const stock = page.getByLabel("Stock of Wooden Shape Sorter");
    await stock.fill("3");
    await stock.press("Enter");
    await expect(page.getByTestId("toast").last()).toContainText("3 in stock");
    await page.goto("/product/wooden-shape-sorter");
    await expect(page.getByTestId("stock")).toHaveText("Only 3 left");

    // Add a product.
    await page.goto("/seller");
    await page.getByTestId("add-product").click();
    const form = page.getByRole("dialog", { name: "Add a product" });
    await form.getByLabel("Product name").fill("Felt Story Board");
    await form.getByLabel("Price (EGP)").fill("350");
    await form.getByLabel("Materials (% must total 100)").fill("wool felt 80, cotton 10");
    await form.getByRole("button", { name: "Publish product" }).click();
    await expect(form.getByText("Percentages add up to 90%, not 100%.")).toBeVisible();
    await form.getByLabel("Materials (% must total 100)").fill("wool felt 80, cotton 20");
    await form.getByLabel(/^Stock for/).fill("4");
    await form.getByRole("button", { name: "Publish product" }).click();
    await expect(form).toBeHidden();
    await expect(page.getByTestId("seller-product").first()).toContainText("Felt Story Board");
    await expect(page.getByTestId("seller-product").first()).toContainText("Low stock");

    await page.goto("/shop?q=felt%20story");
    await expect(page.getByTestId("result-count")).toHaveText("1 product");
    await card(page, "Felt Story Board").getByTestId("product-link").click();
    await expect(page.getByTestId("product-title")).toHaveText("Felt Story Board");

    await page.goto("/seller");
    await page.getByRole("button", { name: "Delete Felt Story Board" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByTestId("seller-product").filter({ hasText: "Felt Story Board" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test("orders & stats: tiles, 7-day chart and status updates", async ({ page, issues }) => {
    void issues;
    await demo(page, "seller");
    await page.goto("/seller/orders");
    await expect(page.getByTestId("seller-stats")).toContainText("Revenue");
    await expect(page.getByTestId("sales-chart")).toBeVisible();
    const rows = page.getByTestId("order-row");
    await expect(rows.first()).toBeVisible();
    await page.getByRole("tab", { name: /^New/ }).click();
    const firstNew = rows.first();
    const number = (await firstNew.locator("p").first().innerText()).split("\n")[0].trim();
    await firstNew.getByRole("combobox").selectOption({ label: "Shipped" });
    await expect(page.getByTestId("toast").last()).toContainText(`${number}: Shipped`);
    await expectNoHorizontalOverflow(page);
  });

  test("customers can apply to sell; the store waits for an admin", async ({ page, issues }) => {
    void issues;
    await demo(page, "parent");
    await page.goto("/seller");
    const onboarding = page.getByTestId("seller-onboarding");
    await expect(onboarding.getByRole("heading", { name: "Sell on LittleNest" })).toBeVisible();
    await onboarding.getByRole("button", { name: "Apply to sell" }).click();
    await expect(onboarding.getByRole("alert")).toContainText("store name");
    await onboarding.getByLabel("Store name").fill("Lina's Little Shop");
    await onboarding.getByRole("button", { name: "Apply to sell" }).click();
    await expect(onboarding.getByRole("heading", { name: "Your store is awaiting approval" })).toBeVisible();
    await onboarding.getByRole("button", { name: "Check status" }).click();
    await expect(page.getByTestId("toast").last()).toContainText("Still waiting for approval");
  });
});

test.describe("Admin", () => {
  test("approve a seller, block a user, remove and restore a product, update an order", async ({ page, issues }) => {
    void issues;
    await demo(page, "admin");
    await expect(page.getByTestId("admin-stats")).toContainText("Awaiting approval");

    // Sellers
    const toyCorner = page.getByTestId("admin-seller").filter({ hasText: "Toy Corner" });
    await expect(toyCorner).toContainText("pending");
    await toyCorner.getByRole("button", { name: "Approve Toy Corner" }).click();
    await expect(toyCorner).toContainText("approved");

    // Users
    await page.getByRole("tab", { name: "Users" }).click();
    await page.getByRole("button", { name: "Block Omar Said" }).click();
    await expect(page.getByTestId("admin-user").filter({ hasText: "Omar Said" })).toContainText("Blocked");

    // Products
    await page.getByRole("tab", { name: "Products" }).click();
    await page.getByLabel("Search products or sellers").fill("rubber duck");
    await page.getByRole("button", { name: "Remove Rubber Duck Bath Pals" }).click();
    await expect(page.getByTestId("admin-product").first()).toContainText("Removed");
    await page.goto("/shop?q=rubber%20duck");
    await expect(page.getByText("No products match")).toBeVisible();
    await page.goto("/admin");
    await page.getByRole("tab", { name: "Products" }).click();
    await page.getByLabel("Search products or sellers").fill("rubber duck");
    await page.getByRole("button", { name: "Restore Rubber Duck Bath Pals" }).click();
    await expect(page.getByTestId("admin-product").first()).toContainText("Live");

    // Categories & orders
    await page.getByRole("tab", { name: "Categories" }).click();
    await expect(page.getByRole("link", { name: /Strollers & Travel/ })).toBeVisible();
    await page.getByRole("tab", { name: "Orders" }).click();
    const nook = page.getByTestId("order-row").filter({ hasText: "LN-8492" }).filter({ hasText: "Nest & Nook" });
    await nook.getByRole("combobox").selectOption({ label: "Delivered" });
    await expect(page.getByTestId("toast").last()).toContainText("LN-8492: Delivered");
    await expectNoHorizontalOverflow(page);

    // A blocked user can't sign in; the shopper sees the status change.
    await signOut(page);
    await page.getByLabel("Email").fill("omar@example.com");
    await page.getByLabel("Password", { exact: true }).fill("secret12");
    await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("suspended");
    await page.getByRole("button", { name: "Demo parent login" }).click();
    await page.goto("/orders");
    await expect(page.getByLabel("Status: Delivered").first()).toBeVisible();
  });
});

test.describe("Add-ons: layout and navigation", () => {
  test("menu reaches every add-on, and dashboards fit every screen", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    await openMenu(page);
    await page.getByRole("navigation", { name: "Your nest" }).getByRole("link", { name: "AI shopping assistant" }).click();
    await expect(page).toHaveURL(/\/assistant$/);

    for (const [role, paths] of [
      ["parent", ["/profile", "/wishlist", "/compare", "/assistant"]],
      ["seller", ["/seller", "/seller/orders"]],
      ["admin", ["/admin"]],
    ] as const) {
      await demo(page, role);
      for (const path of paths) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await expect(page.locator("main h1").first()).toBeVisible();
        await expectNoHorizontalOverflow(page);
        // Entrance animations never leave cards invisible.
        await expect
          .poll(() => page.evaluate(() => [...document.querySelectorAll("[data-dash-card]")].filter((e) => getComputedStyle(e).opacity !== "1").length), { timeout: 4000 })
          .toBe(0);
      }
      await signOut(page);
    }
  });

  test("seller drawer has no black bars and stays in the viewport", async ({ page, issues }) => {
    void issues;
    await demo(page, "seller");
    await page.getByTestId("add-product").click();
    await expect(page.getByRole("dialog", { name: "Add a product" })).toBeVisible();
    await page.waitForTimeout(500);
    await expectNoBlackEdges(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Add a product" })).toBeHidden();
  });
});
