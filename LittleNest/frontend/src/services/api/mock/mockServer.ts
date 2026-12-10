/**
 * In-browser mock backend. It implements the same contract as the REST API
 * (same inputs, same JSON shapes, same ApiError failures) so pages behave
 * identically against the real server. Delete this folder once the backend is live.
 */
import { SEED_ADDRESSES } from "@/data/addresses";
import { PROMOS } from "@/data/promos";
import { SEED_REVIEWS } from "@/data/reviews";
import type {
  Address,
  AuthSession,
  CreateOrderInput,
  LoginInput,
  NewAddressInput,
  NewReviewInput,
  Order,
  Paginated,
  Product,
  ProductQuery,
  Promo,
  RegisterInput,
  Review,
  User,
} from "@/types";
import { buildLines, computeTotals, groupBySeller, promoProblem } from "@/utils/cart";
import { storage } from "@/utils/storage";
import { ApiError } from "../http";
import { applyProductQuery } from "../productQuery";
import { toAddress } from "@/utils/address";
import { DEMO_USERS, currentUser, customerOrders, findLiveProduct, isBlocked, liveIndex, liveProducts, market, rememberUser } from "./marketplace";

const latency = (min = 180, max = 420) => new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));
const clone = <T>(v: T): T => structuredClone(v);
const fail = (status: number, title: string, code?: string, errors?: Record<string, string[]>): never => {
  throw new ApiError({ status, title, code, errors });
};

const db = {
  reviews: storage.get<Review[]>("mock:reviews", []),
  orders: storage.get<Order[]>("mock:orders", []),
  addresses: storage.get<(NewAddressInput & { id: string })[]>("mock:addresses2", []),
  persist() {
    storage.set("mock:reviews", this.reviews);
    storage.set("mock:orders", this.orders);
    storage.set("mock:addresses2", this.addresses);
  },
};

/** Orders placed in this browser (seller/admin views read them too). */
export const createdOrders = () => db.orders;

// ───────────── products ─────────────
export async function listProducts(q: ProductQuery = {}): Promise<Paginated<Product>> {
  await latency();
  return clone(applyProductQuery(liveProducts(), q));
}

export async function getProduct(idOrSlug: string): Promise<Product> {
  await latency(120, 260);
  const p = findLiveProduct(idOrSlug);
  if (!p) fail(404, "We couldn't find that product.", "product_not_found");
  return clone(p!);
}

export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  await latency(60, 140);
  const index = liveIndex();
  return clone(ids.flatMap((id) => (index.has(id) ? [index.get(id)!] : [])));
}

// ───────────── reviews ─────────────
export async function listReviews(productId: string): Promise<Review[]> {
  await latency(150, 300);
  return clone(
    [...db.reviews.filter((r) => r.productId === productId), ...SEED_REVIEWS.filter((r) => r.productId === productId)].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    ),
  );
}

export async function createReview(productId: string, input: NewReviewInput, user: User | null): Promise<Review> {
  await latency();
  if (!findLiveProduct(productId)) fail(404, "Product not found.");
  if (input.rating < 1 || input.rating > 5) fail(422, "Rating must be between 1 and 5.", "validation", { rating: ["Out of range"] });
  if (input.body.trim().length < 10) fail(422, "Please write at least 10 characters.", "validation", { body: ["Too short"] });
  const review: Review = {
    id: `r_${Date.now()}`,
    productId,
    author: user?.name ?? "Guest parent",
    rating: input.rating,
    title: input.title.trim() || "My review",
    body: input.body.trim(),
    childAge: input.childAge?.trim() || undefined,
    verifiedPurchase: Boolean(user),
    createdAt: new Date().toISOString(),
  };
  db.reviews.unshift(review);
  db.persist();
  return clone(review);
}

// ───────────── promos ─────────────
export async function validatePromo(code: string, subtotal: number): Promise<Promo> {
  await latency(200, 380);
  const promo = PROMOS.find((p) => p.code === code.trim().toUpperCase());
  if (!promo) fail(404, "That code isn't valid. Try NEST10, WELCOME15 or FREESHIP.", "promo_invalid");
  const problem = promoProblem(promo!, subtotal);
  if (problem) fail(422, problem, "promo_min_subtotal");
  return clone(promo!);
}

// ───────────── addresses ─────────────
export async function listAddresses(): Promise<Address[]> {
  await latency(120, 240);
  const user = currentUser();
  return clone([...SEED_ADDRESSES, ...db.addresses].map((a, i) => toAddress(a, i, user)));
}

export async function createAddress(input: NewAddressInput): Promise<Address> {
  await latency();
  const errors: Record<string, string[]> = {};
  if (!input.street.trim()) errors.street = ["Required"];
  if (!input.buildingNumber.trim()) errors.buildingNumber = ["Required"];
  if (!input.city.trim()) errors.city = ["Required"];
  if (Object.keys(errors).length) fail(422, "Please fill in the street, building number and city.", "validation", errors);
  const stored = { ...input, id: `a_${Date.now()}` };
  db.addresses.push(stored);
  db.persist();
  const all = [...SEED_ADDRESSES, ...db.addresses];
  return clone(toAddress(stored, all.length - 1, currentUser()));
}

// ───────────── orders ─────────────
export async function listOrders(): Promise<Order[]> {
  await latency();
  return clone(customerOrders(db.orders.filter((o) => !o.customerName || o.customerName === currentUser()?.name)));
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  await latency(500, 900);
  if (!input.items.length) fail(422, "Your cart is empty.", "cart_empty");
  const productIndex = liveIndex();
  const addresses = [...SEED_ADDRESSES, ...db.addresses];
  if (!addresses.some((a) => a.id === input.addressId)) fail(422, "Please choose a delivery address.", "address_missing");
  for (const it of input.items) {
    const p = productIndex.get(it.productId);
    const color = p?.colors.find((c) => c.id === it.colorId);
    if (!p || !color) fail(409, "An item in your cart is no longer available.", "item_unavailable");
    if (it.quantity > color!.stock) fail(409, `Only ${color!.stock} left of ${p!.name} in ${color!.name}.`, "insufficient_stock");
  }
  const promo = input.promoCode ? PROMOS.find((p) => p.code === input.promoCode) ?? null : null;
  const packages = groupBySeller(buildLines(input.items, productIndex), promo);
  const totals = computeTotals(packages, promo);
  const n = 8500 + db.orders.length + 1;
  const order: Order = {
    id: `o_${n}`,
    number: `LN-${n}`,
    createdAt: new Date().toISOString(),
    subtotal: totals.subtotal,
    shipping: totals.shipping,
    discount: totals.discount,
    total: totals.total,
    promoCode: promo && !promoProblem(promo, totals.subtotal) ? promo.code : undefined,
    paymentMethod: input.paymentMethod,
    addressId: input.addressId,
    customerName: currentUser()?.name,
    sellerOrders: packages.map((pkg, i) => ({
      id: `so_${n}_${i + 1}`,
      sellerId: pkg.sellerId,
      sellerName: pkg.sellerName,
      subtotal: pkg.subtotal,
      shipping: pkg.shipping,
      step: 0,
      items: pkg.lines.map((l) => {
        const color = l.product.colors.find((c) => c.id === l.colorId) ?? l.product.colors[0];
        return { productId: l.productId, name: l.product.name, colorId: color.id, colorName: color.name, size: l.size, quantity: l.quantity, unitPrice: l.unitPrice, image: color.images[0] };
      }),
    })),
  };
  db.orders.unshift(order);
  db.persist();
  return clone(order);
}

// ───────────── auth ─────────────
const session = (user: User): AuthSession => {
  rememberUser(user);
  return {
    user,
    accessToken: `mock.${btoa(user.email)}.${Date.now()}`,
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  };
};

const withProfile = (user: User): User => ({ ...user, ...market.profiles[user.id] });

export async function login(input: LoginInput): Promise<AuthSession> {
  await latency(350, 600);
  if (!/^\S+@\S+\.\S+$/.test(input.email)) fail(422, "Enter a valid email address.", "validation", { email: ["Invalid"] });
  if (input.password.length < 6) fail(401, "Email or password is incorrect.", "invalid_credentials");
  const email = input.email.trim().toLowerCase();
  if (isBlocked(email)) fail(403, "This account has been suspended. Please contact LittleNest support.", "account_blocked");
  const demo = Object.values(DEMO_USERS).find((u) => u.email === email);
  if (demo) return session(withProfile(demo));
  const known = market.users.find((u) => u.email === email);
  const seller = market.sellers.find((s) => s.email === email);
  if (known) return session(withProfile({ id: known.id, name: known.name, email, role: known.role, store: seller ? { id: seller.id, name: seller.name } : undefined }));
  const name = email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return session({ id: `u_${btoa(email).slice(0, 8)}`, name, email, role: "customer" });
}

export async function register(input: RegisterInput): Promise<AuthSession> {
  await latency(400, 700);
  const errors: Record<string, string[]> = {};
  if (!input.name.trim()) errors.name = ["Required"];
  if (!/^\S+@\S+\.\S+$/.test(input.email)) errors.email = ["Invalid"];
  if (input.password.length < 6) errors.password = ["At least 6 characters"];
  if (input.role === "seller" && !input.storeName?.trim()) errors.storeName = ["Required"];
  if (Object.keys(errors).length) fail(422, "Please check the highlighted fields.", "validation", errors);
  const email = input.email.trim().toLowerCase();
  if (market.users.some((u) => u.email === email)) fail(409, "An account with this email already exists. Try signing in.", "email_taken", { email: ["Already registered"] });
  const id = Date.now();
  let store: User["store"];
  if (input.role === "seller") {
    const name = input.storeName!.trim();
    store = { id: `s_${id}`, name, specialty: input.specialty };
    market.sellers.push({ id: store.id, name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), owner: input.name.trim(), email, location: "Egypt", about: input.specialty, status: "pending", rating: 0, verified: false, joinedAt: new Date().toISOString().slice(0, 10) });
    market.persist();
  }
  // Like the real API: a new seller is a customer until an admin approves the store.
  return session({ id: `u_${id}`, name: input.name.trim(), email, phone: input.phone, role: "customer", store: store && { ...store, status: "pending" } });
}

/** Demo accounts for each role (mock only). */
export async function demoLogin(role: "customer" | "seller" | "admin" = "customer"): Promise<AuthSession> {
  await latency(250, 400);
  return session(withProfile(DEMO_USERS[role]));
}

/** Re-issues the session with the user's current role and store (e.g. after a store is approved). */
export async function refreshSession(): Promise<AuthSession> {
  await latency(120, 240);
  const user = currentUser();
  if (!user) fail(401, "Please sign in again.", "unauthorized");
  return session(user!);
}

export async function logout(): Promise<void> {}
