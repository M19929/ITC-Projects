import { addFirstNoSizeProduct, expect, expectNoHorizontalOverflow, parseMoney, test } from "./fixtures";
import type { Page } from "@playwright/test";

/** Bodysuit (TinyThreads, sized) ×3 + Shape sorter (SmartPlay) + Teether (PureCare) = 3 sellers. */
async function fillMultiSellerCart(page: Page) {
  await page.goto("/product/striped-cotton-baby-bodysuit");
  await page.getByRole("radio", { name: "Sky Blue" }).first().click();
  await page.getByRole("radio", { name: "3–6m" }).click();
  await page.getByRole("button", { name: "Increase quantity of Striped Cotton Baby Bodysuit" }).click();
  await page.getByRole("button", { name: "Increase quantity of Striped Cotton Baby Bodysuit" }).click();
  await page.getByTestId("add-to-cart").click();
  await page.getByRole("button", { name: "Close shopping cart" }).click();
  await addFirstNoSizeProduct(page, "wooden-shape-sorter");
  await addFirstNoSizeProduct(page, "rainbow-teether-ring");
}

const summary = async (page: Page) => ({
  subtotal: parseMoney(await page.getByTestId("summary-subtotal").textContent()),
  total: parseMoney(await page.getByTestId("summary-total").textContent()),
  discount: (await page.getByTestId("summary-discount").count()) ? parseMoney(await page.getByTestId("summary-discount").textContent()) : 0,
});

test.describe("Cart", () => {
  test("multi-seller packages and exact cart math", async ({ page, issues }) => {
    void issues;
    await fillMultiSellerCart(page);
    await expect(page.getByTestId("cart-count")).toHaveText("5");
    await page.goto("/cart");
    await expect(page.getByTestId("seller-package")).toHaveCount(3);
    await expect(page.getByText("3 packages from 3 sellers, one checkout.")).toBeVisible();
    // 199×3 + 399 + 149 = 1,145, shipping 3 × EGP 50 = 150 → 1,295
    expect(await summary(page)).toEqual({ subtotal: 1145, total: 1295, discount: 0 });

    await page.getByRole("button", { name: "Increase quantity of Wooden Shape Sorter" }).click();
    await expect(page.getByTestId("summary-subtotal")).toHaveText("EGP 1,544");
    expect((await summary(page)).total).toBe(1694);

    await page.getByRole("button", { name: "Decrease quantity of Wooden Shape Sorter" }).click();
    await page.getByRole("button", { name: /Remove Rainbow Teether Ring/ }).click();
    await expect(page.getByTestId("seller-package")).toHaveCount(2);
    // 597 + 399 = 996, shipping 2 × EGP 50 = 100 → 1,096
    await expect(page.getByTestId("summary-total")).toHaveText("EGP 1,096");
    await expectNoHorizontalOverflow(page);
  });

  test("cart persists across reloads", async ({ page, issues }) => {
    void issues;
    await addFirstNoSizeProduct(page, "wooden-shape-sorter");
    await page.reload();
    await expect(page.getByTestId("cart-count")).toHaveText("1");
    await page.goto("/cart");
    await expect(page.getByTestId("cart-line")).toHaveCount(1);
  });

  test("promo codes: invalid, NEST10, WELCOME15 minimum, FREESHIP", async ({ page, issues }) => {
    void issues;
    await fillMultiSellerCart(page);
    await page.goto("/cart");
    const input = page.getByLabel("Promo code");

    await input.fill("BOGUS");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByRole("alert")).toContainText("isn't valid");

    await input.fill("nest10");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByTestId("applied-promo")).toHaveText("NEST10");
    // 10% of 1,145 = 114.50 → 1,145 + 150 − 114.50 = 1,180.50
    await expect(page.getByTestId("summary-discount")).toHaveText("−EGP 114.50");
    await expect(page.getByTestId("summary-total")).toHaveText("EGP 1,180.50");

    await page.getByRole("button", { name: "Remove promo NEST10" }).click();
    await input.fill("WELCOME15");
    await page.getByRole("button", { name: "Apply" }).click();
    // 15% of 1,145 = 171.75 → 1,145 + 150 − 171.75 = 1,123.25
    await expect(page.getByTestId("summary-total")).toHaveText("EGP 1,123.25");
    await page.getByRole("button", { name: "Remove promo WELCOME15" }).click();

    await input.fill("FREESHIP");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByTestId("summary-total")).toHaveText("EGP 1,145");
    await page.getByRole("button", { name: "Remove promo FREESHIP" }).click();

    // Below the WELCOME15 minimum.
    await page.getByRole("button", { name: /Remove Striped Cotton Baby Bodysuit/ }).click();
    await input.fill("WELCOME15");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByRole("alert")).toContainText("at least EGP 1,000");
  });

  test("empty cart states", async ({ page, issues }) => {
    void issues;
    await page.goto("/cart");
    await expect(page.getByText("Your cart is empty")).toBeVisible();
    await page.getByRole("link", { name: "Browse the shop" }).click();
    await expect(page).toHaveURL(/\/shop$/);
    await page.goto("/checkout");
    await expect(page.getByText("Nothing to check out")).toBeVisible();
  });
});

test.describe("Checkout & orders", () => {
  test("cash on delivery: address → payment → confirmation → orders → buy again", async ({ page, issues }) => {
    void issues;
    await fillMultiSellerCart(page);
    await page.goto("/checkout");
    await expect(page.getByRole("radio", { name: /Home/ })).toHaveAttribute("aria-checked", "true");

    // Add a new address with validation.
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
    await expect(page.getByTestId("place-order")).toContainText("EGP 1,295");
    await page.getByTestId("place-order").click();
    await expect(page.getByTestId("order-confirmation")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("order-confirmation")).toContainText("3 shipments");
    const number = (await page.getByTestId("order-number").textContent())!;
    await expect(page.getByTestId("cart-count")).toHaveCount(0);

    await page.getByRole("link", { name: "Track my order" }).click();
    await expect(page).toHaveURL(/\/orders$/);
    const card = page.getByTestId("order-card").filter({ hasText: number });
    await expect(card).toBeVisible();
    await expect(card.getByTestId("seller-order")).toHaveCount(3);
    await expect(card).toContainText("EGP 1,295");

    await page.getByRole("button", { name: "Delivered" }).click();
    await expect(page.getByTestId("order-card").filter({ hasText: number })).toHaveCount(0);
    await page.getByRole("button", { name: "Active" }).click();
    await expect(page.getByTestId("order-card").filter({ hasText: number })).toBeVisible();

    await page.getByTestId("order-card").filter({ hasText: number }).getByRole("button", { name: "Buy again" }).first().click();
    await expect(page.getByRole("dialog", { name: "Shopping cart" })).toBeVisible();
    await expect(page.getByTestId("cart-count")).not.toHaveCount(0);
  });

  test("card payment validates number, expiry and CVC", async ({ page, issues }) => {
    void issues;
    await addFirstNoSizeProduct(page, "wooden-shape-sorter");
    await page.goto("/checkout");
    await page.getByTestId("to-payment").click();
    await page.getByRole("radio", { name: /Credit \/ debit card/ }).click();
    await page.getByTestId("place-order").click();
    await expect(page.getByRole("alert")).toContainText("valid card number");
    await page.getByLabel("Name on card").fill("Demo Parent");
    await page.getByLabel("Card number").fill("4242424242424242");
    await expect(page.getByLabel("Card number")).toHaveValue("4242 4242 4242 4242");
    await page.getByLabel("Expiry date").fill("1320");
    await page.getByLabel("Security code").fill("12a3");
    await expect(page.getByLabel("Security code")).toHaveValue("123");
    await expect(page.getByRole("alert")).toContainText("valid future date");
    await page.getByLabel("Expiry date").fill("1230");
    await expect(page.getByRole("alert")).toHaveCount(0);
    // 399 + EGP 50 shipping
    await expect(page.getByTestId("place-order")).toContainText("EGP 449");
    await page.getByTestId("place-order").click();
    await expect(page.getByTestId("order-confirmation")).toBeVisible({ timeout: 10_000 });
    await page.getByRole("link", { name: "Track my order" }).click();
    await expect(page.getByTestId("order-card").first()).toContainText("Paid by card");
  });

  test("seeded order history renders with timelines", async ({ page, issues }) => {
    void issues;
    await page.goto("/orders");
    await expect(page.getByTestId("order-card")).toHaveCount(2);
    await expect(page.getByText("LN-8492")).toBeVisible();
    await expect(page.getByLabel("Status: In transit")).toBeVisible();
    await page.getByRole("button", { name: "Delivered" }).click();
    await expect(page.getByTestId("order-card")).toHaveCount(1);
    await expect(page.getByText("LN-8310")).toBeVisible();
  });
});
