/*
 * Shapes for the account, seller and admin add-ons (profile, children, wishlist,
 * AI assistant, comparison, seller store, admin). They mirror the JSON the
 * backend is expected to return, exactly like the storefront types.
 */
import type { CategoryId, Material, Product } from "./product";
import type { OrderStep } from "./order";
import type { UserRole } from "./user";

/** A child profile. Age guidance, warnings and AI recommendations use the selected child. */
export interface ChildProfile {
  id: string;
  name: string;
  /** ISO date (YYYY-MM-DD). */
  dob: string;
  interests: string[];
  /** Required by the Identity API. */
  gender?: ChildGender;
}

export type ChildGender = "Female" | "Male";

export type NewChildInput = Omit<ChildProfile, "id">;

export interface ProfileInput {
  name: string;
  phone?: string;
}

// ───────────── AI assistant & comparison ─────────────

export type FitLevel = "danger" | "warn" | "info";

/** One age/safety message about a product for a specific child. */
export interface FitWarning {
  level: FitLevel;
  text: string;
}

export interface Recommendation {
  product: Product;
  score: number;
  /** Short reasons, shown as chips ("Fits 2 years", "Under EGP 500", "Matches: puzzles"). */
  reasons: string[];
}

export interface AssistantReply {
  /** The assistant's message (matches the language of the question). */
  reply: string;
  items: Recommendation[];
  /** What the assistant understood, shown so parents can correct it. */
  understood: { ageMonths?: number; budget?: number; categories: CategoryId[]; childName?: string };
  /** Follow-up prompts the parent can tap. */
  suggestions: string[];
  /** "ai-service": answered by the LittleNest AI service; "local": built-in rules (mock mode or AI service offline). */
  source?: "ai-service" | "local";
}

export type SuitabilityStatus = "Suitable" | "PartiallySuitable" | "NotSuitable";

/** AI check on the product page: fit for the selected child, fabric and safety in plain words. */
export interface ProductInsight {
  fit: { status: SuitabilityStatus; childName: string; reasons: string[] } | null;
  fabric: string;
  safety: string;
  notice: string;
  source: "ai-service" | "local";
}

export interface AssistantQuery {
  message: string;
  child?: ChildProfile | null;
}

export interface CompareInsight {
  icon: "price" | "rating" | "fabric" | "safety" | "child" | "age";
  text: string;
}

// ───────────── seller ─────────────

export type SellerStatus = "approved" | "pending" | "rejected";

export interface SellerAccount {
  id: string;
  name: string;
  slug: string;
  owner: string;
  email: string;
  location: string;
  about?: string;
  status: SellerStatus;
  rating: number;
  verified: boolean;
  joinedAt: string;
}

export interface StoreProfileInput {
  name: string;
  location: string;
  about?: string;
}

/** What a seller sends to create or edit a product. Server builds the full Product. */
export interface SellerProductInput {
  name: string;
  shortDescription: string;
  price: number;
  categoryId: CategoryId;
  minAgeMonths: number;
  maxAgeMonths: number;
  materials: Material[];
  hasSmallParts: boolean;
  sizes: string[];
  colors: { id?: string; name: string; hex: string; stock: number; image?: string }[];
  /** Editing: the total stock the form was opened with. Stock is only saved when it differs, and only if
   *  the product still has this stock (orders may have changed it meanwhile). */
  expectedStock?: number;
}

export interface SellerProductPatch {
  price?: number;
  /** Stock per colour id. */
  stock?: Record<string, number>;
}

/** One seller's part of a customer order, as the seller sees it. */
export interface SellerOrderRow {
  orderId: string;
  orderNumber: string;
  sellerOrderId: string;
  sellerId: string;
  sellerName: string;
  customer: string;
  createdAt: string;
  items: { name: string; colorName: string; size: string; quantity: number; image: string }[];
  total: number;
  step: OrderStep;
  /** Real API: the shipment whose status the seller/admin updates. */
  shipmentId?: string;
  cancelled?: boolean;
}

export interface SellerStats {
  revenue: number;
  orders: number;
  toPrepare: number;
  lowStock: number;
  /** Revenue per day for the last 7 days, oldest first. */
  daily: { date: string; total: number }[];
}

// ───────────── admin ─────────────

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  blocked: boolean;
}

export interface AdminOverview {
  /** Undefined when the backend has no user directory (real API). */
  users?: number;
  sellers: number;
  pendingSellers: number;
  products: number;
  orders: number;
  gmv: number;
}
