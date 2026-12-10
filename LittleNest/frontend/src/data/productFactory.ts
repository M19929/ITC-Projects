import type { ColorVariant, Product } from "@/types";
import photoManifest from "./photoManifest.json";
import { asset } from "@/utils/asset";
import { slugify } from "@/utils/format";
import { SELLERS } from "./taxonomy";

/** Which photo files exist per product and colour (written by scripts/build-product-photos.py). */
const MANIFEST = photoManifest as Record<string, Record<string, string[]>>;

/** Image naming convention: /images/products/<product-slug>/<color-slug>-<photo|view2|…>.jpg */
export const productImagePath = (productSlug: string, colorSlug: string, view: string) =>
  asset(`/images/products/${productSlug}/${colorSlug}-${view}.jpg`);

type ColorSeed = [name: string, hex: string, stock: number, swatch?: string[]];

export interface ProductSeed
  extends Omit<Product, "id" | "slug" | "seller" | "colors" | "ratingBreakdown" | "currency" | "isNew" | "createdAt"> {
  n: number;
  sellerKey: keyof typeof SELLERS;
  colorSeeds: ColorSeed[];
  daysAgo: number;
}

/** Spreads reviews across stars so the breakdown matches the average rating. */
export function ratingBreakdown(rating: number, count: number): Product["ratingBreakdown"] {
  const five = Math.max(0, Math.min(1, (rating - 4) / 1)) * 0.85;
  const weights = [five, 1 - five - 0.12, 0.07, 0.03, 0.02];
  const counts = weights.map((w) => Math.round(Math.max(0, w) * count));
  counts[0] += count - counts.reduce((a, b) => a + b, 0);
  return { "5": counts[0], "4": counts[1], "3": counts[2], "2": counts[3], "1": counts[4] };
}

const BASE_DATE = Date.UTC(2026, 10, 28);

export function buildProduct(seed: ProductSeed): Product {
  const { n, sellerKey, colorSeeds, daysAgo, ...rest } = seed;
  const slug = slugify(seed.name);
  const colors: ColorVariant[] = colorSeeds.map(([name, hex, stock, swatch]) => {
    const cs = slugify(name);
    return {
      id: `${slug}--${cs}`,
      name,
      hex,
      swatch,
      stock,
      sku: `LN-${String(n).padStart(3, "0")}-${cs.slice(0, 3).toUpperCase()}`,
      images: (MANIFEST[slug]?.[cs] ?? ["photo"]).map((v) => productImagePath(slug, cs, v)),
    };
  });
  return {
    ...rest,
    id: `p_${String(n).padStart(3, "0")}`,
    slug,
    currency: "EGP",
    seller: SELLERS[sellerKey],
    colors,
    ratingBreakdown: ratingBreakdown(seed.rating, seed.reviewCount),
    isNew: daysAgo <= 21,
    createdAt: new Date(BASE_DATE - daysAgo * 86_400_000).toISOString(),
  };
}
