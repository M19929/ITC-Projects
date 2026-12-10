/**
 * The only module the UI talks to for data.
 *
 * Every function returns a typed Promise and throws ApiError on failure. Inputs are cleaned
 * (validate.ts) and then served by one of two adapters with the same surface:
 *   - VITE_USE_MOCKS=true  (default)  ./mock     in-browser backend with demo data, no server needed
 *   - VITE_USE_MOCKS=false            ./live     the real LittleNest backends (Identity + Commerce)
 * The comment above each function names the real route(s) the live adapter calls
 * ({I} = VITE_IDENTITY_API, {C} = VITE_COMMERCE_API; full contract in docs/API.md).
 */
import type {
  Address,
  AdminOverview,
  AdminUser,
  AssistantQuery,
  AssistantReply,
  AuthSession,
  Category,
  ChildProfile,
  CompareInsight,
  ProductInsight,
  CreateOrderInput,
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
  UserRole,
} from "@/types";
import { cleanId } from "@/utils/sanitize";
import { USE_MOCKS } from "./config";
import * as live from "./live";
import * as account from "./mock/accountServer";
import * as mock from "./mock/mockServer";
import { normalizePage, normalizeProduct, normalizeProducts } from "./normalize";
import { clean } from "./validate";

/** Both adapters expose these functions with identical signatures. */
const backend = USE_MOCKS
  ? {
      ...mock,
      ...account,
      createReview: (id: string, input: NewReviewInput, user: User | null) => mock.createReview(id, input, user),
      validatePromo: mock.validatePromo,
      demoLogin: (role: UserRole) => mock.demoLogin(role),
    }
  : {
      ...live,
      createReview: (id: string, input: NewReviewInput) => live.createReview(id, input),
      validatePromo: (): Promise<Promo> => live.validatePromo(),
      demoLogin: (): Promise<AuthSession> => live.demoLogin(),
    };

export const productsApi = {
  /** GET {C}/storefront/products (cached 30 s, filtered/sorted/paged on the client) */
  list: (query: ProductQuery = {}, _signal?: AbortSignal): Promise<Paginated<Product>> => backend.listProducts(clean.productQuery(query)).then(normalizePage),
  /** GET {C}/storefront/products/:id (slugs end in the numeric id) */
  get: (idOrSlug: string, _signal?: AbortSignal): Promise<Product> => backend.getProduct(cleanId(idOrSlug)).then(normalizeProduct),
  /** GET {C}/storefront/products?ids=1,2,3 — hydrates cart, wishlist and compare */
  byIds: (ids: string[], _signal?: AbortSignal): Promise<Product[]> => {
    const list = clean.ids(ids);
    return list.length ? backend.getProductsByIds(list).then(normalizeProducts) : Promise.resolve([]);
  },
};

export const reviewsApi = {
  /** GET {C}/products/:id/reviews */
  list: (productId: string, _signal?: AbortSignal): Promise<Review[]> => backend.listReviews(cleanId(productId)),
  /** POST {C}/products/:id/reviews (signed-in users, one review per product) */
  create: (productId: string, input: NewReviewInput, user: User | null): Promise<Review> => backend.createReview(cleanId(productId), clean.review(input), user),
};

export const promosApi = {
  /** Mock only: the real checkout charges the server cart total (no promo endpoint yet). */
  validate: (code: string, subtotal: number): Promise<Promo> => backend.validatePromo(clean.promo(code), subtotal),
};

export const addressesApi = {
  /** GET {I}/addresses */
  list: (): Promise<Address[]> => backend.listAddresses(),
  /** POST {I}/addresses */
  create: (input: NewAddressInput): Promise<Address> => backend.createAddress(clean.address(input)),
};

export const ordersApi = {
  /** GET {C}/orders + GET {C}/orders/:id */
  list: (): Promise<Order[]> => backend.listOrders(),
  /** DELETE {C}/cart, POST {C}/cart/items (per line), POST {C}/orders — one sellerOrder per store */
  create: (input: CreateOrderInput): Promise<Order> => backend.createOrder(clean.order(input)),
};

export const authApi = {
  /** POST {I}/auth/login */
  login: (input: LoginInput): Promise<AuthSession> => backend.login(clean.login(input)),
  /** POST {I}/auth/register (+ POST {I}/seller/application for sellers) */
  register: (input: RegisterInput): Promise<AuthSession> => backend.register(clean.register(input)),
  /** POST {I}/auth/refresh — new token with the current role (after a store is approved) */
  refresh: (): Promise<AuthSession> => backend.refreshSession(),
  /** Mock only: one-click demo accounts. */
  demo: (role: UserRole = "customer"): Promise<AuthSession> => backend.demoLogin(role),
  /** Stateless JWT: forgetting the token signs out. */
  logout: (): Promise<void> => backend.logout(),
};

export const profileApi = {
  /** PUT {I}/profile */
  update: (input: ProfileInput): Promise<User> => backend.updateProfile(clean.profile(input)),
};

export const childrenApi = {
  /** GET {I}/children */
  list: (): Promise<ChildProfile[]> => backend.listChildren(),
  /** POST {I}/children */
  create: (input: NewChildInput): Promise<ChildProfile> => backend.createChild(clean.child(input)),
  /** PUT {I}/children/:id */
  update: (id: string, input: NewChildInput): Promise<ChildProfile> => backend.updateChild(cleanId(id), clean.child(input)),
  /** DELETE {I}/children/:id */
  remove: (id: string): Promise<void> => backend.deleteChild(cleanId(id)),
};

export const wishlistApi = {
  /** GET {I}/wishlist → product ids */
  get: (): Promise<string[]> => backend.getWishlist(),
  /** POST / DELETE {I}/wishlist/items… (syncs to exactly these ids) */
  set: (ids: string[]): Promise<string[]> => backend.setWishlist(clean.ids(ids)),
};

export const assistantApi = {
  /** POST {AI}/api/v1/ai/chat — recommendations grounded in the live catalog (built-in rules if the AI service is offline). */
  chat: (query: AssistantQuery): Promise<AssistantReply> => backend.chat(clean.assistant(query)),
  /** POST {AI}/api/v1/ai/compare — plain-language comparison of 2–4 products. */
  compare: (ids: string[], child?: ChildProfile | null): Promise<CompareInsight[]> => backend.compare(clean.ids(ids), clean.child_ref(child)),
  /** GET {AI}/products/:id/fabric + /safety, POST {AI}/suitability — the product page's AI check. */
  productCheck: (product: Product, child?: ChildProfile | null): Promise<ProductInsight> => backend.productCheck(product, clean.child_ref(child)),
};

export const sellerApi = {
  /** GET {I}/seller */
  store: (): Promise<SellerAccount> => backend.getStore(),
  /** POST {I}/seller/application — "Become a seller" */
  apply: (input: StoreProfileInput): Promise<SellerAccount> => backend.applyForStore(clean.store(input)),
  /** PUT {I}/seller/store */
  updateStore: (input: StoreProfileInput): Promise<SellerAccount> => backend.updateStore(clean.store(input)),
  /** GET {C}/seller/products (+ storefront read model for details) */
  products: (): Promise<Product[]> => backend.listMyProducts().then(normalizeProducts),
  /** POST {C}/products, POST …/images (multipart), PUT …/materials, …/age-groups, …/safety */
  createProduct: (input: SellerProductInput): Promise<Product> => backend.createProduct(clean.sellerProduct(input)),
  /** PUT {C}/products/:id (+ materials, age group, safety) */
  updateProduct: (id: string, input: SellerProductInput): Promise<Product> => backend.updateProduct(cleanId(id), clean.sellerProduct(input)),
  /** PUT {C}/products/:id (price) and PUT {C}/inventory/:id (stock) */
  patchProduct: (id: string, patch: { price?: number; stock?: Record<string, number> }): Promise<Product> => backend.patchProduct(cleanId(id), clean.stockPatch(patch)),
  /** DELETE {C}/products/:id (soft delete) */
  deleteProduct: (id: string): Promise<void> => backend.deleteProduct(cleanId(id)),
  /** GET {C}/seller/orders */
  orders: (): Promise<SellerOrderRow[]> => backend.listSellerOrders(),
  /** PATCH {C}/shipments/:shipmentId/status */
  setOrderStep: (sellerOrderId: string, step: OrderStep): Promise<SellerOrderRow> => backend.setSellerOrderStep(cleanId(sellerOrderId), step),
  /** Computed from {C}/seller/orders and {C}/inventory?lowStockOnly=true */
  stats: (): Promise<SellerStats> => backend.sellerStats(),
};

export const adminApi = {
  /** Computed from {I}/admin/sellers, {C}/storefront/products and {C}/admin/seller-orders */
  overview: (): Promise<AdminOverview> => backend.adminOverview(),
  /** GET {I}/admin/sellers */
  sellers: (): Promise<SellerAccount[]> => backend.adminSellers(),
  /** POST {I}/admin/sellers/:id/approve | reject */
  setSellerStatus: (id: string, status: SellerStatus): Promise<SellerAccount> => backend.setSellerStatus(cleanId(id), status),
  /** Mock only (no user directory API yet). */
  users: (): Promise<AdminUser[]> => backend.adminUsers(),
  /** Mock only. */
  setUserBlocked: (id: string, blocked: boolean): Promise<AdminUser> => backend.setUserBlocked(cleanId(id), Boolean(blocked)),
  /** GET {C}/seller/products?sellerId= for every approved store (includes removed products) */
  products: () => backend.adminProducts(),
  /** DELETE {C}/products/:id, or PUT …{ isActive: true } to restore */
  setProductRemoved: (id: string, removed: boolean): Promise<void> => backend.setProductRemoved(cleanId(id), Boolean(removed)),
  /** Category list with live product counts */
  categories: (): Promise<(Category & { products: number })[]> => backend.adminCategories(),
  /** GET {C}/admin/seller-orders */
  orders: (): Promise<SellerOrderRow[]> => backend.adminOrders(),
  /** PATCH {C}/shipments/:shipmentId/status */
  setOrderStep: (sellerOrderId: string, step: OrderStep): Promise<SellerOrderRow> => backend.adminSetOrderStep(cleanId(sellerOrderId), step),
};
