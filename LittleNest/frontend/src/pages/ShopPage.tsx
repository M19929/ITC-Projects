import { useMemo, useState, type ReactNode } from "react";
import { LayoutGroup } from "motion/react";
import { useSearchParams } from "react-router-dom";
import { RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { Drawer } from "@/components/overlay/Overlay";
import { ProductCard, ProductCardSkeleton } from "@/components/product/ProductCard";
import { Button } from "@/components/ui/Button";
import { Card, EmptyState, ErrorState, Pill } from "@/components/ui/Primitives";
import { AGE_GROUPS, CATEGORIES, ageGroup, categoryName } from "@/data/taxonomy";
import { useProducts } from "@/hooks/useCatalog";
import { useDebounce } from "@/hooks/useDebounce";
import { useReveal } from "@/hooks/useReveal";
import type { AgeGroupId, CategoryId, Gender, ProductQuery, ProductSort } from "@/types";
import { cn } from "@/utils/cn";
import { money } from "@/utils/format";

const MAX_PRICE = 2000;
const SORTS: { id: ProductSort; label: string }[] = [
  { id: "featured", label: "Featured" },
  { id: "newest", label: "Newest" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
  { id: "rating", label: "Top rated" },
];

/** Filters live in the URL so results are shareable and the back button works. */
function useShopFilters() {
  const [params, setParams] = useSearchParams();
  const filters = {
    q: params.get("q") ?? "",
    category: (params.get("category") as CategoryId | null) ?? ("all" as const),
    age: (params.get("age") as AgeGroupId | null) ?? ("all" as const),
    gender: (params.get("gender") as Gender | null) ?? ("all" as const),
    max: Number(params.get("max")) || MAX_PRICE,
    noSmallParts: params.get("noSmallParts") === "true",
    sort: (params.get("sort") as ProductSort | null) ?? "featured",
  };
  // Functional update: rapid successive clicks never overwrite each other with stale params.
  const update = (patch: Partial<Record<keyof typeof filters, string | number | boolean>>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(patch).forEach(([k, v]) => {
          const isDefault = v === "all" || v === "" || v === false || (k === "max" && Number(v) >= MAX_PRICE) || (k === "sort" && v === "featured");
          if (isDefault) next.delete(k);
          else next.set(k, String(v));
        });
        return next;
      },
      { replace: true },
    );
  const reset = () => setParams(new URLSearchParams(), { replace: true });
  return { filters, update, reset };
}

type Filters = ReturnType<typeof useShopFilters>;

function FilterPanel({ filters, update, reset, scope }: Filters & { scope: string }) {
  const slide = scope !== "filters-mobile";
  const [price, setPrice] = useState(filters.max);
  const group = (title: string, children: ReactNode) => (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-2.5 text-sm font-bold text-ink">{title}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
  return (
    <LayoutGroup id={scope}>
    <div className="flex flex-col gap-6">
      {group(
        "Category",
        [{ id: "all", name: "All" }, ...CATEGORIES].map((c) => (
          <Pill key={c.id} slide={slide} group="cat" active={filters.category === c.id} onClick={() => update({ category: c.id })}>
            {c.name}
          </Pill>
        )),
      )}
      {group(
        "Age group",
        [{ id: "all", label: "All ages" }, ...AGE_GROUPS].map((a) => (
          <Pill key={a.id} slide={slide} group="age" active={filters.age === a.id} onClick={() => update({ age: a.id })}>
            {a.label}
          </Pill>
        )),
      )}
      {group(
        "Style",
        (["all", "Unisex", "Girls", "Boys"] as const).map((g) => (
          <Pill key={g} slide={slide} group="gender" active={filters.gender === g} onClick={() => update({ gender: g })}>
            {g === "all" ? "All" : g}
          </Pill>
        )),
      )}
      <div>
        <label htmlFor="max-price" className="mb-2 flex justify-between text-sm font-bold">
          Max price <span className="tabular-nums text-brand">{price >= MAX_PRICE ? "Any" : money(price)}</span>
        </label>
        <input
          id="max-price"
          type="range"
          min={10}
          max={MAX_PRICE}
          step={50}
          value={price}
          onChange={(e) => setPrice(Number(e.target.value))}
          onPointerUp={() => update({ max: price })}
          onKeyUp={() => update({ max: price })}
          onBlur={() => update({ max: price })}
          className="w-full accent-brand"
        />
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-bold">
        <span>
          No small parts
          <span className="block text-xs font-normal text-ink-soft">Safe for under-3s</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={filters.noSmallParts}
          aria-label="Only show products without small parts"
          onClick={() => update({ noSmallParts: !filters.noSmallParts })}
          className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200", filters.noSmallParts ? "bg-brand" : "bg-line")}
        >
          <span className={cn("absolute top-1 size-5 rounded-full bg-white shadow transition-[left] duration-200 ease-soft", filters.noSmallParts ? "left-6" : "left-1")} />
        </button>
      </label>
      <Button
        variant="secondary"
        icon={<RotateCcw className="size-4" />}
        onClick={() => {
          setPrice(MAX_PRICE);
          reset();
        }}
      >
        Reset filters
      </Button>
    </div>
    </LayoutGroup>
  );
}

export default function ShopPage() {
  const shop = useShopFilters();
  const { filters, update, reset } = shop;
  const [drawer, setDrawer] = useState(false);
  const q = useDebounce(filters.q, 150);

  const query: ProductQuery = useMemo(
    () => ({
      q,
      categoryId: filters.category,
      ageGroupId: filters.age,
      gender: filters.gender,
      maxPrice: filters.max >= MAX_PRICE ? undefined : filters.max,
      noSmallParts: filters.noSmallParts || undefined,
      sort: filters.sort,
    }),
    [q, filters.category, filters.age, filters.gender, filters.max, filters.noSmallParts, filters.sort],
  );
  const { data, error, isLoading, reload } = useProducts(query);
  const gridRef = useReveal<HTMLDivElement>([data]);

  const chips = [
    filters.q && { key: "q", label: `“${filters.q}”` },
    filters.category !== "all" && { key: "category", label: categoryName(filters.category) },
    filters.age !== "all" && { key: "age", label: ageGroup(filters.age).label },
    filters.gender !== "all" && { key: "gender", label: filters.gender },
    filters.max < MAX_PRICE && { key: "max", label: `≤ ${money(filters.max)}` },
    filters.noSmallParts && { key: "noSmallParts", label: "No small parts" },
  ].filter(Boolean) as { key: keyof typeof filters; label: string }[];

  const title = filters.category !== "all" ? categoryName(filters.category) : "Shop catalog";

  return (
    <div className="ln-container py-8 sm:py-10">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-brand">LittleNest marketplace</p>
          <h1 className="text-4xl sm:text-5xl">{title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" className="lg:hidden" icon={<SlidersHorizontal className="size-4" />} onClick={() => setDrawer(true)}>
            Filters{chips.length ? ` (${chips.length})` : ""}
          </Button>
          <label htmlFor="sort" className="sr-only">
            Sort products
          </label>
          <select
            id="sort"
            value={filters.sort}
            onChange={(e) => update({ sort: e.target.value })}
            className="h-11 rounded-full border border-line bg-paper px-4 text-sm font-semibold text-ink outline-none focus:border-brand"
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="hidden lg:block" aria-label="Filters">
          <Card className="sticky top-[calc(var(--ln-header-h)+1.5rem)]">
            <h2 className="mb-5 text-2xl">Filters</h2>
            <FilterPanel key={filters.max} scope="filters-desktop" {...shop} />
          </Card>
        </aside>

        <div className="min-w-0">
          <div className="mb-5 flex min-h-9 flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-semibold text-ink-soft" data-testid="result-count" aria-live="polite">
              {data ? `${data.total} ${data.total === 1 ? "product" : "products"}` : "Loading…"}
            </span>
            {chips.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => update({ [c.key]: c.key === "max" ? MAX_PRICE : c.key === "noSmallParts" ? false : c.key === "q" ? "" : "all" })}
                className="inline-flex items-center gap-1 rounded-full bg-butter px-3 py-1.5 text-xs font-bold text-butter-ink"
                aria-label={`Remove filter ${c.label}`}
              >
                {c.label} <X className="size-3.5" aria-hidden />
              </button>
            ))}
          </div>

          {error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : !data ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <EmptyState
              icon={<Search className="size-7" />}
              title="No products match"
              body="Try removing a filter or searching for something else."
              action={<Button onClick={reset}>Clear all filters</Button>}
            />
          ) : (
            <div ref={gridRef} className={cn("grid grid-cols-1 gap-5 transition-opacity sm:grid-cols-2 xl:grid-cols-3", isLoading && "opacity-60")} data-testid="product-grid">
              {data.items.map((p, i) => (
                <div key={p.id} data-reveal>
                  <ProductCard product={p} priority={i < 3} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Drawer
        open={drawer}
        onClose={() => setDrawer(false)}
        side="left"
        label="Filters"
        title="Filters"
        footer={
          <Button block onClick={() => setDrawer(false)}>
            Show {data?.total ?? ""} results
          </Button>
        }
      >
        <FilterPanel key={filters.max} scope="filters-mobile" {...shop} />
      </Drawer>
    </div>
  );
}
