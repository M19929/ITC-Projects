import type { Product } from "./product";

/** What the client stores (and what a cart endpoint would accept). */
export interface CartItem {
  productId: string;
  colorId: string;
  size: string;
  quantity: number;
}

/** A cart item joined with its product for display. */
export interface CartLine extends CartItem {
  key: string;
  product: Product;
  unitPrice: number;
  lineTotal: number;
}

/** Items grouped by seller — each group ships as its own package. */
export interface SellerPackage {
  sellerId: string;
  sellerName: string;
  lines: CartLine[];
  subtotal: number;
  shipping: number;
}

export type PromoKind = "percent" | "free-shipping" | "fixed";

export interface Promo {
  code: string;
  kind: PromoKind;
  value: number;
  minSubtotal?: number;
  description: string;
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  shipping: number;
  discount: number;
  total: number;
}
