/**
 * Live adapter: the storefront's API surface implemented on the real LittleNest backends.
 *
 *   Identity  (VITE_IDENTITY_API)  auth, profile, addresses, children, seller onboarding, wishlist
 *   Commerce  (VITE_COMMERCE_API)  catalog, reviews, cart, orders, seller workspace, inventory, admin
 *   AI        (VITE_AI_API)        assistant chat, comparison, suitability, safety & fabric analysis
 *
 * Every function mirrors the mock adapter (same inputs, same outputs), so pages never know which one
 * runs. Backend DTOs are mapped to the storefront's types here and nowhere else.
 */
import { AGE_GROUPS, CATEGORIES, ageGroupForMonths } from "@/data/taxonomy";
import { ratingBreakdown } from "@/data/productFactory";
import type {
  AdminOverview,
  AdminUser,
  AgeGroupId,
  AssistantQuery,
  AssistantReply,
  AuthSession,
  Category,
  CategoryId,
  ChildProfile,
  CompareInsight,
  CreateOrderInput,
  ProductInsight,
  LoginInput,
  NewAddressInput,
  NewChildInput,
  NewReviewInput,
  Order,
  OrderStep,
  Paginated,
  Product,
  ProductQuery,
  ProfileInput,
  Promo,
  RegisterInput,
  Review,
  SellerAccount,
  SellerOrderRow,
  SellerProductInput,
  SellerStats,
  SellerStatus,
  StoreProfileInput,
  User,
  Address,
} from "@/types";
import { toAddress } from "@/utils/address";
import { compareInsights, productInsight, recommend } from "@/utils/ai";
import { ageRangeLabel, slugify } from "@/utils/format";
import { canonicalMaterial } from "@/utils/materials";
import { AI_API_URL, COMMERCE_API_URL, IDENTITY_API_URL } from "../config";
import { ApiError, request, tokenStore } from "../http";
import { applyProductQuery } from "../productQuery";
import type {
  ApiAddress,
  ApiAdminSellerOrder,
  ApiAgeGroup,
  ApiAiChat,
  ApiAiCompare,
  ApiAiFabric,
  ApiAiSafety,
  ApiAiSuitability,
  ApiAuthResponse,
  ApiCategory,
  ApiChild,
  ApiInventory,
  ApiMaterial,
  ApiOrderDetails,
  ApiOrderItem,
  ApiOrderSummary,
  ApiProduct,
  ApiReview,
  ApiSeller,
  ApiSellerApplication,
  ApiSellerOrder,
  ApiShipment,
  ApiStorefrontProduct,
  ApiUser,
  ApiWishlist,
} from "./contracts";

// ───────────── transport ─────────────

const identity = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>(path, { base: IDENTITY_API_URL, signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { base: IDENTITY_API_URL, method: "POST", body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { base: IDENTITY_API_URL, method: "PUT", body }),
  del: <T>(path: string) => request<T>(path, { base: IDENTITY_API_URL, method: "DELETE" }),
};
const commerce = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>(path, { base: COMMERCE_API_URL, signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { base: COMMERCE_API_URL, method: "POST", body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { base: COMMERCE_API_URL, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { base: COMMERCE_API_URL, method: "PATCH", body }),
  del: <T>(path: string) => request<T>(path, { base: COMMERCE_API_URL, method: "DELETE" }),
};

const ai = {
  get: <T>(path: string) => request<T>(path, { base: AI_API_URL }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { base: AI_API_URL, method: "POST", body }),
};
/** The AI service is optional at runtime: if it can't be reached, the storefront uses its built-in rules. */
const aiOffline = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status === 502 || e.status === 503 || e.status === 504);

const unsupported = (what: string): never => {
  throw new ApiError({ status: 501, title: `${what} isn't available yet.`, code: "not_supported" });
};

/** Re-keys backend field errors (camelCase DTO names) to the storefront form's field names. */
function remapFieldErrors<T>(promise: Promise<T>, map: Record<string, string>): Promise<T> {
  return promise.catch((e: unknown) => {
    if (e instanceof ApiError && e.fieldErrors) {
      const errors = Object.fromEntries(Object.entries(e.fieldErrors).map(([k, v]) => [map[k] ?? k, v]));
      throw new ApiError({ status: e.status, title: e.message, code: e.code, errors });
    }
    throw e;
  });
}

// ───────────── reference data (cached per page load) ─────────────

let referenceCache: Promise<{ categories: ApiCategory[]; materials: ApiMaterial[]; ageGroups: ApiAgeGroup[] }> | null = null;
function reference() {
  referenceCache ??= Promise.all([
    commerce.get<ApiCategory[]>("/api/v1/categories"),
    commerce.get<ApiMaterial[]>("/api/v1/materials"),
    commerce.get<ApiAgeGroup[]>("/api/v1/age-groups"),
  ]).then(([categories, materials, ageGroups]) => ({ categories, materials, ageGroups }));
  referenceCache.catch(() => (referenceCache = null));
  return referenceCache;
}

/** Backend category name → storefront category id ("Nursery & Sleep" → "nursery"). */
function categoryIdFor(name: string | null): CategoryId {
  const n = (name ?? "").toLowerCase();
  return CATEGORIES.find((c) => c.name.toLowerCase() === n)?.id ?? CATEGORIES.find((c) => n.includes(c.name.toLowerCase().split(" ")[0]))?.id ?? "baby-care";
}

async function backendCategoryId(id: CategoryId): Promise<number> {
  const { categories } = await reference();
  const name = CATEGORIES.find((c) => c.id === id)?.name.toLowerCase();
  const match = categories.find((c) => c.categoryName.toLowerCase() === name);
  if (!match) throw new ApiError({ status: 422, title: "That category isn't set up on the server yet.", code: "validation_failed", errors: { categoryId: ["Unknown category"] } });
  return match.categoryId;
}

/** Backend age group name ("Toddlers (1-3 years)") → storefront band id. */
/** The product's band: the youngest linked age group the app knows, else derived from its minimum age. */
function bandFor(groups: { groupName: string }[], minMonths: number): AgeGroupId {
  const names = groups.map((g) => g.groupName.toLowerCase());
  const band = AGE_GROUPS.find((a) => names.some((n) => n.startsWith(a.name.toLowerCase())));
  return band ? band.id : ageGroupForMonths(minMonths);
}

// ───────────── products ─────────────

const productId = (id: number) => String(id);
const sellerKey = (id: number) => `s_${id}`;
const numericId = (id: string) => {
  const m = id.match(/(\d+)$/);
  if (!m) throw new ApiError({ status: 404, title: "We couldn't find that product.", code: "not_found" });
  return Number(m[1]);
};

function splitDescription(text: string | null) {
  const full = (text ?? "").trim();
  const [first, ...rest] = full.split(/\n\s*\n/);
  return { short: first || full, long: rest.join("\n\n").trim() || full };
}

function toProduct(p: ApiStorefrontProduct | ApiProduct): Product {
  // Only the storefront projection carries age groups, materials and ratings.
  const sf = "ageGroups" in p ? (p as ApiStorefrontProduct) : null;
  const id = productId(p.productId);
  const slug = `${slugify(p.productName)}-${p.productId}`;
  const min = p.minAgeMonths ?? 0;
  const max = p.maxAgeMonths ?? 144;
  const { short, long } = splitDescription(p.description);
  const created = (sf?.createdAt ?? new Date(0).toISOString());
  const rating = sf?.averageRating ?? 0;
  const reviews = sf?.reviewCount ?? 0;
  // Every product DTO carries the real store name; never fall back to the viewer's own store.
  const storeName = p.storeName?.trim() || "LittleNest seller";
  return {
    id,
    slug,
    name: p.productName,
    shortDescription: short,
    description: long,
    price: p.price,
    currency: "EGP",
    categoryId: categoryIdFor(p.categoryName),
    ageGroupId: bandFor(sf?.ageGroups ?? [], min),
    minAgeMonths: min,
    maxAgeMonths: max,
    gender: "Unisex",
    seller: { id: sellerKey(p.sellerId), name: storeName, slug: slugify(storeName), location: "", rating: 0, verified: true },
    rating,
    reviewCount: reviews,
    ratingBreakdown: reviews ? ratingBreakdown(rating, reviews) : { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
    materials: (sf?.materials ?? []).map((m) => ({ name: m.materialName, percent: Number(m.percentage) })),
    specs: [
      { label: "Recommended age", value: ageRangeLabel(min, max) },
      ...(p.sku ? [{ label: "SKU", value: p.sku }] : []),
    ],
    care: ["Follow the care label on the product."],
    usage: [],
    certifications: [],
    hasSmallParts: sf?.hasSmallParts ?? false,
    sizes: [],
    colors: [{ id: `${id}--default`, name: "Default", hex: "#E6F2F0", images: p.imageUrls, stock: p.stockQuantity, sku: p.sku ?? "" }],
    tags: [],
    isNew: Date.now() - new Date(created).getTime() < 21 * 86_400_000,
    createdAt: created,
  };
}

let catalogCache: { at: number; items: Product[] } | null = null;
const CATALOG_TTL_MS = 30_000;
const invalidateCatalog = () => {
  catalogCache = null;
};

async function catalog(signal?: AbortSignal): Promise<Product[]> {
  if (catalogCache && Date.now() - catalogCache.at < CATALOG_TTL_MS) return catalogCache.items;
  const items = (await commerce.get<ApiStorefrontProduct[]>("/api/v1/storefront/products", signal)).map(toProduct);
  catalogCache = { at: Date.now(), items };
  return items;
}

export async function listProducts(q: ProductQuery = {}): Promise<Paginated<Product>> {
  return applyProductQuery(await catalog(), q);
}

export async function getProduct(idOrSlug: string): Promise<Product> {
  return toProduct(await commerce.get<ApiStorefrontProduct>(`/api/v1/storefront/products/${numericId(idOrSlug)}`));
}

export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  // Curated picks (home showcase) use the catalog ids "p_056"; in the database they are SKU "LN-056".
  if (ids.some((i) => /^p_\d+$/.test(i))) {
    const all = await catalog();
    const bySku = new Map(all.map((p) => [p.colors[0]?.sku, p]));
    ids = ids.map((i) => (/^p_\d+$/.test(i) ? bySku.get(`LN-${i.slice(2)}`)?.id ?? i : i));
  }
  const wanted = ids.map((i) => i.match(/^\d+$/)?.[0]).filter(Boolean) as string[];
  if (!wanted.length) return [];
  const cached = catalogCache?.items;
  if (cached && wanted.every((id) => cached.some((p) => p.id === id))) return wanted.map((id) => cached.find((p) => p.id === id)!);
  const list = (await commerce.get<ApiStorefrontProduct[]>(`/api/v1/storefront/products?ids=${wanted.join(",")}`)).map(toProduct);
  return wanted.map((id) => list.find((p) => p.id === id)).filter((p): p is Product => Boolean(p));
}

// ───────────── reviews ─────────────

const toReview = (r: ApiReview): Review => ({
  id: `rv_${r.reviewId}`,
  productId: productId(r.productId),
  author: r.author,
  rating: r.rating,
  title: r.title ?? "",
  body: r.comment,
  verifiedPurchase: r.verifiedPurchase,
  createdAt: r.createdAt ?? new Date().toISOString(),
});

export async function listReviews(id: string): Promise<Review[]> {
  return (await commerce.get<ApiReview[]>(`/api/v1/products/${numericId(id)}/reviews`)).map(toReview);
}

export async function createReview(id: string, input: NewReviewInput): Promise<Review> {
  const r = await remapFieldErrors(
    commerce.post<ApiReview>(`/api/v1/products/${numericId(id)}/reviews`, { rating: input.rating, title: input.title || null, comment: input.body }),
    { comment: "body" },
  );
  invalidateCatalog();
  return toReview(r);
}

// ───────────── promos (not offered by the real checkout) ─────────────

export async function validatePromo(): Promise<Promo> {
  return unsupported("Promo codes");
}

// ───────────── auth & profile ─────────────

function toUser(u: ApiUser): User {
  const status = u.seller?.approvalStatus.toLowerCase() as "pending" | "approved" | "rejected" | undefined;
  return {
    id: String(u.userId),
    name: u.fullName,
    email: u.email,
    phone: u.phone ?? undefined,
    role: u.role.toLowerCase() as User["role"],
    store: u.seller ? { id: sellerKey(u.seller.sellerId), name: u.seller.storeName, status } : undefined,
  };
}

const toSession = (r: ApiAuthResponse): AuthSession => ({ user: toUser(r.user), accessToken: r.accessToken, expiresAt: r.expiresAt });

export async function login(input: LoginInput): Promise<AuthSession> {
  return toSession(await identity.post<ApiAuthResponse>("/api/v1/auth/login", { email: input.email, password: input.password }));
}

export async function register(input: RegisterInput): Promise<AuthSession> {
  const res = await remapFieldErrors(
    identity.post<ApiAuthResponse>("/api/v1/auth/register", { fullName: input.name, email: input.email, password: input.password, phone: input.phone || null }),
    { fullName: "name" },
  );
  if (input.role !== "seller") return toSession(res);
  // Sellers: the account starts as a customer and applies for a store that an admin approves.
  tokenStore.set(res.accessToken);
  await identity.post<ApiSeller>("/api/v1/seller/application", { storeName: input.storeName, storeDescription: input.specialty || null });
  const user = await identity.get<ApiUser>("/api/v1/auth/me");
  return { user: toUser(user), accessToken: res.accessToken, expiresAt: res.expiresAt };
}

/** Re-issues the token with the current role (e.g. after a store is approved). */
export async function refreshSession(): Promise<AuthSession> {
  return toSession(await identity.post<ApiAuthResponse>("/api/v1/auth/refresh"));
}

export async function demoLogin(): Promise<AuthSession> {
  return unsupported("Demo sign-in");
}

/** Tokens are stateless JWTs: signing out forgets them on this device. */
export async function logout(): Promise<void> {}

export async function updateProfile(input: ProfileInput): Promise<User> {
  const me = tokenStore.user();
  return toUser(
    await remapFieldErrors(identity.put<ApiUser>("/api/v1/profile", { fullName: input.name, email: me?.email, phone: input.phone || null }), { fullName: "name" }),
  );
}

// ───────────── addresses ─────────────

const storedAddress = (a: ApiAddress) => ({
  id: String(a.addressId),
  street: a.street,
  buildingNumber: a.buildingNumber,
  apartmentNumber: a.apartmentNumber ?? undefined,
  city: a.city,
  postalCode: a.postalCode ?? undefined,
  isUsedByOrder: a.isUsedByOrder,
});

export async function listAddresses(): Promise<Address[]> {
  return (await identity.get<ApiAddress[]>("/api/v1/addresses")).map((a, i) => toAddress(storedAddress(a), i, tokenStore.user()));
}

export async function createAddress(input: NewAddressInput): Promise<Address> {
  const created = await identity.post<ApiAddress>("/api/v1/addresses", {
    city: input.city,
    street: input.street,
    buildingNumber: input.buildingNumber,
    apartmentNumber: input.apartmentNumber || null,
    postalCode: input.postalCode || null,
  });
  const all = await identity.get<ApiAddress[]>("/api/v1/addresses");
  const index = Math.max(0, all.findIndex((a) => a.addressId === created.addressId));
  return toAddress(storedAddress(created), index, tokenStore.user());
}

// ───────────── children ─────────────

const toChild = (c: ApiChild): ChildProfile => ({
  id: String(c.childId),
  name: c.childName,
  dob: c.dateOfBirth,
  interests: (c.interests ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  gender: c.gender ?? undefined,
});

const childBody = (input: NewChildInput) => {
  if (!input.gender) throw new ApiError({ status: 422, title: "Please choose girl or boy.", code: "validation_failed", errors: { gender: ["Required"] } });
  return { childName: input.name, dateOfBirth: input.dob, gender: input.gender, interests: input.interests.join(", ") || null };
};
const CHILD_FIELDS = { childName: "name", dateOfBirth: "dob" };

export async function listChildren(): Promise<ChildProfile[]> {
  return (await identity.get<ApiChild[]>("/api/v1/children")).map(toChild);
}

export async function createChild(input: NewChildInput): Promise<ChildProfile> {
  return toChild(await remapFieldErrors(identity.post<ApiChild>("/api/v1/children", childBody(input)), CHILD_FIELDS));
}

export async function updateChild(id: string, input: NewChildInput): Promise<ChildProfile> {
  return toChild(await remapFieldErrors(identity.put<ApiChild>(`/api/v1/children/${Number(id)}`, childBody(input)), CHILD_FIELDS));
}

export async function deleteChild(id: string): Promise<void> {
  await identity.del(`/api/v1/children/${Number(id)}`);
}

// ───────────── wishlist ─────────────

export async function getWishlist(): Promise<string[]> {
  return (await identity.get<ApiWishlist>("/api/v1/wishlist")).items.map((i) => productId(i.productId));
}

/** Makes the server wishlist equal `ids` (adds and removes the difference). */
export async function setWishlist(ids: string[]): Promise<string[]> {
  const current = await getWishlist();
  const wanted = ids.filter((id) => /^\d+$/.test(id));
  for (const id of wanted.filter((x) => !current.includes(x))) {
    // Out-of-stock or removed products can't be saved; skip them rather than failing the whole sync.
    await identity.post("/api/v1/wishlist/items", { productId: Number(id) }).catch((e: unknown) => {
      if (!(e instanceof ApiError) || e.status >= 500) throw e;
    });
  }
  for (const id of current.filter((x) => !wanted.includes(x))) await identity.del(`/api/v1/wishlist/items/${Number(id)}`).catch(() => undefined);
  return getWishlist();
}

// ───────────── AI service: assistant, comparison, product check ─────────────

/** A child id the AI service can use: only real (numeric) ids and only when signed in. */
const aiChildId = (child?: ChildProfile | null) => (child && tokenStore.get() && /^\d+$/.test(child.id) ? Number(child.id) : undefined);
/** The saved conversation continues while the same token is used (new sign-in = new conversation). */
let conversation: { token: string; id: number } | null = null;

export async function chat(query: AssistantQuery): Promise<AssistantReply> {
  if (!query.message.trim()) throw new ApiError({ status: 422, title: "Please type a question.", code: "validation_failed" });
  const token = tokenStore.get();
  try {
    const res = await ai.post<ApiAiChat>("/api/v1/ai/chat", {
      message: query.message,
      childId: aiChildId(query.child),
      conversationId: token && conversation?.token === token ? conversation.id : undefined,
    });
    if (token && res.conversationId) conversation = { token, id: res.conversationId };
    const products = await getProductsByIds(res.items.map((i) => String(i.productId)));
    const items = res.items
      .map((i) => ({ product: products.find((p) => p.id === String(i.productId))!, score: i.score, reasons: i.reasons }))
      .filter((r) => r.product);
    return {
      reply: res.reply,
      items,
      understood: {
        ageMonths: res.understood.ageMonths ?? undefined,
        budget: res.understood.budget ?? undefined,
        categories: res.understood.categories.filter((c): c is CategoryId => CATEGORIES.some((x) => x.id === c)),
        childName: res.understood.childName ?? undefined,
      },
      suggestions: res.suggestions,
      source: "ai-service",
    };
  } catch (e) {
    if (!aiOffline(e)) throw e;
    return { ...recommend(query.message, query.child, await catalog()), source: "local" };
  }
}

export async function compare(ids: string[], child?: ChildProfile | null): Promise<CompareInsight[]> {
  const wanted = ids.map((id) => id.match(/(\d+)$/)?.[1]).filter(Boolean).map(Number);
  try {
    return (await ai.post<ApiAiCompare>("/api/v1/ai/compare", { productIds: [...new Set(wanted)].slice(0, 4), childId: aiChildId(child) })).insights;
  } catch (e) {
    if (!aiOffline(e)) throw e;
    return compareInsights(await getProductsByIds(ids), child);
  }
}

export async function productCheck(product: Product, child?: ChildProfile | null): Promise<ProductInsight> {
  const id = numericId(product.id);
  const childId = aiChildId(child);
  try {
    const [fabric, safety, fit] = await Promise.all([
      ai.get<ApiAiFabric>(`/api/v1/ai/products/${id}/fabric`),
      ai.get<ApiAiSafety>(`/api/v1/ai/products/${id}/safety`),
      childId ? ai.post<ApiAiSuitability>("/api/v1/ai/suitability", { productId: id, childId }) : Promise.resolve(null),
    ]);
    return {
      fit: fit ? { status: fit.status, childName: fit.childName, reasons: fit.reasons } : child ? productInsight(product, child).fit : null,
      fabric: fabric.summary,
      safety: safety.summary,
      notice: safety.notice,
      source: "ai-service",
    };
  } catch (e) {
    if (!aiOffline(e)) throw e;
    return productInsight(product, child);
  }
}

// ───────────── orders ─────────────

/** shippingStatus / sellerOrder status → storefront step (0 placed · 1 shipped · 2 in transit · 3 delivered). */
function stepFor(status: string): OrderStep {
  switch (status) {
    case "Shipped":
    case "PartiallyShipped":
    case "Processing":
      return 1;
    case "InTransit":
      return 2;
    case "Delivered":
    case "PartiallyDelivered":
      return status === "Delivered" ? 3 : 2;
    default:
      return 0;
  }
}
const SHIPPING_FOR_STEP = ["Pending", "Shipped", "InTransit", "Delivered"] as const;

const toItem = (i: ApiOrderItem) => ({
  productId: productId(i.productId),
  name: i.productName,
  colorId: `${i.productId}--default`,
  colorName: "Default",
  size: "",
  quantity: i.quantity,
  unitPrice: i.unitPrice,
  image: i.imageUrl ?? "",
});

function toOrder(o: ApiOrderDetails): Order {
  const method = o.payments[0]?.paymentMethod ?? "CashOnDelivery";
  return {
    id: String(o.orderId),
    number: `LN-${o.orderId}`,
    createdAt: o.orderDate ?? new Date().toISOString(),
    subtotal: o.totalAmount,
    shipping: 0,
    discount: 0,
    total: o.totalAmount,
    paymentMethod: method === "CashOnDelivery" ? "cod" : "card",
    addressId: String(o.addressId),
    sellerOrders: o.sellerOrders.map((so) => ({
      id: String(so.sellerOrderId),
      sellerId: sellerKey(so.sellerId),
      sellerName: so.storeName,
      items: so.items.map(toItem),
      subtotal: so.subtotal,
      shipping: 0,
      step: stepFor(so.status),
      trackingCode: so.shipments.find((s) => s.trackingNumber)?.trackingNumber ?? undefined,
      cancelled: so.status === "Cancelled",
    })),
  };
}

export async function listOrders(): Promise<Order[]> {
  const summaries = (await commerce.get<ApiOrderSummary[]>("/api/v1/orders")).slice(0, 20);
  const details = await Promise.all(summaries.map((s) => commerce.get<ApiOrderDetails>(`/api/v1/orders/${s.orderId}`)));
  return details.map(toOrder);
}

/**
 * Checkout: the server places the order from the user's server-side cart, so the browser cart is copied
 * there first (cleared, then each line added), then POST /orders. Card details never leave the browser:
 * the order records the payment method and the payment stays Pending until confirmed by an admin/provider.
 */
export async function createOrder(input: CreateOrderInput): Promise<Order> {
  if (!input.items.length) throw new ApiError({ status: 422, title: "Your cart is empty.", code: "cart_empty" });
  await commerce.del("/api/v1/cart");
  const quantities = new Map<number, number>();
  for (const it of input.items) quantities.set(numericId(it.productId), (quantities.get(numericId(it.productId)) ?? 0) + it.quantity);
  for (const [id, quantity] of quantities) await commerce.post("/api/v1/cart/items", { productId: id, quantity });
  const order = await commerce.post<ApiOrderDetails>("/api/v1/orders", {
    addressId: Number(input.addressId),
    paymentMethod: input.paymentMethod === "card" ? "CreditCard" : "CashOnDelivery",
  });
  invalidateCatalog(); // stock changed
  return toOrder(order);
}

// ───────────── seller ─────────────

const approval = (s: string) => s.toLowerCase() as SellerStatus;

function toSellerAccount(s: ApiSeller | ApiSellerApplication): SellerAccount {
  const me = tokenStore.user();
  const app = "userId" in s ? (s as ApiSellerApplication) : null;
  return {
    id: sellerKey(s.sellerId),
    name: s.storeName,
    slug: slugify(s.storeName),
    owner: app?.fullName ?? me?.name ?? "",
    email: app?.email ?? me?.email ?? "",
    location: "",
    about: s.storeDescription ?? undefined,
    status: approval(s.approvalStatus),
    rating: 0,
    verified: s.approvalStatus === "Approved",
    joinedAt: (s.createdAt ?? new Date().toISOString()).slice(0, 10),
  };
}

export async function getStore(): Promise<SellerAccount> {
  return toSellerAccount(await identity.get<ApiSeller>("/api/v1/seller"));
}

export async function applyForStore(input: StoreProfileInput): Promise<SellerAccount> {
  return toSellerAccount(
    await remapFieldErrors(identity.post<ApiSeller>("/api/v1/seller/application", { storeName: input.name, storeDescription: input.about || null }), { storeName: "name" }),
  );
}

export async function updateStore(input: StoreProfileInput): Promise<SellerAccount> {
  return toSellerAccount(
    await remapFieldErrors(identity.put<ApiSeller>("/api/v1/seller/store", { storeName: input.name, storeDescription: input.about || null }), { storeName: "name" }),
  );
}

/** Seller products: the active ones come from the storefront read model (materials, ratings…), inactive ones from /seller/products. */
export async function listMyProducts(): Promise<Product[]> {
  const mine = await commerce.get<ApiProduct[]>("/api/v1/seller/products");
  const activeIds = mine.filter((p) => p.isActive).map((p) => p.productId);
  const rich = activeIds.length ? await commerce.get<ApiStorefrontProduct[]>(`/api/v1/storefront/products?ids=${activeIds.join(",")}`) : [];
  return mine
    .filter((p) => p.isActive)
    .map((p) => toProduct(rich.find((r) => r.productId === p.productId) ?? p))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const PRODUCT_FIELDS = { productName: "name", description: "shortDescription", minAgeMonths: "age", maxAgeMonths: "age", stockQuantity: "colors", materials: "materials" };

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, data] = dataUrl.split(",");
  const mime = head.match(/data:([^;]+)/)?.[1] ?? "image/jpeg";
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: mime });
}

async function saveProductDetails(id: number, input: SellerProductInput) {
  const { materials, ageGroups } = await reference();
  const byName = new Map(materials.map((m) => [m.materialName.toLowerCase(), m.materialId]));
  const merged = new Map<number, number>();
  for (const m of input.materials) {
    const name = canonicalMaterial(m.name) ?? m.name;
    const materialId = byName.get(name.toLowerCase());
    if (materialId) merged.set(materialId, Math.min(100, (merged.get(materialId) ?? 0) + m.percent));
  }
  await remapFieldErrors(commerce.put(`/api/v1/products/${id}/materials`, { materials: [...merged].map(([materialId, percentage]) => ({ materialId, percentage })) }), PRODUCT_FIELDS);
  const band = AGE_GROUPS.find((a) => a.id === ageGroupForMonths(input.minAgeMonths))!;
  const group = ageGroups.find((g) => g.groupName.toLowerCase().startsWith(band.name.toLowerCase()));
  if (group) await commerce.put(`/api/v1/products/${id}/age-groups`, { ageGroupIds: [group.ageGroupId] });
  await commerce.put(`/api/v1/products/${id}/safety`, { hasSmallParts: input.hasSmallParts });
}

export async function createProduct(input: SellerProductInput): Promise<Product> {
  const created = await remapFieldErrors(
    commerce.post<ApiProduct>("/api/v1/products", {
      productName: input.name,
      description: input.shortDescription || null,
      price: input.price,
      stockQuantity: input.colors.reduce((s, c) => s + Math.max(0, c.stock), 0),
      sku: `LN-${Date.now().toString(36).toUpperCase()}`,
      minAgeMonths: input.minAgeMonths,
      maxAgeMonths: input.maxAgeMonths,
      categoryId: await backendCategoryId(input.categoryId),
    }),
    PRODUCT_FIELDS,
  );
  const photos = input.colors.map((c) => c.image).filter((s): s is string => Boolean(s?.startsWith("data:image/")));
  for (const [i, photo] of photos.entries()) {
    const form = new FormData();
    form.append("file", dataUrlToBlob(photo), `photo-${i + 1}.jpg`);
    form.append("isPrimary", i === 0 ? "true" : "false");
    await request(`/api/v1/products/${created.productId}/images`, { base: COMMERCE_API_URL, method: "POST", body: form });
  }
  await saveProductDetails(created.productId, input);
  invalidateCatalog();
  return getProduct(String(created.productId));
}

/** PUT with the current values for every field not in `patch`. Stock is left out unless the patch sets it:
 *  re-sending the stock read a moment ago would undo orders placed in between. */
async function putProduct(id: number, patch: Partial<{ productName: string; description: string | null; price: number; stockQuantity: number; expectedStockQuantity: number; minAgeMonths: number; maxAgeMonths: number; categoryId: number; isActive: boolean }>) {
  const current = await commerce.get<ApiProduct>(`/api/v1/products/${id}`);
  return remapFieldErrors(
    commerce.put<ApiProduct>(`/api/v1/products/${id}`, {
      productName: current.productName,
      description: current.description,
      price: current.price,
      sku: current.sku,
      minAgeMonths: current.minAgeMonths,
      maxAgeMonths: current.maxAgeMonths,
      categoryId: current.categoryId,
      isActive: current.isActive,
      ...patch,
    }),
    PRODUCT_FIELDS,
  );
}

export async function updateProduct(id: string, input: SellerProductInput): Promise<Product> {
  const pid = numericId(id);
  const stock = input.colors.reduce((s, c) => s + Math.max(0, c.stock), 0);
  await putProduct(pid, {
    productName: input.name,
    description: input.shortDescription || null,
    price: input.price,
    // Only when the seller changed it, together with the value the form showed: the server then refuses
    // (409) instead of overwriting stock that orders changed while the form was open.
    ...(input.expectedStock === undefined
      ? { stockQuantity: stock }
      : stock !== input.expectedStock
        ? { stockQuantity: stock, expectedStockQuantity: input.expectedStock }
        : {}),
    minAgeMonths: input.minAgeMonths,
    maxAgeMonths: input.maxAgeMonths,
    categoryId: await backendCategoryId(input.categoryId),
  });
  await saveProductDetails(pid, input);
  invalidateCatalog();
  return getProduct(String(pid));
}

export async function patchProduct(id: string, patch: { price?: number; stock?: Record<string, number> }): Promise<Product> {
  const pid = numericId(id);
  if (patch.price !== undefined) await putProduct(pid, { price: patch.price });
  if (patch.stock) {
    const total = Object.values(patch.stock).reduce((s, n) => s + n, 0);
    await commerce.put(`/api/v1/inventory/${pid}`, { stockQuantity: total });
  }
  invalidateCatalog();
  return getProduct(String(pid));
}

export async function deleteProduct(id: string): Promise<void> {
  await commerce.del(`/api/v1/products/${numericId(id)}`);
  invalidateCatalog();
}

function toRow(so: ApiSellerOrder, extra: { sellerId: number; sellerName: string; customer: string }): SellerOrderRow {
  const shipment: ApiShipment | undefined = so.shipments[0];
  return {
    orderId: String(so.orderId),
    orderNumber: `LN-${so.orderId}`,
    sellerOrderId: String(so.sellerOrderId),
    sellerId: sellerKey(extra.sellerId),
    sellerName: extra.sellerName,
    customer: extra.customer,
    createdAt: so.orderDate ?? new Date().toISOString(),
    items: so.items.map((i) => ({ name: i.productName, colorName: "Default", size: "", quantity: i.quantity, image: i.imageUrl ?? "" })),
    total: so.subtotal,
    step: stepFor(shipment?.shippingStatus ?? so.status),
    shipmentId: shipment ? String(shipment.shipmentId) : undefined,
    cancelled: so.status === "Cancelled",
  };
}

export async function listSellerOrders(): Promise<SellerOrderRow[]> {
  const me = tokenStore.user();
  const sellerId = Number(me?.store?.id.replace(/\D/g, "") ?? 0);
  return (await commerce.get<ApiSellerOrder[]>("/api/v1/seller/orders")).map((so) => toRow(so, { sellerId, sellerName: me?.store?.name ?? "", customer: "LittleNest shopper" }));
}

async function setShipmentStep(rows: SellerOrderRow[], sellerOrderId: string, step: OrderStep): Promise<SellerOrderRow> {
  const row = rows.find((r) => r.sellerOrderId === sellerOrderId);
  if (!row?.shipmentId) throw new ApiError({ status: 404, title: "Order not found.", code: "not_found" });
  await commerce.patch(`/api/v1/shipments/${Number(row.shipmentId)}/status`, { shippingStatus: SHIPPING_FOR_STEP[step] });
  return { ...row, step };
}

export async function setSellerOrderStep(sellerOrderId: string, step: OrderStep): Promise<SellerOrderRow> {
  return setShipmentStep(await listSellerOrders(), sellerOrderId, step);
}

export async function sellerStats(): Promise<SellerStats> {
  const [rows, low] = await Promise.all([listSellerOrders(), commerce.get<ApiInventory[]>("/api/v1/inventory?lowStockOnly=true&threshold=5")]);
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return key(d);
  });
  const live = rows.filter((r) => !r.cancelled);
  return {
    revenue: live.reduce((s, r) => s + r.total, 0),
    orders: rows.length,
    toPrepare: rows.filter((r) => r.step === 0 && !r.cancelled).length,
    lowStock: low.length,
    daily: days.map((date) => ({ date, total: live.filter((r) => key(new Date(r.createdAt)) === date).reduce((s, r) => s + r.total, 0) })),
  };
}

// ───────────── admin ─────────────

export async function adminSellers(): Promise<SellerAccount[]> {
  return (await identity.get<ApiSellerApplication[]>("/api/v1/admin/sellers")).map(toSellerAccount);
}

export async function setSellerStatus(id: string, status: SellerStatus): Promise<SellerAccount> {
  if (status === "pending") return unsupported("Moving a store back to pending");
  const action = status === "approved" ? "approve" : "reject";
  return toSellerAccount(await identity.post<ApiSellerApplication>(`/api/v1/admin/sellers/${numericId(id)}/${action}`));
}

export async function adminUsers(): Promise<AdminUser[]> {
  return unsupported("The user directory");
}

export async function setUserBlocked(): Promise<AdminUser> {
  return unsupported("Blocking users");
}

export async function adminProducts(): Promise<(Product & { removed: boolean; sellerStatus: SellerStatus })[]> {
  const sellers = (await adminSellers()).filter((s) => s.status === "approved");
  const lists = await Promise.all(sellers.map((s) => commerce.get<ApiProduct[]>(`/api/v1/seller/products?sellerId=${numericId(s.id)}`)));
  const all = lists.flat();
  const rich = await catalog();
  return all.map((p) => {
    const base = rich.find((r) => r.id === productId(p.productId)) ?? toProduct(p);
    const seller = sellers.find((s) => s.id === sellerKey(p.sellerId));
    return { ...base, seller: { ...base.seller, name: seller?.name ?? base.seller.name }, removed: !p.isActive, sellerStatus: "approved" as SellerStatus };
  });
}

export async function setProductRemoved(id: string, removed: boolean): Promise<void> {
  const pid = numericId(id);
  if (removed) await commerce.del(`/api/v1/products/${pid}`);
  else await putProduct(pid, { isActive: true });
  invalidateCatalog();
}

export async function adminCategories(): Promise<(Category & { products: number })[]> {
  const live = await catalog();
  return CATEGORIES.map((c) => ({ ...c, products: live.filter((p) => p.categoryId === c.id).length }));
}

async function adminRows(): Promise<SellerOrderRow[]> {
  return (await commerce.get<ApiAdminSellerOrder[]>("/api/v1/admin/seller-orders")).map((so) =>
    toRow(so, { sellerId: so.sellerId, sellerName: so.storeName, customer: so.customer }),
  );
}

export const adminOrders = adminRows;

export async function adminSetOrderStep(sellerOrderId: string, step: OrderStep): Promise<SellerOrderRow> {
  return setShipmentStep(await adminRows(), sellerOrderId, step);
}

export async function adminOverview(): Promise<AdminOverview> {
  const [sellers, products, rows] = await Promise.all([adminSellers(), catalog(), adminRows()]);
  const orderIds = new Set(rows.map((r) => r.orderId));
  return {
    users: undefined,
    sellers: sellers.length,
    pendingSellers: sellers.filter((s) => s.status === "pending").length,
    products: products.length,
    orders: orderIds.size,
    gmv: rows.filter((r) => !r.cancelled).reduce((s, r) => s + r.total, 0),
  };
}
