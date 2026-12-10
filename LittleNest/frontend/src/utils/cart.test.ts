import { describe, expect, it } from "vitest";
import { PRODUCTS } from "@/data/products";
import { PROMOS } from "@/data/promos";
import type { CartItem } from "@/types";
import { buildLines, computeTotals, groupBySeller, lineKey } from "./cart";

const byId = new Map(PRODUCTS.map((p) => [p.id, p]));
const promo = (code: string) => PROMOS.find((p) => p.code === code)!;
const item = (n: number, quantity = 1, colorIndex = 0): CartItem => {
  const p = PRODUCTS[n - 1];
  return { productId: p.id, colorId: p.colors[colorIndex].id, size: p.sizes[0] ?? "", quantity };
};

describe("cart math", () => {
  it("splits packages per seller and charges shipping per package", () => {
    // bodysuit EGP 199 (TinyThreads) ×2, shape sorter EGP 399 (SmartPlay)
    const pk = groupBySeller(buildLines([item(1, 2), item(16)], byId));
    expect(pk).toHaveLength(2);
    const t = computeTotals(pk);
    expect(t.subtotal).toBe(797);
    expect(t.shipping).toBe(100); // EGP 50 per package
    expect(t.total).toBe(897);
    expect(t.itemCount).toBe(3);
  });

  it("waives shipping for a package at or above EGP 1,000", () => {
    const pk = groupBySeller(buildLines([item(28), item(30)], byId)); // chemistry lab EGP 899 + burr puzzle EGP 249, same seller
    expect(computeTotals(pk).shipping).toBe(0);
  });

  it("applies NEST10 to the subtotal only", () => {
    const p = promo("NEST10");
    const t = computeTotals(groupBySeller(buildLines([item(1, 2), item(16)], byId), p), p);
    expect(t.discount).toBeCloseTo(79.7, 2);
    expect(t.total).toBeCloseTo(817.3, 2);
  });

  it("FREESHIP removes all package shipping", () => {
    const p = promo("FREESHIP");
    const t = computeTotals(groupBySeller(buildLines([item(1), item(16), item(3)], byId), p), p);
    expect(t.shipping).toBe(0);
    expect(t.total).toBe(847);
  });

  it("WELCOME15 only applies over EGP 1,000", () => {
    const p = promo("WELCOME15");
    const small = computeTotals(groupBySeller(buildLines([item(1)], byId), p), p);
    expect(small.discount).toBe(0);
    const big = computeTotals(groupBySeller(buildLines([item(28), item(16)], byId), p), p);
    expect(big.discount).toBeCloseTo(194.7, 2);
  });

  it("keeps the same product in different colors as separate lines", () => {
    const lines = buildLines([item(1, 1, 0), item(1, 1, 1)], byId);
    expect(new Set(lines.map((l) => l.key)).size).toBe(2);
    expect(lineKey(item(1))).toContain("|");
  });
});
