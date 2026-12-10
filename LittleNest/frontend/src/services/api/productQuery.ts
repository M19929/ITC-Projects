import type { Paginated, Product, ProductQuery } from "@/types";

/**
 * Catalog filtering, sorting and paging shared by both adapters, so the shop behaves the same
 * against the mock and against the real API (which returns the whole active catalog once,
 * cached for a short time, and leaves the shop's rich filters to the client).
 */
export function applyProductQuery(all: Product[], q: ProductQuery = {}): Paginated<Product> {
  const term = q.q?.trim().toLowerCase();
  const items = all.filter(
    (p) =>
      (!q.categoryId || q.categoryId === "all" || p.categoryId === q.categoryId) &&
      (!q.ageGroupId || q.ageGroupId === "all" || p.ageGroupId === q.ageGroupId) &&
      (!q.gender || q.gender === "all" || p.gender === q.gender) &&
      (q.maxPrice === undefined || p.price <= q.maxPrice) &&
      (!q.noSmallParts || !p.hasSmallParts) &&
      (!q.sellerId || p.seller.id === q.sellerId) &&
      (!term ||
        [p.name, p.seller.name, p.categoryId, p.shortDescription, ...p.tags, ...p.colors.map((c) => c.name)]
          .join(" ")
          .toLowerCase()
          .includes(term)),
  );
  const sorters: Record<string, (a: Product, b: Product) => number> = {
    "price-asc": (a, b) => a.price - b.price,
    "price-desc": (a, b) => b.price - a.price,
    rating: (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount,
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    featured: (a, b) => Number(b.tags.includes("bestseller")) - Number(a.tags.includes("bestseller")) || b.reviewCount - a.reviewCount,
  };
  const sorted = [...items].sort(sorters[q.sort ?? "featured"]);
  const pageSize = q.pageSize ?? 60;
  const page = q.page ?? 1;
  return { items: sorted.slice((page - 1) * pageSize, page * pageSize), total: sorted.length, page, pageSize };
}
