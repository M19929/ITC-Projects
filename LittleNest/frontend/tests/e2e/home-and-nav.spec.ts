import { expect, expectImagesLoaded, expectNoHorizontalOverflow, isMobile, openMenu, scrollThrough, test } from "./fixtures";

const PAGES = ["/", "/shop", "/product/striped-cotton-baby-bodysuit", "/cart", "/checkout", "/orders", "/account"];

test.describe("Home", () => {
  test("hero video, sections, images and layout", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    const video = page.getByTestId("hero-video");
    await expect(video).toHaveAttribute("src", "/videos/hero.mp4");
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Thoughtful things for little ones");
    // Nothing is drawn over the footage: the headline sits below the video, not inside it.
    const vbox = (await video.boundingBox())!;
    const hbox = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    expect(hbox.y).toBeGreaterThanOrEqual(vbox.y + vbox.height - 1);
    const shopNow = (await page.getByTestId("hero-shop-now").boundingBox())!;
    expect(shopNow.y).toBeGreaterThanOrEqual(vbox.y + vbox.height - 1);
    await scrollThrough(page);
    await expect(page.getByRole("heading", { name: "Shop by age" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Baby & toddler favourites/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Explore categories" })).toBeVisible();
    await expect(page.getByTestId("product-card").first()).toBeVisible();
    await expectImagesLoaded(page);
    await expectNoHorizontalOverflow(page);
    // Nothing should be left invisible by scroll animations.
    await expect
      .poll(() => page.evaluate(() => [...document.querySelectorAll("[data-reveal]")].filter((e) => getComputedStyle(e).opacity !== "1").length), { timeout: 4000 })
      .toBe(0);
  });

  test("shop by age filters the showcase, and can be cleared", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    await page.getByRole("button", { name: "Kids (6–9y)" }).click();
    await expect(page.getByText("Favourites for Kids · 6–9y")).toBeVisible();
    await expect(page.getByTestId("home-showcase").getByTestId("age-badge").first()).toHaveText("Kids · 6–9y");
    await expect(page.getByRole("button", { name: "Show all ages" })).toBeVisible();
    await page.getByRole("button", { name: "Show all ages" }).click();
    await expect(page.getByText("Little ones first")).toBeVisible();
  });

  test("Shop now and category tiles navigate", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    await page.getByTestId("hero-shop-now").click();
    await expect(page).toHaveURL(/\/shop$/);
    await page.goto("/");
    await scrollThrough(page);
    await page.getByRole("link", { name: /Calm nursery & sleep/ }).click();
    await expect(page).toHaveURL(/category=nursery/);
    await expect(page.getByRole("heading", { level: 1, name: "Nursery & Sleep" })).toBeVisible();
  });
});

test.describe("Header & navigation", () => {
  test("no hard-coded child profile anywhere", async ({ page, issues }) => {
    void issues;
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("body")).not.toContainText(/Adam|Shopping for/i);
    }
    await openMenu(page);
    await expect(page.getByRole("dialog", { name: "Main menu" })).not.toContainText(/Adam|Shopping for/i);
  });

  test("menu lists the 7 pages and each one opens", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    await openMenu(page);
    const links = page.getByRole("navigation", { name: "Main", exact: true }).getByRole("link");
    await expect(links).toHaveCount(7);
    // The add-ons live in their own group.
    await expect(page.getByRole("navigation", { name: "Your nest" }).getByRole("link")).toHaveText(["Wishlist", "Compare", "AI shopping assistant", "Profile & children"]);
    const expected: [string, RegExp, RegExp][] = [
      ["Shop catalog", /\/shop$/, /Shop catalog/],
      ["Product details", /\/product\//, /Striped Cotton Baby Bodysuit/],
      ["My cart", /\/cart$/, /Your cart/],
      ["Checkout", /\/checkout$/, /Nothing to check out|Checkout/],
      ["My orders", /\/orders$/, /My orders/],
      ["Login / Register", /\/account$/, /Welcome back/],
      ["Home", /\/$/, /Thoughtful things/],
    ];
    for (const [label, url, heading] of expected) {
      if (!(await page.getByRole("dialog", { name: "Main menu" }).isVisible())) await openMenu(page);
      await page.getByRole("navigation", { name: "Main", exact: true }).getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(url);
      await expect(page.getByRole("dialog", { name: "Main menu" })).toBeHidden();
      await expect(page.locator("main h1, main h2").first()).toContainText(heading);
    }
  });

  test("search updates the catalog live", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByLabel("Search products").fill("beanie");
    await expect(page).toHaveURL(/\/shop\?q=beanie/);
    await expect(page.getByTestId("result-count")).toHaveText("1 product");
    await expect(page.getByTestId("product-card")).toHaveCount(1);
    await page.getByLabel("Search products").fill("zzzz-nothing");
    await expect(page.getByText("No products match")).toBeVisible();
    await page.getByRole("button", { name: "Clear all filters" }).click();
    await expect(page.getByTestId("result-count")).toHaveText("58 products");
  });

  test("header fits the viewport and the logo goes home", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop");
    await expectNoHorizontalOverflow(page);
    const header = await page.locator("header").first().boundingBox();
    expect(header!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.getByRole("link", { name: "LittleNest home" }).click();
    await expect(page).toHaveURL(/\/$/);
    if (isMobile(page)) await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
  });

  test("unknown routes show a friendly 404", async ({ page, issues }) => {
    void issues;
    await page.goto("/this-does-not-exist");
    await expect(page.getByText("This page wandered off")).toBeVisible();
    await page.getByRole("link", { name: "Go home" }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});
