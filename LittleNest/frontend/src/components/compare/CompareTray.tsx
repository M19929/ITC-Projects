import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, GitCompareArrows, X } from "lucide-react";
import { paths } from "@/app/paths";
import { useShortlist, MAX_COMPARE } from "@/context/ShortlistContext";
import { useUI } from "@/context/UIContext";
import { useAsync } from "@/hooks/useAsync";
import { productsApi } from "@/services/api";
import { Portal } from "../overlay/Overlay";
import { ProductImage } from "../ui/ProductImage";

/** Bottom tray that collects products for comparison while browsing. */
export function CompareTray() {
  const { compare, toggleCompare, clearCompare } = useShortlist();
  const { pathname } = useLocation();
  const { cartOpen, menuOpen, quickViewId } = useUI();
  const { data } = useAsync((signal) => productsApi.byIds(compare, signal), [compare.join(",")]);
  const hidden = pathname === paths.compare || pathname === paths.checkout || /^\/(seller|admin)(\/|$)/.test(pathname) || cartOpen || menuOpen || Boolean(quickViewId);
  const items = compare.map((id) => data?.find((p) => p.id === id)).filter(Boolean);

  return (
    <Portal>
      <AnimatePresence>
        {compare.length > 0 && !hidden && (
          <motion.div
            key="tray"
            role="region"
            aria-label="Products to compare"
            initial={{ y: 120, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 120, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 right-[4.75rem] z-widget flex justify-center sm:inset-x-40"
            data-testid="compare-tray"
            data-floating
          >
            <div className="pointer-events-auto flex w-full items-center gap-2 rounded-full border border-line bg-paper py-1.5 pl-3 pr-1.5 shadow-lift sm:w-auto">
              <GitCompareArrows className="hidden size-5 shrink-0 text-brand sm:block" aria-hidden />
              <ul className="flex items-center -space-x-2">
                {Array.from({ length: MAX_COMPARE }, (_, i) => {
                  const p = items[i];
                  return (
                    <li key={p?.id ?? `slot-${i}`} className="relative">
                      {p ? (
                        <motion.div layout initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="group relative">
                          <ProductImage src={p.colors[0].images[0]} alt={p.name} className="size-9 rounded-full ring-2 ring-paper" />
                          <button
                            type="button"
                            onClick={() => toggleCompare(p.id)}
                            aria-label={`Remove ${p.name} from compare`}
                            className="absolute -right-1 -top-1 hidden size-4 items-center justify-center rounded-full bg-ink text-white group-hover:flex group-focus-within:flex"
                          >
                            <X className="size-3" aria-hidden />
                          </button>
                        </motion.div>
                      ) : (
                        <span className="block size-9 rounded-full border-2 border-dashed border-line bg-cream ring-2 ring-paper" aria-hidden />
                      )}
                    </li>
                  );
                })}
              </ul>
              <span className="ml-1 hidden whitespace-nowrap text-sm font-semibold text-ink min-[400px]:inline">
                {compare.length}/{MAX_COMPARE}
              </span>
              <button type="button" onClick={clearCompare} className="rounded-full px-2.5 py-2 text-xs font-semibold text-ink-soft hover:bg-brand-mist hover:text-brand">
                Clear
              </button>
              <Link
                to={paths.compare}
                className="ml-auto inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover"
                data-testid="compare-go"
              >
                Compare <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}
