import { FEATURES } from "@/services/api/config";
import type { Promo } from "@/types";

export const PROMOS: Promo[] = [
  { code: "NEST10", kind: "percent", value: 10, description: "10% off your order" },
  { code: "WELCOME15", kind: "percent", value: 15, minSubtotal: 1000, description: "15% off orders over EGP 1,000" },
  { code: "FREESHIP", kind: "free-shipping", value: 0, description: "Free shipping on every package" },
];

/**
 * Flat shipping per seller package, waived when a package reaches the threshold (mock demo only:
 * the real checkout charges exactly the server cart total, so the storefront shows no shipping fee).
 */
export const SHIPPING_PER_PACKAGE = FEATURES.shippingFees ? 50 : 0;
export const FREE_SHIPPING_THRESHOLD = 1000;
