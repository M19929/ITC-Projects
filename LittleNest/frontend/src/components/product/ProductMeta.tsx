import { AlertTriangle, Baby, Droplets, Layers, ShieldCheck, Sparkles } from "lucide-react";
import { ageGroup } from "@/data/taxonomy";
import type { AgeGroupId, Product } from "@/types";
import { ageRangeLabel, minAgeLabel, money } from "@/utils/format";
import { cn } from "@/utils/cn";

export function Price({ product, className }: { product: Product; className?: string }) {
  const off = product.compareAtPrice ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0;
  return (
    <span className={cn("inline-flex items-baseline gap-2", className)}>
      <span className="font-bold text-ink">{money(product.price)}</span>
      {product.compareAtPrice && (
        <>
          <s className="text-sm text-ink-soft">{money(product.compareAtPrice)}</s>
          <span className="text-xs font-bold text-danger">−{off}%</span>
        </>
      )}
    </span>
  );
}

/** Age suitability and small-parts guidance, based only on the product's own data. */
export function SafetyNote({ product, className }: { product: Product; className?: string }) {
  const caution = product.hasSmallParts;
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-3xl p-4 text-sm",
        caution ? "bg-sand text-sand-ink" : "bg-brand-mist text-brand-ink",
        className,
      )}
    >
      {caution ? <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden /> : <ShieldCheck className="mt-0.5 size-5 shrink-0" aria-hidden />}
      <div>
        <p className="font-bold">
          {ageGroup(product.ageGroupId).label} · recommended for ages {ageRangeLabel(product.minAgeMonths, product.maxAgeMonths)}
        </p>
        <p className="mt-0.5 opacity-90">
          {caution
            ? "Contains small parts. Not suitable for children under 3; adult supervision recommended."
            : `No small parts. Suitable from ${product.minAgeMonths === 0 ? "birth" : minAgeLabel(product.minAgeMonths)}${product.certifications.length ? `, tested to ${product.certifications.slice(0, 2).join(" & ")}` : ""}.`}
        </p>
      </div>
    </div>
  );
}

/** Colours follow the age sequence (Newborns pink → Toddlers blue → Preschool sand → Kids butter). */
const AGE_TONE: Record<AgeGroupId, string> = {
  "0-12m": "bg-blush text-blush-ink",
  "1-3y": "bg-sky text-sky-ink",
  "3-5y": "bg-sand text-sand-ink",
  "6-9y": "bg-butter text-butter-ink",
};

/** The product's age band ("Toddlers · 1–3y"), shown over product images. */
export function AgeBadge({ product, size = "sm", className }: { product: Pick<Product, "ageGroupId">; size?: "sm" | "md"; className?: string }) {
  const g = ageGroup(product.ageGroupId);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full font-bold shadow-soft ring-1 ring-white/80",
        size === "md" ? "px-3.5 py-1.5 text-sm" : "px-2.5 py-1 text-xs",
        AGE_TONE[g.id],
        className,
      )}
      data-testid="age-badge"
      data-age-group={g.id}
    >
      <Baby className={size === "md" ? "size-4" : "size-3.5"} aria-hidden />
      {g.name} · {g.band}
    </span>
  );
}

/** Choking-hazard flag, shown next to the age badge. */
export function SmallPartsBadge({ product, className }: { product: Pick<Product, "hasSmallParts" | "minAgeMonths">; className?: string }) {
  if (!product.hasSmallParts) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-danger-soft px-2.5 py-1 text-xs font-bold text-danger shadow-soft ring-1 ring-white/80", className)} data-testid="small-parts-badge">
      <AlertTriangle className="size-3.5" aria-hidden /> Small parts · {minAgeLabel(Math.max(36, product.minAgeMonths))}
    </span>
  );
}

/** "Romper (Oat)" for products with color options, just "Rainbow Stacker" for single-variant items. */
export const variantName = (p: Product, colorName: string) => (p.colors.length > 1 ? `${p.name} (${colorName})` : p.name);

/** Short product facts shown under the gallery: material, a key spec and a care tip. */
export function ProductHighlights({ product, className }: { product: Product; className?: string }) {
  const material = product.materials.map((m) => `${m.percent}% ${m.name}`).join(" · ");
  const spec = product.specs[0];
  const items = [
    { icon: Layers, label: "Material", text: material },
    spec && { icon: Sparkles, label: spec.label, text: spec.value },
    product.care[0] && { icon: Droplets, label: "Care", text: product.care[0] },
  ].filter(Boolean) as { icon: typeof Layers; label: string; text: string }[];
  return (
    <ul className={cn("grid gap-2 sm:grid-cols-3", className)} data-testid="product-highlights">
      {items.map(({ icon: Icon, label, text }) => (
        <li key={label} className="flex gap-2.5 rounded-2xl bg-cream px-3 py-2.5 text-xs leading-snug">
          <Icon className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
          <span>
            <span className="block font-bold text-ink">{label}</span>
            <span className="text-ink-soft">{text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
