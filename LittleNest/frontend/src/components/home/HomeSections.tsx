import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { shopWith } from "@/app/paths";
import { AGE_GROUPS, ageGroup, ageRank } from "@/data/taxonomy";
import { useAsync } from "@/hooks/useAsync";
import { productsApi } from "@/services/api";
import { useReveal } from "@/hooks/useReveal";
import type { AgeGroupId, CategoryId, Product } from "@/types";
import { cn } from "@/utils/cn";
import { spring } from "@/utils/motion";
import { ProductCard, ProductCardSkeleton } from "../product/ProductCard";
import CountUp from "../reactbits/CountUp";
import { EmptyState, ErrorState, SectionHeading } from "../ui/Primitives";
import { ProductImage } from "../ui/ProductImage";
import { AgeArt } from "./AgeArt";

/** Tile colours follow the age sequence: Newborns pink, Toddlers blue, Preschool sand, Kids butter. */
export const AGE_STYLE: Record<AgeGroupId, string> = {
  "0-12m": "bg-blush text-blush-ink",
  "1-3y": "bg-sky text-sky-ink",
  "3-5y": "bg-sand text-sand-ink",
  "6-9y": "bg-butter text-butter-ink",
};

export function ShopByAge({ value, onChange }: { value: AgeGroupId | null; onChange: (v: AgeGroupId | null) => void }) {
  const ref = useReveal<HTMLDivElement>();
  return (
    <section id="shop-by-age" className="scroll-mt-28">
      <SectionHeading
        eyebrow="Find the right fit"
        title="Shop by age"
        action={
          <AnimatePresence>
            {value && (
              <motion.button
                type="button"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                onClick={() => onChange(null)}
                className="inline-flex items-center gap-1.5 rounded-full bg-butter px-4 py-2 text-sm font-semibold text-butter-ink"
              >
                <X className="size-4" aria-hidden /> Show all ages
              </motion.button>
            )}
          </AnimatePresence>
        }
      />
      <div ref={ref} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" data-testid="age-tiles">
        {AGE_GROUPS.map((a) => {
          const on = value === a.id;
          return (
            <motion.button
              key={a.id}
              type="button"
              data-reveal
              aria-pressed={on}
              aria-label={`${a.name} (${a.band})`}
              whileHover={{ y: -6, rotate: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={spring}
              onClick={() => onChange(on ? null : a.id)}
              className={cn(
                "flex flex-col items-center gap-3 rounded-4xl p-5 text-center shadow-clay transition-shadow duration-300 sm:p-6",
                AGE_STYLE[a.id],
                on && "ring-[3px] ring-current ring-offset-2 ring-offset-cream",
              )}
            >
              <AgeArt age={a.id} />
              <span className="font-display text-lg font-medium leading-tight">{a.name}</span>
              <span className="-mt-2 text-sm font-semibold opacity-80">{a.band}</span>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Hand-picked, photogenic products for the home page, youngest first.
 * The full range lives in the Shop catalog; Home stays a short, curated showcase.
 */
export const SHOWCASE_IDS = ["p_002", "p_043", "p_056", "p_034", "p_050", "p_049", "p_053", "p_052"];
const SHOWCASE_SIZE = 8;

export function Showcase({ age }: { age: AgeGroupId | null }) {
  const { data, error, isLoading, reload } = useAsync(
    async (signal) => {
      if (!age) return productsApi.byIds(SHOWCASE_IDS, signal);
      // One band: our picks from that band first, then its best-loved products.
      const { items } = await productsApi.list({ ageGroupId: age, sort: "rating", pageSize: 60 }, signal);
      const picked = SHOWCASE_IDS.flatMap((id) => items.filter((p) => p.id === id));
      return [...picked, ...items.filter((p) => !SHOWCASE_IDS.includes(p.id))].slice(0, SHOWCASE_SIZE);
    },
    [age],
  );
  const items = useMemo(() => (data ? [...data].sort((a, b) => ageRank(a.ageGroupId) - ageRank(b.ageGroupId)) : undefined), [data]);
  const ref = useReveal<HTMLDivElement>([items]);
  const group = age ? ageGroup(age) : null;

  return (
    <section aria-live="polite" aria-labelledby="showcase-title">
      <SectionHeading
        eyebrow={group ? `Favourites for ${group.label}` : "Little ones first"}
        title={
          <span id="showcase-title" className="inline-flex items-center gap-3">
            {group ? `${group.name} favourites` : "Baby & toddler favourites"} <Sparkles className="size-7 text-butter-ink" aria-hidden />
          </span>
        }
        action={
          <Link to={shopWith({ age: age ?? undefined })} className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline" data-testid="showcase-see-all">
            {group ? `All ${group.name.toLowerCase()} products` : "Browse the full catalog"} <ArrowRight className="size-4" aria-hidden />
          </Link>
        }
      />
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : isLoading && !items ? (
        <div className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : items && items.length === 0 ? (
        <EmptyState icon={<Sparkles className="size-7" />} title="Nothing here yet" body="Try another age group." />
      ) : (
        <div ref={ref} className={cn("grid grid-cols-1 gap-4 transition-opacity min-[520px]:grid-cols-2 lg:grid-cols-4", isLoading && "opacity-60")} data-testid="home-showcase">
          {items?.map((p, i) => (
            <div key={p.id} data-reveal>
              <ProductCard product={p} priority={i < 4} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const CATEGORY_TILES: { id: CategoryId; title: string; tone: string; span: string }[] = [
  { id: "clothing", title: "Organic baby wear", tone: "bg-blush text-blush-ink", span: "md:col-span-2 md:row-span-2" },
  { id: "educational-toys", title: "Montessori & educational toys", tone: "bg-sky text-sky-ink", span: "md:col-span-2" },
  { id: "baby-care", title: "Baby care", tone: "bg-butter text-butter-ink", span: "" },
  { id: "feeding", title: "Feeding & care", tone: "bg-brand-mist text-brand-ink", span: "" },
  { id: "nursery", title: "Calm nursery & sleep", tone: "bg-sand text-sand-ink", span: "md:col-span-2" },
  { id: "travel", title: "Strollers & travel", tone: "bg-[#EDE6F6] text-[#5B3F86]", span: "md:col-span-2" },
];

export function CategoryBento({ products }: { products: Product[] | undefined }) {
  const ref = useReveal<HTMLDivElement>([products]);
  const imageFor = useMemo(() => {
    const map = new Map<CategoryId, string>();
    products?.forEach((p) => !map.has(p.categoryId) && map.set(p.categoryId, p.colors[0].images[0]));
    return map;
  }, [products]);

  return (
    <section>
      <SectionHeading eyebrow="Browse the nest" title="Explore categories" />
      <div ref={ref} className="grid auto-rows-[150px] grid-cols-2 gap-3 sm:gap-4 md:auto-rows-[170px] md:grid-cols-6">
        {CATEGORY_TILES.map((c, i) => (
          <Link
            key={c.id}
            to={shopWith({ category: c.id })}
            data-reveal
            className={cn(
              "group relative isolate flex overflow-hidden rounded-4xl p-5 shadow-clay transition-transform duration-300 ease-soft hover:-translate-y-1.5",
              c.tone,
              c.span,
              i === 0 && "col-span-2 row-span-2",
              i === CATEGORY_TILES.length - 1 && "col-span-2",
            )}
          >
            <ProductImage
              src={imageFor.get(c.id)}
              alt=""
              className="absolute -bottom-3 -right-3 -z-10 size-[58%] max-h-full rounded-3xl shadow-soft transition-transform duration-500 ease-soft group-hover:scale-105 md:size-[52%]"
            />
            <span className="mt-auto max-w-[70%] font-display text-lg font-medium leading-tight sm:max-w-[60%] sm:text-2xl">{c.title}</span>
            <ArrowRight className="absolute right-4 top-4 size-5 opacity-0 transition-opacity duration-300 group-hover:opacity-100" aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  );
}

export function TrustStats({ products }: { products: Product[] | undefined }) {
  const stats = useMemo(() => {
    if (!products?.length) return null;
    const sellers = new Set(products.map((p) => p.seller.id)).size;
    const reviews = products.reduce((s, p) => s + p.reviewCount, 0);
    const avg = products.reduce((s, p) => s + p.rating * p.reviewCount, 0) / reviews;
    return [
      { value: products.length, decimals: 0, suffix: "", label: "Curated products" },
      { value: sellers, decimals: 0, suffix: "", label: "Verified sellers" },
      { value: reviews, decimals: 0, suffix: "+", label: "Parent reviews" },
      { value: Math.round(avg * 10) / 10, decimals: 1, suffix: "★", label: "Average rating" },
    ];
  }, [products]);
  if (!stats) return null;
  return (
    <section className="overflow-hidden rounded-4xl bg-brand px-6 py-10 text-white shadow-lift sm:px-10" aria-label="LittleNest in numbers">
      <dl className="grid grid-cols-2 gap-8 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col-reverse">
            <dt className="mt-1 text-sm font-semibold text-white/85">{s.label}</dt>
            <dd className="font-display text-4xl sm:text-5xl">
              <CountUp to={s.value} decimals={s.decimals} duration={1.6} separator="," suffix={s.suffix} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
