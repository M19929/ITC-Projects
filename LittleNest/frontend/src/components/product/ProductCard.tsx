import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Check, Eye, Plus, ShoppingBag, Store } from "lucide-react";
import { paths } from "@/app/paths";
import { useCart } from "@/context/CartContext";
import { useUI } from "@/context/UIContext";
import type { Product } from "@/types";
import { cn } from "@/utils/cn";
import { Badge, Rating } from "../ui/Primitives";
import { ProductImage } from "../ui/ProductImage";
import { AgeBadge, Price, SmallPartsBadge, variantName } from "./ProductMeta";
import { CompareButton, WishlistButton } from "./ShortlistButtons";
import { ColorSwatches } from "./Variants";

/** Quick add: adds directly when there's no size to choose, otherwise opens Quick View. */
export function useQuickAdd(product: Product, colorId: string) {
  const { add } = useCart();
  const { notify, openQuickView } = useUI();
  const [added, setAdded] = useState(false);
  const color = product.colors.find((c) => c.id === colorId) ?? product.colors[0];
  const run = () => {
    if (product.sizes.length) return openQuickView(product.id);
    add(product, color.id, "", 1);
    notify(`${variantName(product, color.name)} added to cart`);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  };
  return { run, added, needsSize: product.sizes.length > 0 };
}

export function ProductCard({ product, layout = "grid", priority }: { product: Product; layout?: "grid" | "wide"; priority?: boolean }) {
  const [colorId, setColorId] = useState(product.colors[0].id);
  const [hover, setHover] = useState(false);
  const { openQuickView } = useUI();
  const color = product.colors.find((c) => c.id === colorId) ?? product.colors[0];
  const quick = useQuickAdd(product, color.id);
  const href = paths.product(product.slug, product.colors.length > 1 ? color.id : undefined);
  const image = hover ? color.images[1] ?? color.images[0] : color.images[0];
  const wide = layout === "wide";

  return (
    <article
      data-testid="product-card"
      data-product-id={product.id}
      className={cn(
        "group relative flex rounded-4xl border border-line bg-paper p-3 shadow-soft transition-[transform,box-shadow] duration-300 ease-soft hover:-translate-y-1 hover:shadow-lift",
        wide ? "flex-col gap-3 min-[520px]:flex-row min-[520px]:gap-4" : "flex-col",
      )}
    >
      <div
        onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
        onPointerLeave={() => setHover(false)}
        className={cn("relative overflow-hidden rounded-3xl bg-cream", wide ? "aspect-[4/3.2] w-full shrink-0 min-[520px]:aspect-square min-[520px]:w-[42%]" : "aspect-[4/3.6] w-full")}>
        <Link to={href} aria-label={variantName(product, color.name)} className="absolute inset-0 block" tabIndex={-1}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.div
              key={image}
              className="absolute inset-0"
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <ProductImage src={image} alt={variantName(product, color.name)} className="size-full" eager={priority} />
            </motion.div>
          </AnimatePresence>
        </Link>
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
          {product.isNew && <Badge tone="butter">New</Badge>}
          {product.compareAtPrice && <Badge tone="blush">Sale</Badge>}
        </div>
        <WishlistButton product={product} className="absolute right-2.5 top-2.5 z-10" />
        <button
          type="button"
          aria-label={`Quick view ${product.name}`}
          onClick={() => openQuickView(product.id)}
          className="absolute right-2.5 top-[3.4rem] z-10 inline-flex size-10 items-center justify-center rounded-full bg-paper/95 text-brand shadow-soft transition-all duration-200 hover:scale-105 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
        >
          <Eye className="size-[18px]" aria-hidden />
        </button>
        <span className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-end gap-1.5">
          <AgeBadge product={product} />
          <SmallPartsBadge product={product} />
        </span>
      </div>

      <div className={cn("flex min-w-0 flex-1 flex-col gap-2", wide ? "px-1.5 pb-1.5 min-[520px]:px-0 min-[520px]:py-1 min-[520px]:pr-1" : "px-1.5 pb-1.5 pt-3.5")}>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand">
          <Store className="size-3.5" aria-hidden />
          {product.seller.name}
        </span>
        <h3 className="font-display text-lg leading-snug text-ink">
          <Link to={href} className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline" data-testid="product-link">
            {product.name}
          </Link>
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <Rating value={product.rating} count={product.reviewCount} />
          {product.materials[0] && (
            <span className="truncate text-xs text-ink-soft">
              {product.materials[0].percent}% {product.materials[0].name}
            </span>
          )}
        </div>
        {/* Interactive controls sit above the card-wide link overlay. */}
        <div className="relative z-10 mt-0.5 flex min-h-8 flex-wrap items-center justify-between gap-2">
          <ColorSwatches colors={product.colors} value={color.id} onChange={setColorId} size="sm" name={product.name} />
          <CompareButton product={product} className="-mr-1 ml-auto" />
        </div>
        <div className="relative z-10 mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-2">
          <Price product={product} />
          <button
            type="button"
            onClick={quick.run}
            data-testid="quick-add"
            aria-label={quick.needsSize ? `Choose size for ${product.name}` : `Add ${product.name} to cart`}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-white shadow-clay transition-[background-color,transform] duration-200 active:scale-95",
              quick.added ? "bg-brand-hover" : "bg-brand hover:bg-brand-hover",
            )}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={quick.added ? "done" : "add"}
                initial={{ y: 8, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -8, opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="inline-flex items-center gap-1.5"
              >
                {quick.added ? <Check className="size-4" aria-hidden /> : quick.needsSize ? <ShoppingBag className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
                {quick.added ? "Added" : quick.needsSize ? "Choose size" : "Add"}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton({ layout = "grid" }: { layout?: "grid" | "wide" }) {
  return (
    <div className={cn("flex rounded-4xl border border-line bg-paper p-3", layout === "wide" ? "flex-row gap-4" : "flex-col gap-3")} aria-hidden>
      <div className={cn("animate-pulse rounded-3xl bg-line/60", layout === "wide" ? "aspect-square w-[42%]" : "aspect-[4/3.6] w-full")} />
      <div className="flex flex-1 flex-col gap-2.5 p-1.5">
        <div className="h-3 w-24 animate-pulse rounded-full bg-line/70" />
        <div className="h-5 w-3/4 animate-pulse rounded-full bg-line/70" />
        <div className="h-3 w-1/2 animate-pulse rounded-full bg-line/70" />
        <div className="mt-2 flex gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="size-6 animate-pulse rounded-full bg-line/70" />
          ))}
        </div>
        <div className="mt-auto flex justify-between pt-3">
          <div className="h-5 w-14 animate-pulse rounded-full bg-line/70" />
          <div className="h-10 w-20 animate-pulse rounded-full bg-line/70" />
        </div>
      </div>
    </div>
  );
}
