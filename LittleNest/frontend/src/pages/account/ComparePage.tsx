import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { Baby, Banknote, Bot, GitCompareArrows, Layers, Plus, ShieldAlert, Sparkles, Star, X } from "lucide-react";
import { paths } from "@/app/paths";
import { ChildPicker, FitList } from "@/components/family/FamilyBits";
import { useQuickAdd } from "@/components/product/ProductCard";
import { Price } from "@/components/product/ProductMeta";
import { WishlistButton } from "@/components/product/ShortlistButtons";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Badge, Card, EmptyState, Rating, SectionHeading, Skeleton } from "@/components/ui/Primitives";
import { ProductImage } from "@/components/ui/ProductImage";
import { useFamily } from "@/context/FamilyContext";
import { MAX_COMPARE, useShortlist } from "@/context/ShortlistContext";
import { useAsync } from "@/hooks/useAsync";
import { useProducts } from "@/hooks/useCatalog";
import { assistantApi, productsApi } from "@/services/api";
import { CATEGORIES, categoryName } from "@/data/taxonomy";
import type { CompareInsight, Product } from "@/types";
import { fitWarnings } from "@/utils/ai";
import { cn } from "@/utils/cn";
import { ageRangeLabel } from "@/utils/format";

gsap.registerPlugin(useGSAP);

const MAT_COLORS = ["bg-brand", "bg-coral", "bg-sky-ink", "bg-butter-ink", "bg-blush-ink"];

function FabricBar({ product }: { product: Product }) {
  if (!product.materials.length) return <span className="text-ink-soft">No material data</span>;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex h-3 overflow-hidden rounded-full bg-cream" role="img" aria-label={product.materials.map((m) => `${m.percent}% ${m.name}`).join(", ")}>
        {product.materials.map((m, i) => (
          <motion.span
            key={m.name}
            className={cn("h-full first:rounded-l-full last:rounded-r-full", MAT_COLORS[i % MAT_COLORS.length])}
            initial={{ width: 0 }}
            animate={{ width: `${m.percent}%` }}
            transition={{ duration: 0.8, delay: 0.1 * i, ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-soft">
        {product.materials.map((m, i) => (
          <li key={m.name} className="inline-flex items-center gap-1">
            <span className={cn("size-2 rounded-full", MAT_COLORS[i % MAT_COLORS.length])} aria-hidden />
            {m.percent}% {m.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AddToCartCell({ product }: { product: Product }) {
  const quick = useQuickAdd(product, product.colors[0].id);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" onClick={quick.run}>
        {quick.added ? "Added" : quick.needsSize ? "Choose size" : "Add to cart"}
      </Button>
      <WishlistButton product={product} variant="mini" />
    </div>
  );
}

function Slot({ product, onRemove, options, onPick }: { product?: Product; onRemove: () => void; options: Product[]; onPick: (id: string) => void }) {
  if (product)
    return (
      <div className="relative flex flex-col gap-2">
        <button type="button" onClick={onRemove} aria-label={`Remove ${product.name} from compare`} className="absolute right-1.5 top-1.5 z-10 inline-flex size-8 items-center justify-center rounded-full bg-paper/95 text-ink shadow-soft hover:bg-brand-mist">
          <X className="size-4" aria-hidden />
        </button>
        <Link to={paths.product(product.slug)} className="block overflow-hidden rounded-3xl bg-cream">
          <ProductImage src={product.colors[0].images[0]} alt={product.name} className="aspect-square w-full" />
        </Link>
        <Link to={paths.product(product.slug)} className="font-display text-lg leading-snug hover:text-brand hover:underline">
          {product.name}
        </Link>
      </div>
    );
  return (
    <label className="flex aspect-square flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-line bg-cream/60 p-4 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-paper text-brand shadow-soft">
        <Plus className="size-5" aria-hidden />
      </span>
      <span className="text-sm font-semibold text-ink-soft">Add a product</span>
      <select className="ln-select max-w-full" value="" onChange={(e) => e.target.value && onPick(e.target.value)} aria-label="Add a product to compare" data-testid="compare-picker">
        <option value="">Choose…</option>
        {CATEGORIES.map((c) => {
          const group = options.filter((p) => p.categoryId === c.id);
          return group.length ? (
            <optgroup key={c.id} label={c.name}>
              {group.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          ) : null;
        })}
      </select>
    </label>
  );
}

const INSIGHT_ICON: Record<CompareInsight["icon"], typeof Star> = { price: Banknote, rating: Star, fabric: Layers, safety: ShieldAlert, child: Baby, age: Baby };

function AiSummary({ ids }: { ids: string[] }) {
  const { selectedChild } = useFamily();
  const ref = useRef<HTMLDivElement>(null);
  const { data, isLoading, error } = useAsync(() => assistantApi.compare(ids, selectedChild), [ids.join(","), selectedChild?.id]);

  useGSAP(
    () => {
      const rows = ref.current?.querySelectorAll("[data-insight]");
      if (!data || !rows?.length) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(rows, { x: -14, opacity: 0, duration: 0.45, ease: "power2.out", stagger: 0.08, clearProps: "transform,opacity" });
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: [data] },
  );

  return (
    <Card className="bg-gradient-to-br from-paper to-brand-mist/50" data-testid="compare-summary">
      <h2 className="mb-1 flex items-center gap-2 text-2xl">
        <span className="flex size-9 items-center justify-center rounded-full bg-butter text-butter-ink">
          <Bot className="size-5" aria-hidden />
        </span>
        AI summary
        <Badge tone="brand">AI</Badge>
      </h2>
      <p className="mb-4 text-sm text-ink-soft">Based on seller and manufacturer data on LittleNest.</p>
      <div ref={ref}>
        {error ? (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        ) : isLoading || !data ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {data.map((ins) => {
              const Icon = INSIGHT_ICON[ins.icon];
              return (
                <li key={ins.text} data-insight className="flex items-start gap-3 rounded-2xl bg-paper px-4 py-3 text-sm leading-relaxed shadow-soft">
                  <Icon className="mt-0.5 size-[18px] shrink-0 text-brand" aria-hidden />
                  <span>{ins.text}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}

export default function ComparePage() {
  const { compare, setCompare, toggleCompare } = useShortlist();
  const { selectedChild } = useFamily();
  const [params, setParams] = useSearchParams();
  const { data: all } = useProducts({ pageSize: 500, sort: "featured" });
  const { data: picked } = useAsync((signal) => productsApi.byIds(compare, signal), [compare.join(",")]);
  const products = compare.map((id) => picked?.find((p) => p.id === id)).filter((p): p is Product => Boolean(p));

  // Shareable URLs: /compare?ids=p_001,p_002 restores the selection.
  const fromUrl = useRef(params.get("ids"));
  useEffect(() => {
    if (fromUrl.current) setCompare(fromUrl.current.split(",").filter(Boolean));
    fromUrl.current = null;
  }, [setCompare]);
  useEffect(() => {
    const ids = compare.join(",");
    if ((params.get("ids") ?? "") !== ids) setParams(ids ? { ids } : {}, { replace: true, preventScrollReset: true });
  }, [compare]); // eslint-disable-line react-hooks/exhaustive-deps

  const options = useMemo(() => (all?.items ?? []).filter((p) => !compare.includes(p.id)), [all, compare]);
  const minPrice = Math.min(...products.map((p) => p.price));
  const maxRating = Math.max(...products.map((p) => p.rating));
  const ready = products.length >= 2 && products.length === compare.length;

  const rows: [string, (p: Product) => ReactNode][] = [
    ["Price", (p) => (
      <span className="inline-flex flex-wrap items-center gap-2">
        <Price product={p} />
        {products.length > 1 && p.price === minPrice && <Badge tone="brand">Best value</Badge>}
      </span>
    )],
    ["Rating", (p) => (
      <span className="inline-flex flex-wrap items-center gap-2">
        <Rating value={p.rating} count={p.reviewCount} />
        {products.length > 1 && p.rating === maxRating && <Badge tone="butter">Top rated</Badge>}
      </span>
    )],
    ["Age range", (p) => `${ageRangeLabel(p.minAgeMonths, p.maxAgeMonths)}`],
    ["Fabric & materials", (p) => <FabricBar product={p} />],
    ["Small parts", (p) => (p.hasSmallParts ? <Badge tone="danger">Choking hazard under 3</Badge> : <Badge tone="brand">None</Badge>)],
    ["Key benefits", (p) => (
      <ul className="flex flex-col gap-1">
        {[...p.specs.slice(0, 2).map((x) => `${x.label}: ${x.value}`), ...p.usage.slice(0, 1)].map((t) => (
          <li key={t} className="text-ink-soft">
            {t}
          </li>
        ))}
      </ul>
    )],
    ["Certifications", (p) => (p.certifications.length ? p.certifications.join(" · ") : <span className="text-ink-soft">—</span>)],
    ["Category", (p) => categoryName(p.categoryId)],
    ["Seller", (p) => p.seller.name],
    [selectedChild ? `Fit for ${selectedChild.name}` : "Fit for your child", (p) => {
      if (!selectedChild) return <span className="text-ink-soft">Select a child above</span>;
      const w = fitWarnings(p, selectedChild);
      return w.length ? <FitList warnings={w} /> : <Badge tone="brand">Good fit</Badge>;
    }],
    ["", (p) => <AddToCartCell product={p} />],
  ];

  return (
    <div className="ln-container py-8 sm:py-12">
      <SectionHeading
        level={1}
        eyebrow="Side by side"
        title={
          <span className="inline-flex items-center gap-3">
            Compare products <GitCompareArrows className="size-7 text-brand" aria-hidden />
          </span>
        }
        action={<ChildPicker />}
      />

      <Card className="mb-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {Array.from({ length: MAX_COMPARE }, (_, i) => (
            <div key={compare[i] ?? `empty-${i}`} className={cn(i === 2 && "col-span-2 sm:col-span-1")}>
              <Slot product={products[i]} onRemove={() => compare[i] && toggleCompare(compare[i])} options={options} onPick={(id) => setCompare([...compare, id])} />
            </div>
          ))}
        </div>
      </Card>

      <AnimatePresence mode="wait">
        {compare.length < 2 ? (
          <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <EmptyState
              icon={<Sparkles className="size-7" />}
              title="Pick at least two products"
              body="Use “Compare” on any product, or choose above. You'll see price, materials, safety and age fit side by side, with an AI summary."
              action={<ButtonLink to={paths.shop}>Browse the shop</ButtonLink>}
            />
          </motion.div>
        ) : !ready ? (
          <Skeleton key="loading" className="h-96" />
        ) : (
          <motion.div key="table" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-6">
            <AiSummary ids={compare} />
            <div className="overflow-hidden rounded-4xl border border-line bg-paper shadow-soft">
              <div className="ln-scroll relative overflow-x-auto" data-lenis-prevent>
                <table className="w-full min-w-[640px] border-collapse text-sm" data-testid="compare-table">
                  <caption className="sr-only">Product comparison</caption>
                  <thead>
                    <tr className="border-b border-line bg-cream/60">
                      <th scope="col" className="sticky left-0 z-10 w-40 bg-cream px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-ink-soft">
                        Product
                      </th>
                      {products.map((p) => (
                        <th key={p.id} scope="col" className="min-w-[200px] px-4 py-3 text-left font-display text-base font-medium">
                          {p.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(([label, cell]) => (
                      <tr key={label || "actions"} className="border-b border-line last:border-0">
                        <th scope="row" className="sticky left-0 z-10 bg-paper px-4 py-3.5 text-left align-top text-xs font-bold uppercase tracking-[0.12em] text-ink-soft">
                          {label || <span className="sr-only">Actions</span>}
                        </th>
                        {products.map((p) => (
                          <td key={p.id} className="px-4 py-3.5 align-top">
                            {cell(p)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
