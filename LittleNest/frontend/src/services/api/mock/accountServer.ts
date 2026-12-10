/**
 * Mock implementations of the account, assistant, seller and admin endpoints.
 * Same contract as the REST API documented in ../endpoints.ts.
 */
import { CATEGORIES, ageGroupForMonths } from "@/data/taxonomy";
import type {
  AdminOverview,
  AdminUser,
  AgeGroupId,
  AssistantQuery,
  AssistantReply,
  Category,
  ChildProfile,
  CompareInsight,
  NewChildInput,
  OrderStep,
  Product,
  ProductInsight,
  ProfileInput,
  SellerAccount,
  SellerOrderRow,
  SellerProductInput,
  SellerStats,
  SellerStatus,
  StoreProfileInput,
  User,
} from "@/types";
import { compareInsights, productInsight, recommend } from "@/utils/ai";
import { slugify } from "@/utils/format";
import { storage } from "@/utils/storage";
import { ApiError } from "../http";
import { allProducts, currentUser, liveProducts, market, marketplaceOrders, type Patch } from "./marketplace";
import { createdOrders } from "./mockServer";

const latency = (min = 160, max = 380) => new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));
const clone = <T>(v: T): T => structuredClone(v);
const fail = (status: number, title: string, code?: string, errors?: Record<string, string[]>): never => {
  throw new ApiError({ status, title, code, errors });
};

function requireUser(role?: User["role"]): User {
  const user = currentUser();
  if (!user) return fail(401, "Please sign in to continue.", "unauthenticated");
  if (role && user.role !== role) return fail(403, `This area is for ${role} accounts.`, "forbidden");
  return user;
}

// ───────────── profile & children ─────────────

export async function updateProfile(input: ProfileInput): Promise<User> {
  await latency();
  const user = requireUser();
  if (!input.name.trim()) fail(422, "Please enter your name.", "validation", { name: ["Required"] });
  market.profiles[user.id] = { name: input.name.trim(), phone: input.phone?.trim() || undefined };
  const row = market.users.find((u) => u.id === user.id || u.email === user.email);
  if (row) row.name = input.name.trim();
  market.persist();
  return clone(currentUser()!);
}

const monthsAgo = (m: number) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - m);
  return d.toISOString().slice(0, 10);
};

const childKey = (uid: string) => `mock:children:${uid}`;
function readChildren(uid: string): ChildProfile[] {
  const seed: ChildProfile[] =
    uid === "u_demo"
      ? [
          { id: "c_lina", name: "Lina", dob: monthsAgo(18), gender: "Female", interests: ["stacking", "music", "bath time"] },
          { id: "c_yassin", name: "Yassin", dob: monthsAgo(76), gender: "Male", interests: ["science", "puzzles", "trains"] },
        ]
      : [];
  return storage.get<ChildProfile[]>(childKey(uid), seed);
}

function validateChild(input: NewChildInput) {
  const errors: Record<string, string[]> = {};
  if (!input.name.trim()) errors.name = ["Required"];
  const d = new Date(input.dob);
  if (Number.isNaN(d.getTime())) errors.dob = ["Required"];
  else if (d.getTime() > Date.now()) errors.dob = ["Date of birth can't be in the future"];
  else if (Date.now() - d.getTime() > 16 * 365.25 * 86_400_000) errors.dob = ["LittleNest is for children up to 14"];
  if (!input.gender) errors.gender = ["Required"];
  if (Object.keys(errors).length) fail(422, "Please check the child's name, date of birth and gender.", "validation", errors);
}

export async function listChildren(): Promise<ChildProfile[]> {
  await latency(100, 220);
  return clone(readChildren(requireUser().id));
}

export async function createChild(input: NewChildInput): Promise<ChildProfile> {
  await latency();
  const user = requireUser();
  validateChild(input);
  const child: ChildProfile = { id: `c_${Date.now()}`, name: input.name.trim(), dob: input.dob, gender: input.gender, interests: input.interests.map((i) => i.trim()).filter(Boolean) };
  storage.set(childKey(user.id), [...readChildren(user.id), child]);
  return clone(child);
}

export async function updateChild(id: string, input: NewChildInput): Promise<ChildProfile> {
  await latency();
  const user = requireUser();
  validateChild(input);
  const list = readChildren(user.id);
  if (!list.some((c) => c.id === id)) fail(404, "Child profile not found.");
  const next = list.map((c) => (c.id === id ? { ...c, name: input.name.trim(), dob: input.dob, gender: input.gender, interests: input.interests.map((i) => i.trim()).filter(Boolean) } : c));
  storage.set(childKey(user.id), next);
  return clone(next.find((c) => c.id === id)!);
}

export async function deleteChild(id: string): Promise<void> {
  await latency();
  const user = requireUser();
  storage.set(childKey(user.id), readChildren(user.id).filter((c) => c.id !== id));
}

// ───────────── wishlist ─────────────

const wishKey = (uid: string) => `mock:wishlist:${uid}`;

export async function getWishlist(): Promise<string[]> {
  await latency(80, 180);
  const user = requireUser();
  return storage.get<string[]>(wishKey(user.id), user.id === "u_demo" ? ["p_043", "p_002"] : []);
}

export async function setWishlist(ids: string[]): Promise<string[]> {
  await latency(60, 140);
  const user = requireUser();
  const valid = new Set(liveProducts().map((p) => p.id));
  const clean = [...new Set(ids)].filter((id) => valid.has(id)).slice(0, 200);
  storage.set(wishKey(user.id), clean);
  return clean;
}

// ───────────── assistant ─────────────

export async function chat(query: AssistantQuery): Promise<AssistantReply> {
  await latency(450, 850);
  if (!query.message.trim()) fail(422, "Please type a question.", "validation");
  return clone(recommend(query.message.slice(0, 500), query.child, liveProducts()));
}

export async function productCheck(product: Product, child?: ChildProfile | null): Promise<ProductInsight> {
  await latency(150, 300);
  return clone(productInsight(product, child));
}

export async function compare(ids: string[], child?: ChildProfile | null): Promise<CompareInsight[]> {
  await latency(250, 500);
  const list = liveProducts().filter((p) => ids.includes(p.id));
  return clone(compareInsights(list, child));
}

// ───────────── seller ─────────────

const sellerAccount = (id: string) => market.sellers.find((s) => s.id === id);

function requireSeller(): { user: User; seller: SellerAccount } {
  const user = requireUser("seller");
  const seller = user.store && sellerAccount(user.store.id);
  if (!seller) return fail(404, "We couldn't find your store.", "store_not_found");
  return { user, seller };
}

export async function getStore(): Promise<SellerAccount> {
  await latency(100, 220);
  return clone(requireSeller().seller);
}

export async function updateStore(input: StoreProfileInput): Promise<SellerAccount> {
  await latency();
  const { seller } = requireSeller();
  if (!input.name.trim()) fail(422, "Please enter a store name.", "validation", { name: ["Required"] });
  Object.assign(seller, { name: input.name.trim(), location: input.location.trim() || seller.location, about: input.about?.trim() });
  market.persist();
  return clone(seller);
}

const ownProducts = (sellerId: string) => allProducts().filter((p) => p.seller.id === sellerId && !market.removed.includes(p.id));

export async function listMyProducts(): Promise<Product[]> {
  await latency(120, 260);
  return clone(ownProducts(requireSeller().seller.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

const ageGroupFor = (min: number, _max: number): AgeGroupId => ageGroupForMonths(min);

function validateProduct(input: SellerProductInput) {
  const errors: Record<string, string[]> = {};
  if (input.name.trim().length < 3) errors.name = ["At least 3 characters"];
  if (!(input.price > 0)) errors.price = ["Enter a price above 0"];
  if (input.minAgeMonths < 0 || input.maxAgeMonths > 168 || input.minAgeMonths > input.maxAgeMonths) errors.age = ["Minimum age must be lower than the maximum (0–14 years)"];
  if (input.materials.length) {
    const sum = Math.round(input.materials.reduce((s, m) => s + m.percent, 0));
    if (sum !== 100) errors.materials = [`Material percentages add up to ${sum}%, not 100%`];
  }
  if (!input.colors.length) errors.colors = ["Add at least one colour"];
  if (input.colors.some((c) => !c.name.trim() || !Number.isInteger(c.stock) || c.stock < 0)) errors.colors = ["Each colour needs a name and a stock of 0 or more"];
  if (Object.keys(errors).length) fail(422, Object.values(errors)[0][0], "validation", errors);
}

function placeholderImage(name: string, hex: string) {
  const letter = (name.trim()[0] ?? "L").toUpperCase().replace(/[<&>]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 540"><rect width="600" height="540" fill="#F5F2EC"/><circle cx="300" cy="250" r="150" fill="${/^#[0-9a-f]{6}$/i.test(hex) ? hex : "#E6F2F0"}" opacity="0.85"/><text x="300" y="300" font-family="Georgia,serif" font-size="150" text-anchor="middle" fill="#2F625B">${letter}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function createProduct(input: SellerProductInput): Promise<Product> {
  await latency(300, 600);
  const { seller } = requireSeller();
  validateProduct(input);
  const stamp = Date.now();
  const slug = `${slugify(input.name)}-${String(stamp).slice(-5)}`;
  const product: Product = {
    id: `p_c${stamp}`,
    slug,
    name: input.name.trim(),
    shortDescription: input.shortDescription.trim() || input.name.trim(),
    description: input.shortDescription.trim() || input.name.trim(),
    price: Math.round(input.price * 100) / 100,
    currency: "EGP",
    categoryId: input.categoryId,
    ageGroupId: ageGroupFor(input.minAgeMonths, input.maxAgeMonths),
    minAgeMonths: input.minAgeMonths,
    maxAgeMonths: input.maxAgeMonths,
    gender: "Unisex",
    seller: { id: seller.id, name: seller.name, slug: seller.slug, location: seller.location, rating: seller.rating, verified: seller.verified },
    rating: 0,
    reviewCount: 0,
    ratingBreakdown: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
    materials: input.materials,
    specs: [{ label: "Age range", value: `${input.minAgeMonths}–${input.maxAgeMonths} months` }],
    care: ["Follow the care label on the product."],
    usage: [],
    certifications: [],
    hasSmallParts: input.hasSmallParts,
    sizes: input.sizes,
    colors: input.colors.map((c, i) => {
      const cs = slugify(c.name) || `colour-${i + 1}`;
      return { id: `${slug}--${cs}`, name: c.name.trim(), hex: c.hex, stock: c.stock, sku: `LN-C${String(stamp).slice(-4)}-${cs.slice(0, 3).toUpperCase()}`, images: [c.image || placeholderImage(input.name, c.hex)] };
    }),
    tags: ["new-listing"],
    isNew: true,
    createdAt: new Date().toISOString(),
  };
  market.custom.unshift(product);
  market.persist();
  return clone(product);
}

function ownedProduct(sellerId: string, id: string) {
  const p = ownProducts(sellerId).find((x) => x.id === id);
  if (!p) fail(404, "Product not found in your store.", "product_not_found");
  return p!;
}

export async function updateProduct(id: string, input: SellerProductInput): Promise<Product> {
  await latency(250, 500);
  const { seller } = requireSeller();
  const current = ownedProduct(seller.id, id);
  validateProduct(input);
  const stock = Object.fromEntries(input.colors.filter((c) => c.id).map((c) => [c.id!, c.stock]));
  const fields: Patch = {
    name: input.name.trim(),
    shortDescription: input.shortDescription.trim() || current.shortDescription,
    price: Math.round(input.price * 100) / 100,
    categoryId: input.categoryId,
    minAgeMonths: input.minAgeMonths,
    maxAgeMonths: input.maxAgeMonths,
    hasSmallParts: input.hasSmallParts,
    materials: input.materials,
    stock,
  };
  const custom = market.custom.find((p) => p.id === id);
  if (custom) {
    const { stock: _s, ...rest } = fields;
    void _s;
    Object.assign(custom, rest, { ageGroupId: ageGroupFor(input.minAgeMonths, input.maxAgeMonths), colors: custom.colors.map((c) => ({ ...c, stock: stock[c.id] ?? c.stock })) });
  } else {
    market.patches[id] = { ...market.patches[id], ...fields, stock: { ...market.patches[id]?.stock, ...stock } };
  }
  market.persist();
  return clone(ownedProduct(seller.id, id));
}

/** Quick inline edits from the products table (price, stock per colour). */
export async function patchProduct(id: string, patch: { price?: number; stock?: Record<string, number> }): Promise<Product> {
  await latency(120, 260);
  const { seller } = requireSeller();
  ownedProduct(seller.id, id);
  if (patch.price !== undefined && !(patch.price > 0)) fail(422, "Enter a price above 0.", "validation", { price: ["Invalid"] });
  if (patch.stock && Object.values(patch.stock).some((n) => !Number.isInteger(n) || n < 0)) fail(422, "Stock must be a whole number, 0 or more.", "validation", { stock: ["Invalid"] });
  const custom = market.custom.find((p) => p.id === id);
  if (custom) {
    if (patch.price !== undefined) custom.price = patch.price;
    if (patch.stock) custom.colors = custom.colors.map((c) => ({ ...c, stock: patch.stock![c.id] ?? c.stock }));
  } else {
    const prev = market.patches[id] ?? {};
    market.patches[id] = { ...prev, ...(patch.price !== undefined && { price: patch.price }), stock: { ...prev.stock, ...patch.stock } };
  }
  market.persist();
  return clone(ownedProduct(seller.id, id));
}

export async function deleteProduct(id: string): Promise<void> {
  await latency();
  const { seller } = requireSeller();
  ownedProduct(seller.id, id);
  const i = market.custom.findIndex((p) => p.id === id);
  if (i >= 0) market.custom.splice(i, 1);
  else market.removed.push(id);
  market.persist();
}

function orderRows(sellerId?: string): SellerOrderRow[] {
  return marketplaceOrders(createdOrders()).flatMap((o) =>
    o.sellerOrders
      .filter((so) => !sellerId || so.sellerId === sellerId)
      .map((so) => ({
        orderId: o.id,
        orderNumber: o.number,
        sellerOrderId: so.id,
        sellerId: so.sellerId,
        sellerName: so.sellerName,
        customer: o.customerName ?? "Demo Parent",
        createdAt: o.createdAt,
        items: so.items.map((it) => ({ name: it.name, colorName: it.colorName, size: it.size, quantity: it.quantity, image: it.image })),
        total: so.subtotal + so.shipping,
        step: so.step,
      })),
  );
}

export async function listSellerOrders(): Promise<SellerOrderRow[]> {
  await latency(150, 320);
  return clone(orderRows(requireSeller().seller.id));
}

function setStep(sellerOrderId: string, step: OrderStep, sellerId?: string) {
  if (![0, 1, 2, 3].includes(step)) fail(422, "Unknown order status.", "validation");
  const row = orderRows(sellerId).find((r) => r.sellerOrderId === sellerOrderId);
  if (!row) fail(404, "Order not found.", "order_not_found");
  market.steps[sellerOrderId] = step;
  market.persist();
  return { ...row!, step };
}

export async function setSellerOrderStep(sellerOrderId: string, step: OrderStep): Promise<SellerOrderRow> {
  await latency(150, 300);
  return clone(setStep(sellerOrderId, step, requireSeller().seller.id));
}

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export async function sellerStats(): Promise<SellerStats> {
  await latency(150, 320);
  const { seller } = requireSeller();
  const rows = orderRows(seller.id);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return dayKey(d);
  });
  return {
    revenue: rows.reduce((s, r) => s + r.total, 0),
    orders: rows.length,
    toPrepare: rows.filter((r) => r.step === 0).length,
    lowStock: ownProducts(seller.id).filter((p) => p.colors.some((c) => c.stock <= 5)).length,
    daily: days.map((date) => ({ date, total: rows.filter((r) => dayKey(new Date(r.createdAt)) === date).reduce((s, r) => s + r.total, 0) })),
  };
}

// ───────────── admin ─────────────

export async function adminOverview(): Promise<AdminOverview> {
  await latency(120, 260);
  requireUser("admin");
  const orders = marketplaceOrders(createdOrders());
  return {
    users: market.users.length,
    sellers: market.sellers.length,
    pendingSellers: market.sellers.filter((s) => s.status === "pending").length,
    products: liveProducts().length,
    orders: orders.length,
    gmv: orders.reduce((s, o) => s + o.total, 0),
  };
}

export async function adminSellers(): Promise<SellerAccount[]> {
  await latency(120, 260);
  requireUser("admin");
  return clone(market.sellers);
}

export async function setSellerStatus(id: string, status: SellerStatus): Promise<SellerAccount> {
  await latency(150, 300);
  requireUser("admin");
  const s = sellerAccount(id);
  if (!s) return fail(404, "Seller not found.");
  s.status = status;
  s.verified = status === "approved";
  market.persist();
  return clone(s);
}

export async function adminUsers(): Promise<AdminUser[]> {
  await latency(120, 260);
  requireUser("admin");
  return clone(market.users);
}

export async function setUserBlocked(id: string, blocked: boolean): Promise<AdminUser> {
  await latency(150, 300);
  const me = requireUser("admin");
  const u = market.users.find((x) => x.id === id);
  if (!u) return fail(404, "User not found.");
  if (u.email === me.email) fail(422, "You can't block your own account.", "validation");
  u.blocked = blocked;
  market.persist();
  return clone(u);
}

export async function adminProducts(): Promise<(Product & { removed: boolean; sellerStatus: SellerStatus })[]> {
  await latency(150, 300);
  requireUser("admin");
  return clone(
    allProducts().map((p) => ({ ...p, removed: market.removed.includes(p.id), sellerStatus: sellerAccount(p.seller.id)?.status ?? "approved" })),
  );
}

export async function setProductRemoved(id: string, removed: boolean): Promise<void> {
  await latency(150, 300);
  requireUser("admin");
  market.removed = removed ? [...new Set([...market.removed, id])] : market.removed.filter((x) => x !== id);
  market.persist();
}

export async function adminCategories(): Promise<(Category & { products: number })[]> {
  await latency(100, 200);
  requireUser("admin");
  const live = liveProducts();
  return CATEGORIES.map((c) => ({ ...c, products: live.filter((p) => p.categoryId === c.id).length }));
}

export async function adminOrders(): Promise<SellerOrderRow[]> {
  await latency(150, 320);
  requireUser("admin");
  return clone(orderRows());
}

export async function adminSetOrderStep(sellerOrderId: string, step: OrderStep): Promise<SellerOrderRow> {
  await latency(150, 300);
  requireUser("admin");
  return clone(setStep(sellerOrderId, step));
}

/** "Become a seller": a signed-in customer applies for a store; it starts pending admin approval. */
export async function applyForStore(input: StoreProfileInput): Promise<SellerAccount> {
  await latency(250, 450);
  const user = requireUser();
  if (!input.name.trim()) fail(422, "Please enter a store name.", "validation", { name: ["Required"] });
  const existing = market.sellers.find((s) => s.email === user.email);
  if (existing?.status === "approved") fail(409, "Your store is already approved.", "conflict");
  if (existing) {
    Object.assign(existing, { name: input.name.trim(), about: input.about?.trim(), status: "pending" as const });
    market.persist();
    return clone(existing);
  }
  const seller: SellerAccount = {
    id: `s_${Date.now()}`,
    name: input.name.trim(),
    slug: slugify(input.name),
    owner: user.name,
    email: user.email,
    location: input.location?.trim() || "Egypt",
    about: input.about?.trim(),
    status: "pending",
    rating: 0,
    verified: false,
    joinedAt: new Date().toISOString().slice(0, 10),
  };
  market.sellers.push(seller);
  market.persist();
  return clone(seller);
}
