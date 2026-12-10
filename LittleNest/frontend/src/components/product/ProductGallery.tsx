import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { ColorVariant } from "@/types";
import { cn } from "@/utils/cn";
import { ProductImage } from "../ui/ProductImage";

const VIEW_LABELS = ["Main photo", "Second view", "Third view", "Fourth view"];

/** Gallery for the selected color. Switching color keeps the current view and cross-fades. */
export function ProductGallery({
  name,
  color,
  compact,
  showColor = true,
  overlay,
}: {
  name: string;
  color: ColorVariant;
  compact?: boolean;
  showColor?: boolean;
  /** Badges shown over the top-left of the main photo (age band, small parts). */
  overlay?: ReactNode;
}) {
  const [view, setView] = useState(0);
  // A colour may have fewer views than the previous one; fall back to its main photo.
  const current = Math.min(view, color.images.length - 1);
  const src = color.images[current];

  // Preload the other views of this color so thumbnail clicks are instant.
  useEffect(() => {
    color.images.forEach((s) => {
      const img = new Image();
      img.src = s;
    });
  }, [color]);

  return (
    <div className="flex flex-col gap-3">
      <div className={cn("relative overflow-hidden rounded-3xl bg-cream", compact ? "aspect-square" : "aspect-square lg:aspect-[1/0.95]")}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={src}
            className="absolute inset-0"
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <ProductImage src={src} alt={showColor ? `${name} in ${color.name}, ${VIEW_LABELS[current].toLowerCase()}` : `${name}, ${VIEW_LABELS[current].toLowerCase()}`} className="size-full" eager />
          </motion.div>
        </AnimatePresence>
        {overlay && <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-wrap gap-1.5">{overlay}</div>}
        {showColor && (
          <span className="absolute bottom-3 left-3 rounded-full bg-paper/95 px-3 py-1 text-xs font-semibold text-ink shadow-soft" data-testid="gallery-color">
            {color.name}
          </span>
        )}
      </div>
      {color.images.length > 1 && (
      <div className="flex gap-2.5" role="tablist" aria-label="Product images">
        {color.images.map((s, i) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={current === i}
            aria-label={VIEW_LABELS[i]}
            onClick={() => setView(i)}
            className={cn(
              "overflow-hidden rounded-2xl border-2 transition-colors duration-200",
              compact ? "size-14" : "size-16 sm:size-20",
              current === i ? "border-brand" : "border-line hover:border-brand/40",
            )}
          >
            <ProductImage src={s} alt="" className="size-full" />
          </button>
        ))}
      </div>
      )}
    </div>
  );
}
