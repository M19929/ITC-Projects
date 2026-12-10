import { describe, expect, it } from "vitest";
import { PRODUCTS } from "@/data/products";
import { CURRENCY, money } from "./format";
import { fabricSummary, productInsight } from "./ai";

describe("EGP formatting", () => {
  it("formats every price as Egyptian pounds", () => {
    expect(CURRENCY).toBe("EGP");
    expect(money(1299)).toBe("EGP 1,299");
    expect(money(1299.5)).toBe("EGP 1,299.50");
    expect(money(0)).toBe("EGP 0");
  });

  it("catalog prices are whole EGP amounts (no leftover USD values)", () => {
    for (const p of PRODUCTS) {
      expect(p.currency).toBe("EGP");
      expect(p.price).toBeGreaterThanOrEqual(49);
      expect(Number.isInteger(p.price)).toBe(true);
    }
  });
});

describe("offline AI check (fallback when the AI service is down)", () => {
  const smallParts = PRODUCTS.find((p) => p.hasSmallParts)!;
  const baby = { id: "c1", name: "Lina", dob: new Date(Date.now() - 300 * 86400_000).toISOString().slice(0, 10), interests: [] };

  it("uses the shared SuitabilityStatus vocabulary and flags small parts", () => {
    const r = productInsight(smallParts, baby as never);
    expect(r.source).toBe("local");
    expect(r.fit?.status).toBe("NotSuitable");
    expect(r.safety).toMatch(/small parts/i);
  });

  it("works for guests and describes the fabric", () => {
    const r = productInsight(PRODUCTS[0], null);
    expect(r.fit).toBeNull();
    expect(fabricSummary(PRODUCTS[0]).length).toBeGreaterThan(10);
  });
});
