import { useState } from "react";
import { Baby } from "lucide-react";
import { cn } from "@/utils/cn";

/**
 * Image with a branded fallback and a soft fade-in. Reserves its box, so no layout shift: the parent sets
 * the size (aspect-square / size-*), and width/height give the browser the intrinsic ratio before the file
 * arrives. Below-the-fold images are lazy; `eager` ones (first cards, gallery hero) are fetched first.
 */
export function ProductImage({
  src,
  alt,
  className,
  eager,
  sizes,
  width = 800,
  height = 800,
}: {
  src?: string;
  alt: string;
  className?: string;
  eager?: boolean;
  sizes?: string;
  /** Intrinsic size hint (the catalog photos are square). */
  width?: number;
  height?: number;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);

  if (!src || failed === src) {
    return (
      <div role="img" aria-label={alt} className={cn("flex items-center justify-center bg-gradient-to-br from-blush to-sky", className)}>
        <Baby className="size-8 text-blush-ink/50" aria-hidden />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      sizes={sizes}
      width={width}
      height={height}
      loading={eager ? "eager" : "lazy"}
      // Lower-case HTML attribute: React 18 does not know the camelCase prop yet.
      {...{ fetchpriority: eager ? "high" : "auto" }}
      decoding="async"
      draggable={false}
      onLoad={() => setLoaded(src)}
      onError={() => setFailed(src)}
      className={cn("bg-cream object-cover transition-opacity duration-300", loaded === src ? "opacity-100" : "opacity-0", className)}
    />
  );
}
