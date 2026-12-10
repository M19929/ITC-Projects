import { createBrowserRouter, createHashRouter, type RouteObject } from "react-router-dom";
import type { ReactElement } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { FEATURES } from "@/services/api/config";
import { AppLayout } from "@/components/layout/AppLayout";
import HomePage from "@/pages/HomePage";
import RouteErrorPage from "@/pages/RouteErrorPage";
import { lazyPage } from "./lazyPage";
import { paths } from "./paths";

// Code-split every page except Home (first paint). lazyPage recovers from stale/missing chunks.
const ShopPage = lazyPage(() => import("@/pages/ShopPage"));
const ProductDetailsPage = lazyPage(() => import("@/pages/ProductDetailsPage"));
const CartPage = lazyPage(() => import("@/pages/CartPage"));
const CheckoutPage = lazyPage(() => import("@/pages/CheckoutPage"));
const OrdersPage = lazyPage(() => import("@/pages/OrdersPage"));
const AuthPage = lazyPage(() => import("@/pages/AuthPage"));
const NotFoundPage = lazyPage(() => import("@/pages/NotFoundPage"));
const PhotoCreditsPage = lazyPage(() => import("@/pages/PhotoCreditsPage"));
// Shopper add-ons
const WishlistPage = lazyPage(() => import("@/pages/account/WishlistPage"));
const ComparePage = lazyPage(() => import("@/pages/account/ComparePage"));
const AssistantPage = lazyPage(() => import("@/pages/account/AssistantPage"));
const ProfilePage = lazyPage(() => import("@/pages/account/ProfilePage"));
// Seller & admin dashboards
const SellerStorePage = lazyPage(() => import("@/pages/seller/SellerStorePage"));
const SellerOrdersPage = lazyPage(() => import("@/pages/seller/SellerOrdersPage"));
const AdminPage = lazyPage(() => import("@/pages/admin/AdminPage"));

/** Mock mode allows guest checkout; the real API needs a signed-in shopper for checkout and orders. */
const guestOk = (page: ReactElement, area: string) => (FEATURES.guestCheckout ? page : <ProtectedRoute area={area}>{page}</ProtectedRoute>);

/** Storefront pages plus the account, seller and admin add-ons, all inside the same shell and theme. */
export const storefrontRoutes: RouteObject[] = [
  {
    element: <AppLayout />,
    // Last resort if the layout itself fails.
    errorElement: <RouteErrorPage />,
    children: [
      {
        // Page-level errors render inside the layout, so the header and menu keep working.
        errorElement: <RouteErrorPage inline />,
        children: [
          { path: paths.home, element: <HomePage /> },
          { path: paths.shop, element: <ShopPage /> },
          { path: paths.productPattern, element: <ProductDetailsPage /> },
          { path: paths.cart, element: <CartPage /> },
          { path: paths.checkout, element: guestOk(<CheckoutPage />, "checkout") },
          { path: paths.orders, element: guestOk(<OrdersPage />, "your orders") },
          { path: paths.account, element: <AuthPage /> },
          { path: paths.photoCredits, element: <PhotoCreditsPage /> },
          { path: paths.wishlist, element: <WishlistPage /> },
          { path: paths.compare, element: <ComparePage /> },
          { path: paths.assistant, element: <AssistantPage /> },
          { path: paths.profile, element: <ProtectedRoute><ProfilePage /></ProtectedRoute> },
          { path: paths.sellerStore, element: <ProtectedRoute role="seller"><SellerStorePage /></ProtectedRoute> },
          { path: paths.sellerOrders, element: <ProtectedRoute role="seller"><SellerOrdersPage /></ProtectedRoute> },
          { path: paths.admin, element: <ProtectedRoute role="admin"><AdminPage /></ProtectedRoute> },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

// VITE_ROUTER=hash is used for static previews (no server-side rewrites); production uses clean URLs.
const createRouter = import.meta.env.VITE_ROUTER === "hash" ? createHashRouter : createBrowserRouter;

export const router = createRouter(storefrontRoutes, {
  future: {
    v7_relativeSplatPath: true,
    v7_fetcherPersist: true,
    v7_normalizeFormMethod: true,
    v7_partialHydration: true,
    v7_skipActionErrorRevalidation: true,
  },
});
