/** Single source of truth for URLs. */
export const paths = {
  home: "/",
  shop: "/shop",
  product: (slug: string, colorId?: string) => `/product/${slug}${colorId ? `?color=${encodeURIComponent(colorId.split("--")[1] ?? colorId)}` : ""}`,
  productPattern: "/product/:slug",
  cart: "/cart",
  checkout: "/checkout",
  orders: "/orders",
  account: "/account",
  photoCredits: "/photo-credits",
  // Shopper add-ons
  wishlist: "/wishlist",
  compare: "/compare",
  assistant: "/assistant",
  profile: "/profile",
  // Seller & admin dashboards
  sellerStore: "/seller",
  sellerOrders: "/seller/orders",
  admin: "/admin",
} as const;

export const shopWith = (params: Record<string, string | number | boolean | undefined>) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v !== undefined && v !== "" && v !== false && q.set(k, String(v)));
  const s = q.toString();
  return s ? `${paths.shop}?${s}` : paths.shop;
};
