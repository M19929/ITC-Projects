/**
 * Request normalisers. Every mutation in endpoints.ts passes its payload through
 * one of these before it reaches the mock adapter or the real backend, so the
 * server always receives trimmed, length-capped, markup-free, well-typed data.
 * (The backend must still validate on its side; this is defence in depth.)
 */
import { AGE_GROUPS, CATEGORIES } from "@/data/taxonomy";
import type {
  AssistantQuery,
  CategoryId,
  ChildProfile,
  CreateOrderInput,
  LoginInput,
  NewAddressInput,
  NewChildInput,
  NewReviewInput,
  ProductQuery,
  ProductSort,
  ProfileInput,
  RegisterInput,
  SellerProductInput,
  StoreProfileInput,
} from "@/types";
import {
  cleanDate,
  cleanEmail,
  cleanHex,
  cleanId,
  cleanImageSrc,
  cleanInt,
  cleanList,
  cleanMultiline,
  cleanNumber,
  cleanPhone,
  cleanSearch,
  cleanText,
} from "@/utils/sanitize";

const CATEGORY_IDS = new Set<string>(CATEGORIES.map((c) => c.id));
const AGE_IDS = new Set<string>(AGE_GROUPS.map((a) => a.id));
const SORTS = new Set<ProductSort>(["featured", "newest", "price-asc", "price-desc", "rating"]);
const oneOf = <T extends string>(value: unknown, allowed: Set<string>, fallback: T): T => (typeof value === "string" && allowed.has(value) ? (value as T) : fallback);

export const clean = {
  productQuery(q: ProductQuery): ProductQuery {
    return {
      q: q.q ? cleanSearch(q.q) || undefined : undefined,
      categoryId: q.categoryId && q.categoryId !== "all" ? oneOf<CategoryId>(q.categoryId, CATEGORY_IDS, "clothing") : q.categoryId,
      ageGroupId: q.ageGroupId && q.ageGroupId !== "all" ? oneOf(q.ageGroupId, AGE_IDS, "0-12m") : q.ageGroupId,
      gender: q.gender && ["all", "Unisex", "Boys", "Girls"].includes(q.gender) ? q.gender : undefined,
      maxPrice: q.maxPrice !== undefined ? cleanNumber(q.maxPrice, 0, 1_000_000) : undefined,
      noSmallParts: q.noSmallParts ? true : undefined,
      sellerId: q.sellerId ? cleanId(q.sellerId) : undefined,
      sort: q.sort ? oneOf<ProductSort>(q.sort, SORTS as Set<string>, "featured") : undefined,
      page: q.page !== undefined ? cleanInt(q.page, 1, 10_000, 1) : undefined,
      pageSize: q.pageSize !== undefined ? cleanInt(q.pageSize, 1, 500, 60) : undefined,
    };
  },

  ids: (ids: string[]) => [...new Set(ids.map(cleanId).filter(Boolean))].slice(0, 200),

  review: (r: NewReviewInput): NewReviewInput => ({
    rating: cleanInt(r.rating, 1, 5, 5),
    title: cleanText(r.title, 80),
    body: cleanMultiline(r.body, 1000),
    childAge: cleanText(r.childAge, 20) || undefined,
  }),

  login: (i: LoginInput): LoginInput => ({ email: cleanEmail(i.email), password: typeof i.password === "string" ? i.password.slice(0, 200) : "", remember: Boolean(i.remember) }),

  register: (i: RegisterInput): RegisterInput => ({
    name: cleanText(i.name, 60),
    email: cleanEmail(i.email),
    phone: cleanPhone(i.phone) || undefined,
    password: typeof i.password === "string" ? i.password.slice(0, 200) : "",
    role: i.role === "seller" ? "seller" : "customer",
    storeName: i.role === "seller" ? cleanText(i.storeName, 60) : undefined,
    specialty: i.role === "seller" ? cleanText(i.specialty, 80) || undefined : undefined,
  }),

  profile: (i: ProfileInput): ProfileInput => ({ name: cleanText(i.name, 60), phone: cleanPhone(i.phone) || undefined }),

  child: (i: NewChildInput): NewChildInput => ({
    name: cleanText(i.name, 40),
    dob: cleanDate(i.dob),
    gender: i.gender === "Female" || i.gender === "Male" ? i.gender : undefined,
    // Identity stores interests as one string (max 500).
    interests: cleanList(i.interests, 10, 40),
  }),

  /** Limits match the Identity API (AddressRequest). */
  address: (i: NewAddressInput): NewAddressInput => ({
    street: cleanText(i.street, 150),
    buildingNumber: cleanText(i.buildingNumber, 20),
    apartmentNumber: cleanText(i.apartmentNumber, 20) || undefined,
    city: cleanText(i.city, 100),
    postalCode: cleanText(i.postalCode, 20) || undefined,
  }),

  order: (i: CreateOrderInput): CreateOrderInput => ({
    addressId: cleanId(i.addressId),
    paymentMethod: i.paymentMethod === "card" ? "card" : "cod",
    promoCode: i.promoCode ? cleanText(i.promoCode, 20).toUpperCase().replace(/[^A-Z0-9]/g, "") || undefined : undefined,
    items: i.items.slice(0, 100).map((it) => ({ productId: cleanId(it.productId), colorId: cleanId(it.colorId), size: cleanText(it.size, 12), quantity: cleanInt(it.quantity, 1, 20, 1) })),
    cardLast4: i.cardLast4 && /^\d{4}$/.test(i.cardLast4) ? i.cardLast4 : undefined,
  }),

  promo: (code: string) => cleanText(code, 20).toUpperCase().replace(/[^A-Z0-9]/g, ""),

  child_ref: (c: ChildProfile | null | undefined): ChildProfile | null =>
    c ? { id: cleanId(c.id), name: cleanText(c.name, 40), dob: cleanDate(c.dob), interests: cleanList(c.interests, 10, 30) } : null,

  assistant: (q: AssistantQuery): AssistantQuery => ({ message: cleanText(q.message, 500), child: clean.child_ref(q.child) }),

  store: (i: StoreProfileInput): StoreProfileInput => ({ name: cleanText(i.name, 60), location: cleanText(i.location, 60), about: cleanMultiline(i.about, 240) || undefined }),

  sellerProduct: (i: SellerProductInput): SellerProductInput => ({
    name: cleanText(i.name, 80),
    shortDescription: cleanText(i.shortDescription, 160),
    price: Math.round(cleanNumber(i.price, 0, 500_000, 0) * 100) / 100,
    categoryId: oneOf<CategoryId>(i.categoryId, CATEGORY_IDS, "educational-toys"),
    minAgeMonths: cleanInt(i.minAgeMonths, 0, 168),
    maxAgeMonths: cleanInt(i.maxAgeMonths, 0, 168),
    materials: (Array.isArray(i.materials) ? i.materials : []).slice(0, 6).map((m) => ({ name: cleanText(m.name, 40), percent: cleanNumber(m.percent, 0, 100) })).filter((m) => m.name),
    hasSmallParts: Boolean(i.hasSmallParts),
    sizes: cleanList(i.sizes, 12, 12),
    colors: (Array.isArray(i.colors) ? i.colors : []).slice(0, 6).map((c) => ({
      id: c.id ? cleanId(c.id) : undefined,
      name: cleanText(c.name, 30),
      hex: cleanHex(c.hex),
      stock: Number.isInteger(c.stock) ? cleanInt(c.stock, 0, 100_000) : -1,
      image: cleanImageSrc(c.image),
    })),
    expectedStock: Number.isInteger(i.expectedStock) ? cleanInt(i.expectedStock, 0, Number.MAX_SAFE_INTEGER) : undefined,
  }),

  stockPatch: (p: { price?: number; stock?: Record<string, number> }) => ({
    price: p.price !== undefined ? Math.round(cleanNumber(p.price, 0, 10_000, 0) * 100) / 100 : undefined,
    stock: p.stock ? Object.fromEntries(Object.entries(p.stock).map(([k, v]) => [cleanId(k), Number.isInteger(v) ? cleanInt(v, 0, 100_000) : -1])) : undefined,
  }),
};
