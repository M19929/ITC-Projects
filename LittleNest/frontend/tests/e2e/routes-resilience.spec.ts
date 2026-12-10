import { test as base } from "@playwright/test";
import { expect, openMenu, test } from "./fixtures";

/*
 * Every lazy-loaded page opens from the menu quickly and cleanly, and a page
 * whose code file fails to download recovers instead of crashing.
 */

const MENU: [nav: string, label: string, heading: RegExp][] = [
  ["Main", "Shop catalog", /Shop catalog/],
  ["Main", "Product details", /Striped Cotton Baby Bodysuit/],
  ["Main", "My cart", /Your cart/],
  ["Main", "Checkout", /Nothing to check out|Checkout/],
  ["Main", "My orders", /My orders/],
  ["Main", "Login / Register", /Welcome back/],
  ["Your nest", "Wishlist", /My wishlist/],
  ["Your nest", "Compare", /Compare products/],
  ["Your nest", "AI shopping assistant", /find the right fit/],
  ["Your nest", "Profile & children", /Sign in to open your family profile/],
];

test("every menu and drawer route opens fast with no chunk errors", async ({ page, issues }) => {
  await page.goto("/");
  for (const [nav, label, heading] of MENU) {
    await openMenu(page);
    const started = Date.now();
    await page.getByRole("navigation", { name: nav, exact: true }).getByRole("link", { name: label, exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Main menu" })).toBeHidden();
    await expect(page.locator("main h1").first()).toContainText(heading);
    expect(Date.now() - started, `${label} should open quickly`).toBeLessThan(5000);
    await expect(page.getByTestId("route-error")).toHaveCount(0);
  }
  // Seller and admin pages, plus the footer's photo credits and an unknown URL.
  for (const [path, heading] of [
    ["/seller", /Sign in to open the seller centre/],
    ["/seller/orders", /Sign in to open the seller centre/],
    ["/admin", /Sign in to open the admin dashboard/],
    ["/photo-credits", /Photo credits/],
    ["/nope", /This page wandered off/],
  ] as const) {
    await page.goto(path);
    await expect(page.locator("main h1, main h3").first()).toContainText(heading);
  }
  expect(issues.filter((i) => /dynamically imported module|Importing a module script failed/i.test(i))).toEqual([]);
});

// Uses the base test: the point here is to make a request fail on purpose.
base("a page whose code fails to download reloads once and then opens", async ({ page }) => {
  let failed = 0;
  await page.route(/ComparePage\.tsx/, (route) => {
    if (failed++ === 0) return route.abort("failed");
    return route.continue();
  });
  const pageErrors: string[] = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  await page.goto("/compare");
  // The first download fails; the app reloads itself and the page appears.
  await expect(page.getByRole("heading", { level: 1, name: /Compare products/ })).toBeVisible({ timeout: 15_000 });
  expect(failed).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId("route-error")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

base("if the code still can't load, a friendly screen offers Try again inside the store layout", async ({ page }) => {
  await page.route(/ComparePage\.tsx/, (route) => route.abort("failed"));
  await page.goto("/compare");
  const card = page.getByTestId("route-error");
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card).toContainText("This page didn't load");
  await expect(page.getByRole("link", { name: "LittleNest home" })).toBeVisible(); // header still there
  await expect(page.getByText("Unexpected Application Error")).toHaveCount(0);

  // Connection back: Try again opens the page.
  await page.unroute(/ComparePage\.tsx/);
  await card.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Compare products/ })).toBeVisible({ timeout: 15_000 });
});
