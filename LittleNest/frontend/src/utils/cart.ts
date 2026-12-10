import { money } from "./format";
import { FREE_SHIPPING_THRESHOLD, SHIPPING_PER_PACKAGE } from "@/data/promos";
import type { CartItem, CartLine, CartTotals, Product, Promo, SellerPackage } from "@/types";

export const lineKey = (i: Pick<CartItem, "productId" | "colorId" | "size">) => `${i.productId}|${i.colorId}|${i.size}`;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Join stored cart items with products; items whose product disappeared are dropped. */
export function buildLines(items: CartItem[], products: Map<string, Product>): CartLine[] {
  return items.flatMap((item) => {
    const product = products.get(item.productId);
    if (!product) return [];
    return [{ ...item, key: lineKey(item), product, unitPrice: product.price, lineTotal: round2(product.price * item.quantity) }];
  });
}

/** Each seller ships its own package. */
export function groupBySeller(lines: CartLine[], promo?: Promo | null): SellerPackage[] {
  const map = new Map<string, SellerPackage>();
  for (const line of lines) {
    const s = line.product.seller;
    const pkg = map.get(s.id) ?? { sellerId: s.id, sellerName: s.name, lines: [], subtotal: 0, shipping: 0 };
    pkg.lines.push(line);
    pkg.subtotal = round2(pkg.subtotal + line.lineTotal);
    map.set(s.id, pkg);
  }
  return [...map.values()].map((pkg) => ({
    ...pkg,
    shipping: promo?.kind === "free-shipping" || pkg.subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_PER_PACKAGE,
  }));
}

/** Returns an error message when the promo can't be used with this subtotal. */
export function promoProblem(promo: Promo, subtotal: number): string | null {
  if (promo.minSubtotal && subtotal < promo.minSubtotal)
    return `${promo.code} needs a subtotal of at least ${money(promo.minSubtotal)}.`;
  return null;
}

export function computeTotals(packages: SellerPackage[], promo?: Promo | null): CartTotals {
  const subtotal = round2(packages.reduce((s, p) => s + p.subtotal, 0));
  const shipping = round2(packages.reduce((s, p) => s + p.shipping, 0));
  const itemCount = packages.reduce((s, p) => s + p.lines.reduce((n, l) => n + l.quantity, 0), 0);
  let discount = 0;
  if (promo && !promoProblem(promo, subtotal)) {
    if (promo.kind === "percent") discount = round2((subtotal * promo.value) / 100);
    if (promo.kind === "fixed") discount = Math.min(subtotal, promo.value);
  }
  return { itemCount, subtotal, shipping, discount, total: round2(Math.max(0, subtotal + shipping - discount)) };
}
