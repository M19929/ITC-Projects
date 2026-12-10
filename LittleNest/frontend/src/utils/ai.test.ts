import { describe, expect, it } from "vitest";
import { PRODUCTS } from "@/data/products";
import type { ChildProfile } from "@/types";
import { ageInMonths, compareInsights, fitWarnings, formatAge, parseMaterials, recommend, understand } from "./ai";

const now = new Date();
const dobMonthsAgo = (m: number) => {
  const d = new Date(now.getFullYear(), now.getMonth() - m, Math.min(now.getDate(), 28));
  return d.toISOString().slice(0, 10);
};
const toddler: ChildProfile = { id: "c1", name: "Lina", dob: dobMonthsAgo(18), interests: ["stacking"] };
const kid: ChildProfile = { id: "c2", name: "Omar", dob: dobMonthsAgo(80), interests: ["trains"] };

describe("ages", () => {
  it("computes months and formats them", () => {
    expect(ageInMonths(dobMonthsAgo(18))).toBe(18);
    expect(formatAge(0)).toBe("newborn");
    expect(formatAge(5)).toBe("5 months");
    expect(formatAge(30)).toBe("2½ years");
    expect(formatAge(36)).toBe("3 years");
  });

  it("warns about small parts and age limits", () => {
    const small = { minAgeMonths: 36, maxAgeMonths: 96, hasSmallParts: true };
    const w = fitWarnings(small, toddler);
    expect(w.map((x) => x.level)).toEqual(["danger", "warn"]);
    expect(fitWarnings({ minAgeMonths: 0, maxAgeMonths: 12, hasSmallParts: false }, kid)[0].level).toBe("info");
    expect(fitWarnings(small, null)).toEqual([]);
  });
});

describe("understanding questions", () => {
  it("reads age, budget and category in English and Arabic", () => {
    expect(understand("I have a 3-year-old child. Can you recommend some educational toys?")).toMatchObject({ ageMonths: 36, categories: ["educational-toys"] });
    expect(understand("Gift for a 5 year old under EGP 1,500")).toMatchObject({ ageMonths: 60, budget: 1500, gift: true });
    expect(understand("ملابس قطن لطفل ٦ شهور أقل من ٨٠٠ جنيه")).toMatchObject({ ageMonths: 6, budget: 800, categories: ["clothing"] });
  });
});

describe("recommend", () => {
  it("only suggests safe, in-budget, age-appropriate products", () => {
    const r = recommend("toys for a 2 year old under 2000 EGP", null, PRODUCTS);
    expect(r.items.length).toBeGreaterThan(0);
    for (const { product } of r.items) {
      expect(product.price).toBeLessThanOrEqual(2000);
      expect(product.hasSmallParts).toBe(false);
      expect(product.categoryId).toBe("educational-toys");
      expect(product.minAgeMonths).toBeLessThanOrEqual(24);
    }
  });

  it("uses the selected child when no age is given, and answers in Arabic", () => {
    const r = recommend("ألعاب", toddler, PRODUCTS);
    expect(r.understood.childName).toBe("Lina");
    expect(r.reply).toMatch(/Lina/);
    expect(r.items.every((i) => !i.product.hasSmallParts)).toBe(true);
  });

  it("explains when nothing matches", () => {
    const r = recommend("stroller under 10 pounds", null, PRODUCTS);
    expect(r.items).toEqual([]);
    expect(r.reply).toMatch(/couldn't find/);
  });
});

describe("compare and materials", () => {
  it("summarises price, rating, fabric and fit", () => {
    const tees = PRODUCTS.filter((p) => p.categoryId === "clothing").slice(0, 3);
    const out = compareInsights(tees, kid);
    expect(out.map((i) => i.icon)).toEqual(expect.arrayContaining(["price", "rating", "safety", "child"]));
  });

  it("parses material strings", () => {
    expect(parseMaterials("cotton 80, polyester 20")).toEqual([
      { name: "Cotton", percent: 80 },
      { name: "Polyester", percent: 20 },
    ]);
    expect(parseMaterials("95% organic cotton, 5% elastane")).toEqual([
      { name: "Organic cotton", percent: 95 },
      { name: "Elastane", percent: 5 },
    ]);
    expect(parseMaterials("lots of stuff")).toBeNull();
  });
});
