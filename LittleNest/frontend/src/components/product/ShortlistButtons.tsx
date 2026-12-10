import { AnimatePresence, motion } from "motion/react";
import { GitCompareArrows, Heart } from "lucide-react";
import { useShortlist } from "@/context/ShortlistContext";
import type { Product } from "@/types";
import { cn } from "@/utils/cn";

/** `floating` sits on product images (caller positions it), `mini` is a small outlined icon button, `inline` has a label. */
export function WishlistButton({ product, variant = "floating", className }: { product: Product; variant?: "floating" | "mini" | "inline"; className?: string }) {
  const { inWishlist, toggleWishlist } = useShortlist();
  const on = inWishlist(product.id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
      title={on ? "Saved to wishlist" : "Save to wishlist"}
      onClick={() => toggleWishlist(product.id, product.name)}
      data-testid="wishlist-toggle"
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full transition-[background-color,color,transform] duration-200 active:scale-90",
        variant === "floating"
          ? "size-10 bg-paper/95 shadow-soft hover:scale-105"
          : variant === "mini"
            ? "relative size-8 bg-paper ring-1 ring-line hover:bg-blush/50"
            : "relative h-14 border border-line bg-paper px-5 text-sm font-semibold hover:border-blush-ink/40 hover:bg-blush/50",
        on ? "text-blush-ink" : "text-brand",
        className,
      )}
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={on ? "on" : "off"}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.4, opacity: 0 }}
          transition={{ type: "spring", stiffness: 520, damping: 18 }}
          className="inline-flex"
        >
          <Heart className="size-[18px]" fill={on ? "currentColor" : "none"} aria-hidden />
        </motion.span>
      </AnimatePresence>
      {variant === "inline" && <span>{on ? "Saved" : "Save"}</span>}
    </button>
  );
}

export function CompareButton({ product, variant = "chip", className }: { product: Product; variant?: "chip" | "inline"; className?: string }) {
  const { inCompare, toggleCompare } = useShortlist();
  const on = inCompare(product.id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Remove ${product.name} from compare` : `Compare ${product.name}`}
      onClick={() => toggleCompare(product.id, product.name)}
      data-testid="compare-toggle"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-semibold transition-colors duration-200",
        variant === "chip" ? "h-8 px-3 text-xs" : "h-14 border px-5 text-sm",
        on ? "bg-sky text-sky-ink" : variant === "chip" ? "text-ink-soft hover:bg-sky/60 hover:text-sky-ink" : "border-line bg-paper text-brand hover:border-sky-ink/30 hover:bg-sky/50",
        on && variant === "inline" && "border-sky",
        className,
      )}
    >
      <GitCompareArrows className="size-4" aria-hidden />
      {on ? "Comparing" : "Compare"}
    </button>
  );
}
