/** Shapes mirror the JSON payloads expected from the backend REST API. */

export type CategoryId =
  | "clothing"
  | "educational-toys"
  | "baby-care"
  | "feeding"
  | "shoes"
  | "school-supplies"
  | "nursery"
  | "travel";

/** The store's age bands, youngest first: Newborns → Toddlers → Preschool → Kids. */
export type AgeGroupId = "0-12m" | "1-3y" | "3-5y" | "6-9y";
export type Gender = "Unisex" | "Boys" | "Girls";

export interface Category {
  id: CategoryId;
  name: string;
  description: string;
}

export interface AgeGroup {
  id: AgeGroupId;
  /** "Toddlers · 1–3y" */
  label: string;
  /** "Toddlers" */
  name: string;
  /** "1–3y" */
  band: string;
  minMonths: number;
  maxMonths: number;
}

export interface SellerSummary {
  id: string;
  name: string;
  slug: string;
  location: string;
  rating: number;
  verified: boolean;
}

export interface Material {
  name: string;
  percent: number;
}

export interface ProductSpec {
  label: string;
  value: string;
}

/** One selectable color. Each color carries its own gallery so the UI can swap images. */
export interface ColorVariant {
  id: string;
  name: string;
  hex: string;
  /** Optional multi-color swatch (for example a rainbow toy). */
  swatch?: string[];
  /** Gallery for this color: the main photo first, then any genuinely different views. */
  images: string[];
  stock: number;
  sku: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  currency: "EGP";
  categoryId: CategoryId;
  ageGroupId: AgeGroupId;
  minAgeMonths: number;
  maxAgeMonths: number;
  gender: Gender;
  seller: SellerSummary;
  rating: number;
  reviewCount: number;
  /** Count of reviews per star, keys "1"…"5". */
  ratingBreakdown: Record<"1" | "2" | "3" | "4" | "5", number>;
  materials: Material[];
  specs: ProductSpec[];
  care: string[];
  usage: string[];
  certifications: string[];
  hasSmallParts: boolean;
  sizes: string[];
  colors: ColorVariant[];
  tags: string[];
  isNew: boolean;
  createdAt: string;
}

export type ProductSort = "featured" | "newest" | "price-asc" | "price-desc" | "rating";

export interface ProductQuery {
  q?: string;
  categoryId?: CategoryId | "all";
  ageGroupId?: AgeGroupId | "all";
  gender?: Gender | "all";
  maxPrice?: number;
  noSmallParts?: boolean;
  sellerId?: string;
  sort?: ProductSort;
  page?: number;
  pageSize?: number;
}

export interface Review {
  id: string;
  productId: string;
  author: string;
  rating: number;
  title: string;
  body: string;
  childAge?: string;
  verifiedPurchase: boolean;
  createdAt: string;
  /** Set on reviews posted during this visit (the product's reviewCount doesn't include them yet). */
  postedNow?: boolean;
}

export interface NewReviewInput {
  rating: number;
  title: string;
  body: string;
  childAge?: string;
}
