import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { FamilyProvider } from "@/context/FamilyContext";
import { ShortlistProvider } from "@/context/ShortlistContext";
import { UIProvider } from "@/context/UIContext";
import { SmoothScrollProvider } from "@/hooks/useSmoothScroll";

/** All global state, in one place. Order: auth → cart (may need the user) → UI → family & shortlist (need user + toasts). */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <SmoothScrollProvider>
        <AuthProvider>
          <CartProvider>
            <UIProvider>
              <FamilyProvider>
                <ShortlistProvider>{children}</ShortlistProvider>
              </FamilyProvider>
            </UIProvider>
          </CartProvider>
        </AuthProvider>
      </SmoothScrollProvider>
    </MotionConfig>
  );
}
