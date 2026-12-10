/**
 * Exports the storefront's demo catalog (products, sellers, reviews, photos) to
 * ../scripts/seed/demo-catalog.json, which scripts/seed-demo-catalog.mjs loads into the
 * real backend through its public API. Run: npm run export:catalog
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PRODUCTS } from "../src/data/products";
import { SEED_REVIEWS } from "../src/data/reviews";
import { CATEGORIES } from "../src/data/taxonomy";

const out = fileURLToPath(new URL("../../scripts/seed/demo-catalog.json", import.meta.url));
const publicPath = (src: string) => src.replace(/^\.?\//, "").replace(/^images\//, "images/");

const sellers = new Map<string, { key: string; storeName: string; location: string; description: string }>();
const products = PRODUCTS.map((p) => {
  sellers.set(p.seller.id, { key: p.seller.slug, storeName: p.seller.name, location: p.seller.location, description: `${p.seller.name}, ${p.seller.location}. Verified LittleNest seller.` });
  return {
    sku: `LN-${p.id.replace("p_", "")}`,
    name: p.name,
    description: `${p.shortDescription}\n\n${p.description}`.slice(0, 2000),
    price: p.price,
    stock: p.colors.reduce((s, c) => s + c.stock, 0),
    category: CATEGORIES.find((c) => c.id === p.categoryId)!.name,
    minAgeMonths: p.minAgeMonths,
    maxAgeMonths: p.maxAgeMonths,
    ageBand: p.ageGroupId,
    hasSmallParts: p.hasSmallParts,
    materials: p.materials,
    seller: p.seller.slug,
    // Main photo of every colour, then the first colour's extra views (paths under frontend/public).
    images: [...new Set([...p.colors.map((c) => c.images[0]), ...p.colors[0].images.slice(1)])].map((src) => `frontend/public/${publicPath(src.replace(/^.*?\/images\//, "images/"))}`),
    reviews: SEED_REVIEWS.filter((r) => r.productId === p.id).map((r) => ({ rating: r.rating, title: r.title, comment: r.body })),
  };
});

writeFileSync(out, JSON.stringify({ generatedFrom: "frontend/src/data", sellers: [...sellers.values()], products }, null, 2) + "\n");
console.log(`Wrote ${products.length} products and ${sellers.size} sellers to ${out}`);
