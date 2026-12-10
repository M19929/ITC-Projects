import { expect, expectImagesLoaded, expectNoHorizontalOverflow, scrollThrough, test } from "./fixtures";

/*
 * Age bands follow one sequence everywhere: Newborns (0–12m) → Toddlers (1–3y)
 * → Preschool (3–5y) → Kids (6–9y). Every product has exactly one band, shown
 * over its photo. Home is a short curated showcase, youngest first; the full
 * range lives in the Shop catalog.
 */

const SEQUENCE = ["Newborns · 0–12m", "Toddlers · 1–3y", "Preschool · 3–5y", "Kids · 6–9y"];

/** The band each product should carry. */
const EXPECTED: Record<string, string> = {
  "Striped Cotton Baby Bodysuit": "Newborns · 0–12m",
  "Babygrow & Striped Hat Set": "Newborns · 0–12m",
  "Glass Baby Bottle (240 ml)": "Newborns · 0–12m",
  "Orthodontic Pacifier": "Newborns · 0–12m",
  "Waterproof Feeding Bib": "Newborns · 0–12m",
  "Cellular Baby Blanket": "Newborns · 0–12m",
  "Knitted Baby Booties": "Newborns · 0–12m",
  "Rainbow Teether Ring": "Newborns · 0–12m",
  "Bead Rattle Wand": "Newborns · 0–12m",
  "Crochet Baby Beanie": "Newborns · 0–12m",
  "Silicone Catch-All Bib": "Newborns · 0–12m",
  "Infrared Baby Thermometer": "Newborns · 0–12m",
  "Mini Clawfoot Baby Bathtub": "Newborns · 0–12m",
  "Gentle Baby Skincare Duo": "Newborns · 0–12m",
  "Wooden Baby Hairbrush": "Newborns · 0–12m",
  "Fast Digital Bottle Warmer": "Newborns · 0–12m",
  "Smart Soothe Bedside Bassinet": "Newborns · 0–12m",
  "Slatted Wooden Crib": "Newborns · 0–12m",
  "Duck Night Light & Soother": "Newborns · 0–12m",
  "Wooden Baby Play Gym & Mat": "Newborns · 0–12m",
  "Carrycot Pram Travel System": "Newborns · 0–12m",
  "Soft Structured Baby Carrier": "Newborns · 0–12m",
  "Textured Sensory Ball": "Newborns · 0–12m",
  "Chunky Knit Jumper": "Newborns · 0–12m",
  "Lion Roar Toddler Tee": "Toddlers · 1–3y",
  "Toddler Tee & Shorts Set (4 pcs)": "Toddlers · 1–3y",
  "Waterproof Rain Suit": "Toddlers · 1–3y",
  "Rainbow Tulle Party Dress": "Toddlers · 1–3y",
  "Wooden Shape Sorter": "Toddlers · 1–3y",
  "Toddler Straw Sippy Cup": "Toddlers · 1–3y",
  "Kids Tableware Set": "Toddlers · 1–3y",
  "Silicone Suction Divided Plate": "Toddlers · 1–3y",
  "Ultra-Compact Travel Stroller": "Toddlers · 1–3y",
  "Convertible High Chair": "Toddlers · 1–3y",
  "Rainbow Stacking Cups": "Toddlers · 1–3y",
  "Rubber Duck Bath Pals": "Toddlers · 1–3y",
  "Teddy Ribbed Pyjama Set": "Toddlers · 1–3y",
  "First Walker High-Tops": "Toddlers · 1–3y",
  "Wide-Brim Straw Sun Hat": "Toddlers · 1–3y",
  "Flower Mary Jane Shoes": "Preschool · 3–5y",
  "Interlocking Building Cubes": "Preschool · 3–5y",
  "Wide-Mouth Water Bottle (1 L)": "Preschool · 3–5y",
  "Lunch Bag & Snack Box Set": "Preschool · 3–5y",
  "Kids Baseball Cap": "Preschool · 3–5y",
  "ISOFIX High-Back Booster Seat": "Preschool · 3–5y",
  "Hooded Kids Raincoat": "Preschool · 3–5y",
  "Wooden Railway Set": "Preschool · 3–5y",
  "Chunky Crayon Set (12)": "Preschool · 3–5y",
  "Everyday Cotton Tee": "Kids · 6–9y",
  "Cotton Cargo Shorts": "Kids · 6–9y",
  "Pullover Hoodie": "Kids · 6–9y",
  "Crew Neck Sweatshirt": "Kids · 6–9y",
  "Fleece Joggers": "Kids · 6–9y",
  "Lightweight Running Sneakers": "Kids · 6–9y",
  "Printed School Backpack": "Kids · 6–9y",
  "Junior Chemistry Lab": "Kids · 6–9y",
  "Wooden Pyramid Puzzle": "Kids · 6–9y",
  "Wooden Burr Puzzle": "Kids · 6–9y",
};

test.describe("Age bands", () => {
  test("home tiles follow the sequence: Newborns, Toddlers, Preschool, Kids", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    const tiles = page.getByTestId("age-tiles").getByRole("button");
    await expect(tiles).toHaveCount(4);
    for (const [i, name] of ["Newborns (0–12m)", "Toddlers (1–3y)", "Preschool (3–5y)", "Kids (6–9y)"].entries()) {
      await expect(tiles.nth(i)).toHaveAccessibleName(name);
    }
  });

  test("every product in the catalog shows its correct band over the photo", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop");
    await expect(page.getByTestId("result-count")).toHaveText("58 products");
    const seen = await page.getByTestId("product-card").evaluateAll((cards) =>
      cards.map((c) => {
        const badges = [...c.querySelectorAll('[data-testid="age-badge"]')];
        const image = c.querySelector(".aspect-\\[4\\/3\\.6\\], .overflow-hidden.rounded-3xl");
        return {
          name: c.querySelector("h3")?.textContent?.trim() ?? "",
          badges: badges.map((b) => b.textContent?.trim()),
          // The badge sits inside the photo box.
          onImage: badges.every((b) => image?.contains(b)),
        };
      }),
    );
    expect(seen).toHaveLength(58);
    for (const card of seen) {
      expect(card.badges, card.name).toEqual([EXPECTED[card.name]]);
      expect(card.onImage, `${card.name} badge is over the photo`).toBe(true);
    }
    expect(Object.keys(EXPECTED)).toHaveLength(58);
  });

  test("filtering by each band shows only that band, with the right counts", async ({ page, issues }) => {
    void issues;
    const counts: Record<string, number> = {};
    for (const v of Object.values(EXPECTED)) counts[v] = (counts[v] ?? 0) + 1;
    for (const [id, label] of [["0-12m", SEQUENCE[0]], ["1-3y", SEQUENCE[1]], ["3-5y", SEQUENCE[2]], ["6-9y", SEQUENCE[3]]]) {
      await page.goto(`/shop?age=${id}`);
      const n = counts[label];
      await expect(page.getByTestId("result-count")).toHaveText(`${n} product${n === 1 ? "" : "s"}`);
      await expect(page.getByRole("button", { name: `Remove filter ${label}` })).toBeVisible();
      const badges = await page.getByTestId("product-card").getByTestId("age-badge").allInnerTexts();
      expect(badges.length).toBe(n);
      expect(new Set(badges.map((b) => b.trim()))).toEqual(new Set([label]));
    }
  });

  test("product pages and quick view show the band over the main photo; small parts are flagged", async ({ page, issues }) => {
    void issues;
    await page.goto("/product/junior-chemistry-lab");
    const gallery = page.getByRole("img", { name: /Junior Chemistry Lab/ }).locator("xpath=ancestor::div[contains(@class,'aspect-square')][1]");
    await expect(gallery.getByTestId("age-badge")).toHaveText("Kids · 6–9y");
    await expect(gallery.getByTestId("small-parts-badge")).toContainText("Small parts");
    await expect(page.getByText("Kids · 6–9y · recommended for ages 8–12y")).toBeVisible();

    await page.goto("/product/wooden-baby-play-gym-and-mat");
    await expect(page.getByTestId("age-badge").first()).toHaveText("Newborns · 0–12m");
    await expect(page.getByTestId("small-parts-badge")).toHaveCount(0);

    await page.goto("/shop?age=1-3y");
    const first = page.getByTestId("product-card").first();
    const name = (await first.locator("h3").innerText()).trim();
    await first.hover();
    await first.getByRole("button", { name: `Quick view ${name}` }).click();
    await expect(page.getByRole("dialog").getByTestId("age-badge")).toHaveText("Toddlers · 1–3y");
  });
});

test.describe("Home showcase vs. catalog", () => {
  test("home shows a short, curated showcase with babies first; the catalog keeps everything", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    const showcase = page.getByTestId("home-showcase");
    await expect(showcase.getByTestId("product-card")).toHaveCount(8);
    const bands = await showcase.getByTestId("age-badge").allInnerTexts();
    // Youngest first, never going back to a younger band; starts with Newborns; no older-kid apparel.
    expect(bands[0].trim()).toBe(SEQUENCE[0]);
    const ranks = bands.map((b) => SEQUENCE.indexOf(b.trim()));
    expect(ranks.every((r, i) => r >= 0 && (i === 0 || ranks[i - 1] <= r))).toBe(true);
    expect(ranks.filter((r) => r <= 1).length).toBeGreaterThanOrEqual(6);
    expect(bands.map((b) => b.trim())).not.toContain(SEQUENCE[3]);
    for (const older of ["Everyday Cotton Tee", "Pullover Hoodie", "Fleece Joggers", "Cotton Cargo Shorts"]) {
      await expect(showcase.getByRole("heading", { name: older })).toHaveCount(0);
    }
    await scrollThrough(page);
    // Home never lists the whole range: the showcase is the only product grid.
    expect(await page.getByTestId("product-card").count()).toBe(8);
    await expectImagesLoaded(page);
    await expectNoHorizontalOverflow(page);

    await page.getByTestId("showcase-see-all").click();
    await expect(page).toHaveURL(/\/shop$/);
    await expect(page.getByTestId("result-count")).toHaveText("58 products");
  });

  test("picking a band on Home narrows the showcase and links to that band in the catalog", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    await page.getByRole("button", { name: "Toddlers (1–3y)" }).click();
    await expect(page.getByText("Favourites for Toddlers · 1–3y")).toBeVisible();
    const showcase = page.getByTestId("home-showcase");
    await expect.poll(async () => new Set((await showcase.getByTestId("age-badge").allInnerTexts()).map((t) => t.trim()))).toEqual(new Set([SEQUENCE[1]]));
    await page.getByTestId("showcase-see-all").click();
    await expect(page).toHaveURL(/age=1-3y/);
    await expect(page.getByTestId("result-count")).toHaveText("15 products");
  });
});
