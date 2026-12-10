import { test as base, expect, type Page } from "@playwright/test";

/**
 * Every test fails if the page logs a console error/warning, throws, or any
 * request fails / returns >= 400. That is the "zero errors" bar.
 */
export const test = base.extend<{ issues: string[] }>({
  issues: async ({ page }, use) => {
    const issues: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") issues.push(`console.${m.type()}: ${m.text()}`);
    });
    page.on("pageerror", (e) => issues.push(`pageerror: ${e.message}`));
    page.on("requestfailed", (r) => {
      const err = r.failure()?.errorText ?? "";
      // Navigations/aborted media range requests are not errors.
      if (!/ERR_ABORTED|NS_BINDING_ABORTED/.test(err)) issues.push(`requestfailed: ${r.url()} ${err}`);
    });
    page.on("response", (r) => {
      if (r.status() >= 400) issues.push(`http ${r.status()}: ${r.url()}`);
    });
    // Each test gets a fresh browser context, so storage (cart, session) starts empty.
    await use(issues);
    expect(issues, "console errors / failed requests").toEqual([]);
  },
});

export { expect };

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1440) < 640;

/** Scroll through the page like a person, so scroll-triggered content is revealed. */
export async function scrollThrough(page: Page) {
  // Re-read the height every step: async sections make the page grow while scrolling.
  for (let y = 0; y < (await page.evaluate(() => document.documentElement.scrollHeight)); y += 450) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(600);
}

/** No horizontal overflow on the document. */
export async function expectNoHorizontalOverflow(page: Page) {
  const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(sw, "page must not scroll horizontally").toBeLessThanOrEqual(cw);
}

/** Every <img> currently in the DOM finished loading with real pixels. */
export async function expectImagesLoaded(page: Page) {
  // Lazy images far below the fold are intentionally not loaded yet.
  await page.waitForFunction(
    () => [...document.images].filter((i) => i.loading !== "lazy" || i.getBoundingClientRect().top < innerHeight * 2).every((i) => i.complete),
    null,
    { timeout: 10_000 },
  );
  const broken = await page.evaluate(() =>
    [...document.images]
      .filter((i) => i.loading !== "lazy" || i.getBoundingClientRect().top < innerHeight * 2)
      .filter((i) => i.naturalWidth === 0)
      .map((i) => i.src),
  );
  expect(broken, "broken images").toEqual([]);
}

/**
 * Samples the left/right edge columns of a real screenshot. A black-bar bug
 * shows up as near-black pixels at the viewport edges.
 */
export async function expectNoBlackEdges(page: Page) {
  const shot = await page.screenshot({ type: "png" });
  const dark = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    let darkCount = 0;
    let total = 0;
    for (const x of [0, 1, 2, img.width - 3, img.width - 2, img.width - 1]) {
      const col = ctx.getImageData(x, 0, 1, img.height).data;
      for (let i = 0; i < col.length; i += 4 * 4) {
        total++;
        if (col[i] < 24 && col[i + 1] < 24 && col[i + 2] < 24) darkCount++;
      }
    }
    return darkCount / total;
  }, shot.toString("base64"));
  expect(dark, "near-black pixels along the viewport edges").toBeLessThan(0.01);
}

/** The open dialog sits fully inside the viewport. */
export async function expectInViewport(page: Page, selector = '[role="dialog"]') {
  const box = await page.locator(selector).last().boundingBox();
  const vp = page.viewportSize()!;
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(-1);
  expect(box!.y).toBeGreaterThanOrEqual(-1);
  expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1);
  expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 1);
}

/** Parse "EGP 1,234.56" to a number. */
export const parseMoney = (s: string | null) => Number((s ?? "").replace(/[^0-9.-]/g, ""));

export async function openMenu(page: Page) {
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("dialog", { name: "Main menu" })).toBeVisible();
}

export async function addFirstNoSizeProduct(page: Page, slug: string) {
  await page.goto(`/product/${slug}`);
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByRole("dialog", { name: "Shopping cart" })).toBeVisible();
  await page.getByRole("button", { name: "Close shopping cart" }).click();
  await expect(page.getByRole("dialog", { name: "Shopping cart" })).toBeHidden();
}
