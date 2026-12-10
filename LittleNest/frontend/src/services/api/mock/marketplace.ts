/**
 * Mutable marketplace state for the in-browser mock backend: the live catalog
 * (seed products + seller edits + seller-created products), seller accounts,
 * users and order-status changes. Persisted to localStorage so a demo survives
 * reloads. The real backend owns all of this; delete with the rest of /mock.
 */
import { SEED_MARKET_ORDERS } from "@/data/marketOrders";
import { SEED_ORDERS } from "@/data/orders";
import { PRODUCTS } from "@/data/products";
import { SELLERS } from "@/data/taxonomy";
import type { AdminUser, ColorVariant, Order, OrderStep, Product, SellerAccount, User } from "@/types";
import { storage } from "@/utils/storage";
import { tokenStore } from "../http";

export type Patch = Partial<Pick<Product, "name" | "shortDescription" | "price" | "categoryId" | "minAgeMonths" | "maxAgeMonths" | "hasSmallParts" | "materials" | "sizes">> & {
  stock?: Record<string, number>;
};

const SELLER_OWNERS: Record<string, { owner: string; email: string; joinedAt: string; about: string }> = {
  s_tinythreads: { owner: "Nour Salem", email: "nour@tinythreads.eg", joinedAt: "2025-03-02", about: "Soft organic-cotton basics, cut and sewn in Cairo." },
  s_smartplay: { owner: "Hossam Ali", email: "seller@littlenest.eg", joinedAt: "2025-04-18", about: "Montessori-inspired wooden toys and STEM kits, tested to EN 71." },
  s_purecare: { owner: "Mariam Adel", email: "mariam@purecare.eg", joinedAt: "2025-01-11", about: "Gentle feeding and bath essentials for sensitive skin." },
  s_littlesteps: { owner: "Youssef Hany", email: "youssef@littlesteps.eg", joinedAt: "2025-06-23", about: "Flexible first shoes and handmade knits from Tanta." },
  s_nestnook: { owner: "Dina Kamal", email: "dina@nestnook.eg", joinedAt: "2025-02-07", about: "Calm nursery and sleep pieces in natural materials." },
  s_roamkids: { owner: "Sherif Nabil", email: "sherif@roamkids.eg", joinedAt: "2025-09-30", about: "Strollers, car seats and carriers with certified safety ratings." },
};

const SEED_SELLERS: SellerAccount[] = [
  ...Object.values(SELLERS).map((s) => ({ ...s, ...SELLER_OWNERS[s.id], status: "approved" as const })),
  { id: "s_toycorner", slug: "toy-corner", name: "Toy Corner", owner: "Karim Fawzy", email: "karim@toycorner.eg", location: "Ismailia", status: "pending", rating: 0, verified: false, joinedAt: "2026-11-26", about: "Handmade wooden toys from Ismailia." },
];

const SEED_USERS: AdminUser[] = [
  { id: "u_demo", name: "Demo Parent", email: "parent@littlenest.eg", role: "customer", blocked: false },
  { id: "u_mona", name: "Mona Ahmed", email: "mona@example.com", role: "customer", blocked: false },
  { id: "u_omar", name: "Omar Said", email: "omar@example.com", role: "customer", blocked: false },
  { id: "u_salma", name: "Salma Reda", email: "salma@example.com", role: "customer", blocked: false },
  { id: "u_seller", name: "Hossam Ali", email: "seller@littlenest.eg", role: "seller", blocked: false },
  { id: "u_karim", name: "Karim Fawzy", email: "karim@toycorner.eg", role: "seller", blocked: false },
  { id: "u_admin", name: "Nadia Fathy", email: "admin@littlenest.eg", role: "admin", blocked: false },
];

export const DEMO_USERS: Record<"customer" | "seller" | "admin", User> = {
  customer: { id: "u_demo", name: "Demo Parent", email: "parent@littlenest.eg", phone: "+20 100 000 0000", role: "customer" },
  seller: { id: "u_seller", name: "Hossam Ali", email: "seller@littlenest.eg", phone: "+20 111 222 3333", role: "seller", store: { id: "s_smartplay", name: "SmartPlay Toys", specialty: "Educational toys" } },
  admin: { id: "u_admin", name: "Nadia Fathy", email: "admin@littlenest.eg", role: "admin" },
};

/** Everything here is persisted under "mock:*" keys. */
export const market = {
  patches: storage.get<Record<string, Patch>>("mock:productPatches", {}),
  custom: storage.get<Product[]>("mock:customProducts", []),
  removed: storage.get<string[]>("mock:removedProducts", []),
  sellers: storage.get<SellerAccount[]>("mock:sellers", SEED_SELLERS),
  users: storage.get<AdminUser[]>("mock:users", SEED_USERS),
  steps: storage.get<Record<string, OrderStep>>("mock:orderSteps", {}),
  profiles: storage.get<Record<string, { name: string; phone?: string }>>("mock:profiles", {}),
  persist() {
    storage.set("mock:productPatches", this.patches);
    storage.set("mock:customProducts", this.custom);
    storage.set("mock:removedProducts", this.removed);
    storage.set("mock:sellers", this.sellers);
    storage.set("mock:users", this.users);
    storage.set("mock:orderSteps", this.steps);
    storage.set("mock:profiles", this.profiles);
  },
};

// ───────────── catalog ─────────────

const applyPatch = (p: Product): Product => {
  const patch = market.patches[p.id];
  if (!patch) return p;
  const { stock, ...fields } = patch;
  return {
    ...p,
    ...fields,
    colors: p.colors.map((c): ColorVariant => ({ ...c, stock: stock?.[c.id] ?? c.stock })),
  };
};

const sellerStatus = (sellerId: string) => market.sellers.find((s) => s.id === sellerId)?.status ?? "approved";

/** Every product a seller owns, including unpublished ones (seller and admin views). */
export function allProducts(): Product[] {
  return [...PRODUCTS.map(applyPatch), ...market.custom];
}

/** What shoppers see: not removed by an admin, from an approved seller. */
export function liveProducts(): Product[] {
  return allProducts().filter((p) => !market.removed.includes(p.id) && sellerStatus(p.seller.id) === "approved");
}

export function findLiveProduct(idOrSlug: string): Product | undefined {
  return liveProducts().find((p) => p.id === idOrSlug || p.slug === idOrSlug);
}

export function liveIndex(): Map<string, Product> {
  return new Map(liveProducts().map((p) => [p.id, p]));
}

// ───────────── people ─────────────

/** The signed-in user, read from the bearer token (the real API does the same server-side). */
export function currentUser(): User | null {
  const token = tokenStore.get();
  if (!token?.startsWith("mock.")) return null;
  try {
    const email = atob(token.split(".")[1]);
    const demo = Object.values(DEMO_USERS).find((u) => u.email === email);
    const known = market.users.find((u) => u.email === email);
    const base: User | null = demo ?? (known ? { id: known.id, name: known.name, email: known.email, role: known.role } : null);
    if (!base) return null;
    const seller = market.sellers.find((s) => s.email === email);
    const profile = market.profiles[base.id];
    // An approved store makes the account a seller; a pending or rejected one is shown to the customer.
    const role = base.role === "admin" ? "admin" : seller?.status === "approved" ? "seller" : "customer";
    return { ...base, ...profile, role, store: seller ? { id: seller.id, name: seller.name, status: seller.status } : base.store };
  } catch {
    return null;
  }
}

export function rememberUser(user: User) {
  if (!market.users.some((u) => u.email === user.email)) {
    market.users.push({ id: user.id, name: user.name, email: user.email, role: user.role, blocked: false });
    market.persist();
  }
}

export const isBlocked = (email: string) => market.users.some((u) => u.email === email && u.blocked);

// ───────────── orders ─────────────

const withSteps = (o: Order): Order => ({
  ...o,
  sellerOrders: o.sellerOrders.map((so) => {
    const step = market.steps[so.id] ?? so.step;
    return { ...so, step, trackingCode: so.trackingCode ?? (step >= 2 ? `EG-${so.sellerId.slice(2, 4).toUpperCase()}-${so.id.replace(/\D/g, "").slice(-5)}` : undefined) };
  }),
});

/** Orders the shopper placed (seed history + new orders), with seller status updates applied. */
export function customerOrders(created: Order[]): Order[] {
  return [...created, ...SEED_ORDERS].map(withSteps);
}

/** Every order on the marketplace (other shoppers too) — seller and admin views. */
export function marketplaceOrders(created: Order[]): Order[] {
  return [...created, ...SEED_ORDERS, ...SEED_MARKET_ORDERS].map(withSteps).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
