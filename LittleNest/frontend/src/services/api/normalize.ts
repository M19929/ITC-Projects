/**
 * Response normalisers for the real backend. They fill safe defaults for any
 * field a server might omit (null lists, missing images…) so one incomplete
 * record can't crash a page. The mock adapter already returns complete data.
 */
import type { Order, Paginated, Product, Review } from "@/types";

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);

export function normalizeProduct(raw: Partial<Product>): Product {
  const p = raw as Product;
  const colors = arr<Product["colors"][number]>(p.colors).map((c, i) => ({
    ...c,
    id: str(c.id, `${p.id}-c${i}`),
    name: str(c.name, "Default"),
    hex: str(c.hex, "#E6F2F0"),
    images: arr<string>(c.images).filter((s) => typeof s === "string"),
    stock: num(c.stock),
    sku: str(c.sku),
  }));
  return {
    ...p,
    name: str(p.name, "Untitled product"),
    shortDescription: str(p.shortDescription),
    description: str(p.description, str(p.shortDescription)),
    price: num(p.price),
    currency: "EGP",
    rating: num(p.rating),
    reviewCount: num(p.reviewCount),
    ratingBreakdown: p.ratingBreakdown ?? { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
    minAgeMonths: num(p.minAgeMonths),
    maxAgeMonths: num(p.maxAgeMonths, 144),
    ageGroupId: p.ageGroupId ?? "0-12m",
    materials: arr(p.materials),
    specs: arr(p.specs),
    care: arr(p.care),
    usage: arr(p.usage),
    certifications: arr(p.certifications),
    sizes: arr(p.sizes),
    tags: arr(p.tags),
    hasSmallParts: Boolean(p.hasSmallParts),
    // Every product needs at least one colour for the gallery and cart.
    colors: colors.length ? colors : [{ id: `${p.id}-default`, name: "Default", hex: "#E6F2F0", images: [], stock: 0, sku: "" }],
  };
}

export const normalizeProducts = (list: unknown) => arr<Partial<Product>>(list).map(normalizeProduct);

export function normalizePage(raw: Partial<Paginated<Product>> | undefined): Paginated<Product> {
  const items = normalizeProducts(raw?.items);
  return { items, total: num(raw?.total, items.length), page: num(raw?.page, 1), pageSize: num(raw?.pageSize, items.length || 1) };
}

export const normalizeReviews = (list: unknown): Review[] =>
  arr<Review>(list).map((r) => ({ ...r, author: str(r.author, "Parent"), title: str(r.title), body: str(r.body), rating: num(r.rating, 5) }));

export const normalizeOrders = (list: unknown): Order[] =>
  arr<Order>(list).map((o) => ({ ...o, sellerOrders: arr<Order["sellerOrders"][number]>(o.sellerOrders).map((so) => ({ ...so, items: arr(so.items) })) }));
