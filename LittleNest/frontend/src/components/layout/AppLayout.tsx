import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { Store } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useScrollToTop } from "@/hooks/useSmoothScroll";
import { AssistantWidget } from "../assistant/AssistantWidget";
import { CartDrawer } from "../cart/CartDrawer";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import { CompareTray } from "../compare/CompareTray";
import { QuickView } from "../product/QuickView";
import { Skeleton } from "../ui/Primitives";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { MenuDrawer } from "./MenuDrawer";
import { Toaster } from "./Toaster";

function PageFallback() {
  return (
    <div className="ln-container flex flex-col gap-4 py-10">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

/**
 * Customer storefront shell. Overlays (menu, cart, quick view, toasts) render
 * through a portal, so page transforms never affect them.
 * Floating widgets (AI assistant, compare tray) use `z-widget`, below drawers and modals.
 */
export function AppLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  useScrollToTop(pathname);

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-toast focus:rounded-full focus:bg-paper focus:px-4 focus:py-2 focus:shadow-lift">
        Skip to content
      </a>
      <Header />
      {user?.role === "seller" && !pathname.startsWith("/seller") && (
        <div className="bg-sky text-sky-ink">
          <p className="ln-container flex items-center gap-2 py-2.5 text-sm">
            <Store className="size-4 shrink-0" aria-hidden />
            Seller preview: you're seeing the storefront the way shoppers see it.
          </p>
        </div>
      )}
      <main id="main" className="flex-1">
        <motion.div key={pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </motion.div>
      </main>
      <Footer />
      {/* Overlays and widgets are isolated: if one fails, the page keeps working. */}
      <ErrorBoundary name="Menu" fallback="silent" resetKeys={[pathname]}>
        <MenuDrawer />
      </ErrorBoundary>
      <ErrorBoundary name="Cart" fallback="silent" resetKeys={[pathname]}>
        <CartDrawer />
      </ErrorBoundary>
      <ErrorBoundary name="Quick view" fallback="silent" resetKeys={[pathname]}>
        <QuickView />
      </ErrorBoundary>
      <ErrorBoundary name="Compare tray" fallback="silent" resetKeys={[pathname]}>
        <CompareTray />
      </ErrorBoundary>
      <ErrorBoundary name="AI assistant" fallback="silent" resetKeys={[pathname]}>
        <AssistantWidget />
      </ErrorBoundary>
      <Toaster />
    </div>
  );
}
