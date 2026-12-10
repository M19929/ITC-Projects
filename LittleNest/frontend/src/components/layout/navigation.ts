import { BarChart3, Bot, CreditCard, GitCompareArrows, Heart, Home, Package, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Store, User, UserRound, type LucideIcon } from "lucide-react";
import type { UserRole } from "@/types";
import { paths } from "@/app/paths";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Match nested routes too (e.g. /product/:slug). */
  match?: (pathname: string) => boolean;
}

/** The 7 core storefront pages. */
export const MAIN_NAV: NavItem[] = [
  { to: paths.home, label: "Home", icon: Home, match: (p) => p === "/" },
  { to: paths.shop, label: "Shop catalog", icon: ShoppingBag },
  { to: "/product/striped-cotton-baby-bodysuit", label: "Product details", icon: Sparkles, match: (p) => p.startsWith("/product/") },
  { to: paths.cart, label: "My cart", icon: ShoppingCart },
  { to: paths.checkout, label: "Checkout", icon: CreditCard },
  { to: paths.orders, label: "My orders", icon: Package },
  { to: paths.account, label: "Login / Register", icon: User },
];

/** Shopper add-ons: saved items, comparison, AI help and the family profile. */
export const NEST_NAV: NavItem[] = [
  { to: paths.wishlist, label: "Wishlist", icon: Heart },
  { to: paths.compare, label: "Compare", icon: GitCompareArrows },
  { to: paths.assistant, label: "AI shopping assistant", icon: Bot },
  { to: paths.profile, label: "Profile & children", icon: UserRound },
];

/** Dashboard links per role (sidebar + menu). */
export const ROLE_NAV: Record<UserRole, { title: string; items: NavItem[] }> = {
  customer: {
    title: "My account",
    items: [
      { to: paths.profile, label: "Profile & children", icon: UserRound },
      { to: paths.wishlist, label: "Wishlist", icon: Heart },
      { to: paths.orders, label: "My orders", icon: Package },
      { to: paths.assistant, label: "AI assistant", icon: Bot },
      { to: paths.compare, label: "Compare", icon: GitCompareArrows },
    ],
  },
  seller: {
    title: "Seller centre",
    items: [
      { to: paths.sellerStore, label: "My store", icon: Store, match: (p) => p === paths.sellerStore },
      { to: paths.sellerOrders, label: "Orders & stats", icon: BarChart3 },
      { to: paths.profile, label: "My profile", icon: UserRound },
    ],
  },
  admin: {
    title: "Admin",
    items: [
      { to: paths.admin, label: "Admin dashboard", icon: ShieldCheck },
      { to: paths.profile, label: "My profile", icon: UserRound },
    ],
  },
};
