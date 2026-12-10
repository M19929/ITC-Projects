import { test as base, type Page } from "@playwright/test";
import { expect, scrollThrough, test } from "./fixtures";

/*
 * Hardening checks: hostile input never executes or gets stored as markup,
 * protected pages need the right role, forms reject malformed data, broken
 * images degrade gracefully and external links can't reach back into the app.
 */

const XSS = `<img src=x onerror="window.__xss=1">`;

/** Fails the test if any injected script ran or a dialog opened. */
async function armXssTrap(page: Page) {
  const dialogs: string[] = [];
  page.on("dialog", (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  return async () => {
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    expect(dialogs).toEqual([]);
    // No injected element made it into the DOM.
    expect(await page.locator('img[src="x"], img[onerror]').count()).toBe(0);
  };
}

async function demo(page: Page, role: "parent" | "seller" | "admin") {
  await page.goto("/account");
  await page.getByRole("button", { name: role === "parent" ? "Demo parent login" : `Demo ${role}` }).click();
  await expect(page).toHaveURL(role === "parent" ? /\/$/ : role === "seller" ? /\/seller$/ : /\/admin$/);
}

test.describe("Input sanitising (XSS)", () => {
  test("search box and search URLs treat markup as plain text", async ({ page, issues }) => {
    void issues;
    const check = await armXssTrap(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page.getByLabel("Search products")).toHaveAttribute("maxlength", "80");
    await page.getByLabel("Search products").fill(`${XSS}beanie`);
    await expect(page).toHaveURL(/\/shop\?q=/);
    await expect(page.getByTestId("result-count")).toBeVisible();
    await page.goto(`/shop?q=${encodeURIComponent("<script>window.__xss=1</script>")}`);
    await expect(page.getByTestId("result-count")).toBeVisible();
    await check();
  });

  test("reviews are stored without markup", async ({ page, issues }) => {
    void issues;
    const check = await armXssTrap(page);
    await page.goto("/product/glass-baby-bottle-240-ml");
    await scrollThrough(page);
    await page.getByLabel("Review title").fill(`<b>Nice</b> ${XSS}`);
    await page.getByLabel("Your review").fill(`${XSS} Soft teat and easy to clean, great for night feeds.`);
    await page.getByRole("button", { name: "Post review" }).click();
    const list = page.getByTestId("review-list");
    await expect(list.getByText("Soft teat and easy to clean, great for night feeds.")).toBeVisible();
    await expect(list).not.toContainText("<img");
    await expect(list).not.toContainText("onerror");
    await expect(list.getByText("Nice", { exact: true })).toBeVisible();
    await check();
  });

  test("AI assistant prompts with markup are answered safely", async ({ page, issues }) => {
    void issues;
    const check = await armXssTrap(page);
    await page.goto("/assistant");
    await expect(page.getByTestId("assistant-input")).toHaveAttribute("maxlength", "500");
    await page.getByTestId("assistant-input").fill(`<script>alert(1)</script>${XSS} toys for a 2 year old`);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByTestId("assistant-rec").first()).toBeVisible({ timeout: 8000 });
    await check();
  });

  test("names with markup are rejected in register, child and seller forms", async ({ page, issues }) => {
    void issues;
    const check = await armXssTrap(page);
    await page.goto("/account");
    await page.getByRole("tab", { name: "Create account" }).click();
    await page.getByLabel("Full name").fill(`<b>Mona</b>`);
    await page.getByLabel("Email").fill("mona.x@example.com");
    await page.getByLabel("Phone").fill("call me maybe");
    await page.getByLabel("Password", { exact: true }).fill("secret12");
    await page.locator("form").getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Please use letters, not symbols like < or >.")).toBeVisible();
    await expect(page.getByText("Enter a valid phone number.")).toBeVisible();

    await page.getByRole("button", { name: "Demo parent login" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/profile");
    await page.getByRole("button", { name: "Add a child" }).click();
    await page.getByLabel("Child's name").fill(`<script>x</script>`);
    await page.getByLabel("Date of birth").fill("2025-01-10");
    await page.getByRole("button", { name: "Add child" }).click();
    await expect(page.getByText("Please use letters, not symbols like < or >.")).toBeVisible();
    await expect(page.getByTestId("child-card")).toHaveCount(2);

    await page.goto("/account");
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByRole("button", { name: "Demo seller" }).click();
    await expect(page).toHaveURL(/\/seller$/);
    await page.getByTestId("add-product").click();
    const form = page.getByRole("dialog", { name: "Add a product" });
    await form.getByLabel("Product name").fill(`${XSS}Toy`);
    await form.getByLabel("Price (EGP)").fill("12");
    await form.getByRole("button", { name: "Publish product" }).click();
    await expect(form.getByText("Please don't use < or > in the name.")).toBeVisible();
    await check();
  });

  test("checkout address validates required fields, postal code and markup", async ({ page, issues }) => {
    void issues;
    await page.goto("/product/wooden-shape-sorter");
    await page.getByTestId("add-to-cart").click();
    await page.getByRole("button", { name: "Close shopping cart" }).click();
    await page.goto("/checkout");
    await page.getByRole("button", { name: "Add new address" }).click();
    // The form opens with a height/opacity animation; submit only once it is fully open.
    await expect.poll(() => page.locator("form", { has: page.getByRole("button", { name: "Save address" }) })
      .evaluate((f) => getComputedStyle(f).opacity)).toBe("1");
    await page.getByLabel("Street", { exact: true }).fill("Corniche Rd.");
    await page.getByLabel("Building number").fill("9");
    await page.getByLabel("City").fill("Alexandria");
    await page.getByLabel("Postal code (optional)").fill("<script>");
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page.getByRole("alert")).toContainText("street, building number and city");
    await page.getByLabel("Postal code (optional)").fill("not a code!!");
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page.getByRole("alert")).toContainText("valid postal code");
    // Limits match the Identity API.
    await expect(page.getByLabel("Street", { exact: true })).toHaveAttribute("maxlength", "150");
    await expect(page.getByLabel("Building number")).toHaveAttribute("maxlength", "20");
  });
});

test.describe("Route guards", () => {
  const GUARDED: [path: string, text: RegExp][] = [
    ["/profile", /Sign in to open your family profile/],
    ["/seller", /Sign in to open the seller centre/],
    ["/seller/orders", /Sign in to open the seller centre/],
    ["/admin", /Sign in to open the admin dashboard/],
  ];

  test("guests see a sign-in gate on every protected page, but browse the shop freely", async ({ page, issues }) => {
    void issues;
    for (const [path, text] of GUARDED) {
      await page.goto(path);
      await expect(page.getByTestId("role-gate")).toContainText(text);
      await expect(page.getByTestId("seller-product")).toHaveCount(0);
      await expect(page.getByTestId("admin-stats")).toHaveCount(0);
    }
    for (const path of ["/", "/shop", "/product/wooden-shape-sorter", "/cart", "/wishlist", "/compare", "/assistant"]) {
      await page.goto(path);
      await expect(page.getByTestId("role-gate")).toHaveCount(0);
    }
  });

  test("each role only reaches its own dashboard", async ({ page, issues }) => {
    void issues;
    await demo(page, "parent");
    await page.goto("/admin");
    await expect(page.getByTestId("role-gate")).toContainText("This area is for admin accounts");
    await page.goto("/seller");
    // Customers get "Become a seller", never the seller centre.
    await expect(page.getByTestId("seller-onboarding")).toBeVisible();
    await expect(page.getByTestId("seller-product")).toHaveCount(0);
    await page.goto("/profile");
    await expect(page.getByTestId("role-gate")).toHaveCount(0);

    await page.goto("/account");
    await page.getByRole("button", { name: "Sign out" }).click();
    await demo(page, "seller");
    await page.goto("/admin");
    await expect(page.getByTestId("role-gate")).toContainText("This area is for admin accounts");

    await page.goto("/account");
    await page.getByRole("button", { name: "Sign out" }).click();
    await demo(page, "admin");
    await page.goto("/seller/orders");
    await expect(page.getByTestId("role-gate")).toContainText("This area is for seller accounts");
  });
});

test.describe("Safe links and graceful failures", () => {
  test("every external link opens safely", async ({ page, issues }) => {
    void issues;
    for (const path of ["/", "/photo-credits", "/product/wooden-shape-sorter"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const unsafe = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLAnchorElement>("a[target=_blank], a[href^='http']")]
          .filter((a) => a.target === "_blank" && !(/noopener/.test(a.rel) && /noreferrer/.test(a.rel)))
          .map((a) => a.href),
      );
      expect(unsafe, path).toEqual([]);
      const scriptLinks = await page.locator("a[href^='javascript:' i]").count();
      expect(scriptLinks).toBe(0);
    }
  });

  test("error messages never show stack traces or internals", async ({ page, issues }) => {
    void issues;
    await page.goto("/product/this-product-does-not-exist");
    const alert = page.getByRole("alert").first();
    await expect(alert).toBeVisible();
    await expect(alert).not.toContainText(/at \w+ \(|TypeError|ReferenceError|\.tsx?:\d+|stack/i);
  });
});

// Uses the base test because images fail on purpose here.
base("a product photo that fails to load shows a branded placeholder, not a broken image", async ({ page }) => {
  await page.route(/wooden-shape-sorter\/natural-photo\.jpg/, (r) => r.abort("failed"));
  await page.goto("/product/wooden-shape-sorter");
  const fallback = page.getByRole("img", { name: /Wooden Shape Sorter/ }).first();
  await expect(fallback).toBeVisible();
  await expect.poll(() => page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getBoundingClientRect().width > 0).length)).toBe(0);
});
