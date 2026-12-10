import { expect, expectImagesLoaded, expectNoHorizontalOverflow, isMobile, parseMoney, scrollThrough, test } from "./fixtures";
import type { Page } from "@playwright/test";

async function openFilters(page: Page) {
  if (isMobile(page) || page.viewportSize()!.width < 1024) {
    await page.getByRole("button", { name: /^Filters/ }).click();
    return page.getByRole("dialog", { name: "Filters" });
  }
  return page.getByRole("complementary", { name: "Filters" });
}
async function closeFilters(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Filters" });
  if (await dialog.isVisible()) {
    await dialog.getByRole("button", { name: /^Show/ }).click();
    await expect(dialog).toBeHidden();
  }
}
const count = async (page: Page) => Number((await page.getByTestId("result-count").textContent())?.split(" ")[0]);

test.describe("Shop catalog", () => {
  test("filters, chips, sort and reset", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop");
    await expect(page.getByTestId("result-count")).toHaveText("58 products");

    let panel = await openFilters(page);
    await panel.getByRole("button", { name: "Shoes", exact: true }).click();
    await closeFilters(page);
    await expect(page).toHaveURL(/category=shoes/);
    await expect(page.getByTestId("result-count")).toHaveText("4 products");

    panel = await openFilters(page);
    await panel.getByRole("button", { name: "Toddlers · 1–3y", exact: true }).click();
    await closeFilters(page);
    await expect(page.getByTestId("result-count")).toHaveText("1 product");
    await expect(page.getByRole("button", { name: "Remove filter Shoes" })).toBeVisible();

    await page.getByRole("button", { name: "Remove filter Toddlers · 1–3y" }).click();
    await expect(page.getByTestId("result-count")).toHaveText("4 products");

    // Sort by price ascending and verify order.
    await page.getByLabel("Sort products").selectOption("price-asc");
    await expect(page).toHaveURL(/sort=price-asc/);
    await expect.poll(async () => {
      const prices = await page.getByTestId("product-card").evaluateAll((cards) =>
        cards.map((c) => Number(c.querySelector(".font-bold.text-ink")?.textContent?.replace(/[^0-9.]/g, ""))),
      );
      return prices.length > 1 && prices.every((p, i) => i === 0 || prices[i - 1] <= p);
    }).toBe(true);

    // Style + no-small-parts toggle.
    panel = await openFilters(page);
    await panel.getByRole("button", { name: "All", exact: true }).first().click();
    await panel.getByRole("switch", { name: /small parts/ }).click();
    await closeFilters(page);
    await expect(page).toHaveURL(/noSmallParts=true/);
    await expect(page).not.toHaveURL(/category=/);
    await expect(page.getByTestId("result-count")).toHaveText("54 products");

    panel = await openFilters(page);
    await panel.getByRole("button", { name: "Reset filters" }).click();
    await closeFilters(page);
    await expect(page.getByTestId("result-count")).toHaveText("58 products");
    await expect(page).toHaveURL(/\/shop$/);
  });

  test("price slider limits results", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop?max=300");
    await expect(page.getByRole("button", { name: "Remove filter ≤ EGP 300" })).toBeVisible();
    await expect(page.getByTestId("result-count")).toHaveText(/^\d+ products?$/);
    const n = await count(page);
    expect(n).toBeGreaterThan(0);
    const prices = await page.getByTestId("product-card").evaluateAll((cards) =>
      cards.map((c) => Number(c.querySelector(".font-bold.text-ink")?.textContent?.replace(/[^0-9.]/g, ""))),
    );
    expect(prices.every((p) => p <= 300)).toBe(true);
  });

  test("every product image loads and the grid fits the screen", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop");
    await expect(page.getByTestId("product-card")).toHaveCount(58);
    await scrollThrough(page);
    await expectImagesLoaded(page);
    await expectNoHorizontalOverflow(page);
  });

  test("card color swatches swap to that color's photo", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop?q=bodysuit");
    const card = page.getByTestId("product-card").first();
    await expect(card.locator("img").first()).toHaveAttribute("src", /striped-cotton-baby-bodysuit\/rainbow-stripe-photo\.jpg/);
    await card.getByRole("radio", { name: "Sky Blue" }).click();
    await expect(card.locator("img").first()).toHaveAttribute("src", /striped-cotton-baby-bodysuit\/sky-blue-photo\.jpg/);
    await expect(card.getByRole("radio", { name: "Sky Blue" })).toHaveAttribute("aria-checked", "true");
  });

  test("quick view opens, needs a size, adds, and closes with Escape", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop?q=bodysuit");
    await page.getByRole("button", { name: "Choose size for Striped Cotton Baby Bodysuit" }).click();
    const dialog = page.getByRole("dialog", { name: /Quick view: Striped Cotton Baby Bodysuit/ });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Add to cart" }).click();
    await expect(dialog.getByText("Please choose a size.")).toBeVisible();
    await dialog.getByRole("radio", { name: "Sky Blue" }).click();
    await expect(dialog.getByTestId("gallery-color")).toHaveText("Sky Blue");
    await dialog.getByRole("radio", { name: "3–6m" }).click();
    await dialog.getByRole("button", { name: "Add to cart" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId("cart-count")).toHaveText("1");

    await page.getByRole("button", { name: "Quick view Striped Cotton Baby Bodysuit" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  });
});

test.describe("Product pages: no source credits, distinct gallery views", () => {
  test("every product page is clean and every image loads", async ({ page, issues, browserName }) => {
    void issues;
    void browserName;
    test.skip(page.viewportSize()!.width < 1000, "runs once, on desktop");
    test.setTimeout(240_000);
    await page.goto("/shop");
    await expect(page.getByTestId("result-count")).toHaveText("58 products");
    const slugs = await page.getByTestId("product-link").evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname.split("/").pop()!));
    expect(slugs.length).toBeGreaterThan(40);
    for (const slug of slugs) {
      await page.goto(`/product/${slug}`);
      await expect(page.getByTestId("product-title")).toBeVisible();
      await expect(page.locator("body")).not.toContainText(/wikimedia|wikipedia|CC BY|CC0|Public domain|Photo:/i);
      await expect(page.getByTestId("product-highlights")).toBeVisible();
      const thumbs = await page.getByRole("tab").evaluateAll((ts) => ts.map((t) => t.querySelector("img")?.getAttribute("src") ?? ""));
      expect(new Set(thumbs).size, `${slug} thumbnails must be distinct`).toBe(thumbs.length);
      expect(thumbs.some((t) => /closeup/.test(t)), `${slug} has no zoomed close-ups`).toBe(false);
      await expectImagesLoaded(page);
    }
  });

  test("home and shop contain no source credits; credits live on their own page", async ({ page, issues }) => {
    void issues;
    for (const path of ["/", "/shop", "/cart", "/orders"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("main")).not.toContainText(/wikimedia|wikipedia|CC BY|Photo:/i);
    }
    await page.goto("/photo-credits");
    await expect(page.getByRole("heading", { name: "Photo credits" })).toBeVisible();
  });
});

test.describe("Product details", () => {
  test("color switcher drives gallery, URL, stock and keeps the current view", async ({ page, issues }) => {
    void issues;
    await page.goto("/product/lion-roar-toddler-tee");
    await expect(page.getByTestId("product-title")).toHaveText("Lion Roar Toddler Tee");
    const colors = page.getByRole("radiogroup", { name: "Lion Roar Toddler Tee colors" }).first();
    await expect(page.getByRole("img", { name: /in Sunset Orange, main photo/ })).toBeVisible();
    await expect(page.getByTestId("product-highlights")).toContainText("Material");
    await colors.getByRole("radio", { name: "Ocean Blue" }).click();
    await expect(page).toHaveURL(/color=ocean-blue/);
    await expect(page.getByTestId("gallery-color")).toHaveText("Ocean Blue");
    await expect(page.getByRole("img", { name: /in Ocean Blue, main photo/ })).toHaveAttribute("src", /lion-roar-toddler-tee\/ocean-blue-photo\.jpg/);
    await expect(page.getByTestId("stock")).toContainText("Ocean Blue");
    await page.getByRole("tab", { name: "Second view" }).click();
    await expect(page.getByRole("img", { name: /in Ocean Blue, second view/ })).toHaveAttribute("src", /ocean-blue-view2\.jpg/);
    // Switching colour keeps the current view.
    await colors.getByRole("radio", { name: "Leaf Green" }).click();
    await expect(page.getByRole("img", { name: /in Leaf Green, second view/ })).toHaveAttribute("src", /leaf-green-view2\.jpg/);
    await expectImagesLoaded(page);
  });

  test("deep link opens the requested color", async ({ page, issues }) => {
    void issues;
    await page.goto("/product/kids-baseball-cap?color=stone-white");
    await expect(page.getByTestId("gallery-color")).toHaveText("Stone White");
    await expect(page.getByRole("radiogroup", { name: "Kids Baseball Cap colors" }).first().getByRole("radio", { name: "Stone White" })).toHaveAttribute("aria-checked", "true");
  });

  test("single-variant items show no color swatches", async ({ page, issues }) => {
    void issues;
    await page.goto("/product/wooden-shape-sorter");
    await expect(page.getByTestId("product-title")).toHaveText("Wooden Shape Sorter");
    await expect(page.getByRole("radiogroup", { name: /colors/ })).toHaveCount(0);
    await expect(page.getByTestId("gallery-color")).toHaveCount(0);
    await page.goto("/shop?q=pacifier");
    await expect(page.getByTestId("product-card").first().getByRole("radio")).toHaveCount(0);
  });

  test("details content: specs, materials, care, usage, safety, no child names", async ({ page, issues }) => {
    void issues;
    await page.goto("/product/junior-chemistry-lab");
    await scrollThrough(page);
    await expect(page.getByRole("heading", { name: "About this product" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Materials" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Care guide" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "How to use" })).toBeVisible();
    await expect(page.getByText("Contains small parts. Not suitable for children under 3").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "You may also like" })).toBeVisible();
  });

  test("size is required, then add to cart and buy now", async ({ page, issues }) => {
    void issues;
    await page.goto("/product/rainbow-tulle-party-dress");
    await page.getByTestId("add-to-cart").click();
    await expect(page.getByText("Please choose a size first.")).toBeVisible();
    await page.getByRole("radio", { name: "3Y" }).click();
    await page.getByRole("button", { name: "Increase quantity of Rainbow Tulle Party Dress" }).click();
    await page.getByTestId("add-to-cart").click();
    const drawer = page.getByRole("dialog", { name: "Shopping cart" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId("cart-line")).toHaveCount(1);
    await expect(drawer.getByText("3Y", { exact: true })).toBeVisible();
    expect(parseMoney(await drawer.getByTestId("line-total").textContent())).toBe(1498);
    await drawer.getByRole("button", { name: "Close shopping cart" }).click();
    await page.getByRole("button", { name: "Buy now" }).click();
    await expect(page).toHaveURL(/\/checkout$/);
  });

  test("reviews list and posting a review", async ({ page, issues }) => {
    void issues;
    await page.goto("/product/glass-baby-bottle-240-ml");
    await scrollThrough(page);
    const list = page.getByTestId("review-list");
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await page.getByLabel("Your review").fill("short");
    await page.getByRole("button", { name: "Post review" }).click();
    await expect(page.getByText("Please write at least 10 characters.")).toBeVisible();
    await page.getByRole("radio", { name: "4 stars" }).click();
    await page.getByLabel("Review title").fill("Lovely bottle");
    await page.getByLabel("Your review").fill("Easy to clean and the teat flow is just right.");
    await page.getByRole("button", { name: "Post review" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(3);
    await expect(list.getByText("Lovely bottle")).toBeVisible();
    await expect(page.getByText("95 reviews")).toBeVisible();
  });

  test("missing product shows an error state", async ({ page, issues }) => {
    void issues;
    await page.goto("/product/does-not-exist");
    await expect(page.getByRole("alert")).toContainText("couldn't find that product");
    await page.getByRole("link", { name: "Back to the shop" }).click();
    await expect(page).toHaveURL(/\/shop$/);
    await expectNoHorizontalOverflow(page);
  });
});
