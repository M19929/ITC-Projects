import { useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { BadgeCheck, ChevronRight, Droplets, Lightbulb, PackageCheck, Ruler, ShoppingCart, Star, Store, Zap } from "lucide-react";
import { paths, shopWith } from "@/app/paths";
import { ChildFit, ChildPicker } from "@/components/family/FamilyBits";
import { AiCheck } from "@/components/product/AiCheck";
import { ProductCard } from "@/components/product/ProductCard";
import { CompareButton, WishlistButton } from "@/components/product/ShortlistButtons";
import { ProductGallery } from "@/components/product/ProductGallery";
import { AgeBadge, Price, ProductHighlights, SafetyNote, SmallPartsBadge, variantName } from "@/components/product/ProductMeta";
import { ColorSwatches, QuantityStepper, SizePicker } from "@/components/product/Variants";
import AnimatedContent from "@/components/reactbits/AnimatedContent";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { Badge, Card, ErrorState, Rating, Skeleton } from "@/components/ui/Primitives";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useUI } from "@/context/UIContext";
import { categoryName } from "@/data/taxonomy";
import { useProduct, useProducts, useReviews } from "@/hooks/useCatalog";
import { FEATURES, errorMessage, reviewsApi } from "@/services/api";
import type { Product, Review } from "@/types";
import { cn } from "@/utils/cn";
import { formatDate, slugify } from "@/utils/format";

function Breadcrumbs({ product }: { product: Product }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1 text-sm text-ink-soft">
      <Link to={paths.home} className="hover:text-brand">
        Home
      </Link>
      <ChevronRight className="size-4" aria-hidden />
      <Link to={shopWith({ category: product.categoryId })} className="hover:text-brand">
        {categoryName(product.categoryId)}
      </Link>
      <ChevronRight className="size-4" aria-hidden />
      <span className="truncate text-ink" aria-current="page">
        {product.name}
      </span>
    </nav>
  );
}

function PurchasePanel({ product }: { product: Product }) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { add } = useCart();
  const { notify, openCart } = useUI();
  const colorId = useMemo(() => {
    const slug = params.get("color");
    return product.colors.find((c) => slugify(c.name) === slug)?.id ?? product.colors[0].id;
  }, [params, product]);
  const color = product.colors.find((c) => c.id === colorId)!;
  const [size, setSize] = useState("");
  const [qty, setQty] = useState(1);
  const [sizeError, setSizeError] = useState(false);

  const setColor = (id: string) => {
    const c = product.colors.find((x) => x.id === id)!;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("color", slugify(c.name));
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
    setQty(1);
  };

  const commit = () => {
    if (product.sizes.length && !size) {
      setSizeError(true);
      return false;
    }
    add(product, color.id, size, qty);
    return true;
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <Card className="p-3 sm:p-4">
        <ProductGallery name={product.name} color={color} showColor={product.colors.length > 1} overlay={<><AgeBadge product={product} size="md" /><SmallPartsBadge product={product} /></>} />
        <ProductHighlights product={product} className="mt-3" />
      </Card>

      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={shopWith({ q: product.seller.name })} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
            <Store className="size-4" aria-hidden />
            {product.seller.name}
          </Link>
          {product.seller.verified && (
            <Badge tone="brand" icon={<BadgeCheck className="size-3.5" aria-hidden />}>
              Verified seller
            </Badge>
          )}
          {product.isNew && <Badge tone="butter">New</Badge>}
        </div>
        <h1 className="text-4xl leading-[1.08] sm:text-5xl" data-testid="product-title">
          {product.name}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <a href="#reviews" className="hover:underline">
            <Rating value={product.rating} count={product.reviewCount} size="md" />
          </a>
          <span className="text-ink-soft">·</span>
          <span className="text-sm text-ink-soft">{categoryName(product.categoryId)}</span>
        </div>
        <Price product={product} className="text-2xl" />
        <p className="text-ink-soft">{product.shortDescription}</p>

        <ColorSwatches colors={product.colors} value={color.id} onChange={setColor} size="lg" showLabel name={product.name} />
        <SizePicker
          sizes={product.sizes}
          value={size}
          onChange={(s) => {
            setSize(s);
            setSizeError(false);
          }}
          name={product.name}
        />
        {sizeError && (
          <p role="alert" className="-mt-3 text-sm font-semibold text-danger">
            Please choose a size first.
          </p>
        )}

        <p className={cn("text-sm font-semibold", color.stock <= 6 ? "text-danger" : "text-brand")} data-testid="stock">
          {color.stock === 0 ? "Sold out in this color" : color.stock <= 6 ? product.colors.length > 1 ? `Only ${color.stock} left in ${color.name}` : `Only ${color.stock} left` : product.colors.length > 1 ? `In stock · ${color.stock} available in ${color.name}` : `In stock · ${color.stock} available`}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <QuantityStepper value={qty} onChange={setQty} max={Math.min(20, color.stock)} label={product.name} />
          <Button
            size="lg"
            className="flex-1"
            disabled={color.stock === 0}
            icon={<ShoppingCart className="size-5" />}
            onClick={() => {
              if (!commit()) return;
              notify(`${variantName(product, color.name)} added to cart`);
              openCart();
            }}
            data-testid="add-to-cart"
          >
            Add to cart
          </Button>
          <Button
            size="lg"
            variant="secondary"
            disabled={color.stock === 0}
            icon={<Zap className="size-5" />}
            onClick={() => commit() && navigate(paths.checkout)}
          >
            Buy now
          </Button>
        </div>

        <div className="flex flex-wrap gap-3">
          <WishlistButton product={product} variant="inline" />
          <CompareButton product={product} variant="inline" />
        </div>

        <SafetyNote product={product} />
        <div className="flex flex-col gap-2 rounded-3xl border border-line p-3" aria-label="Age fit for your child">
          <ChildPicker className="self-start" />
          <ChildFit product={product} />
        </div>
        <AiCheck product={product} />
        <p className="text-xs text-ink-soft">SKU {color.sku}</p>
      </div>
    </div>
  );
}

function MaterialBars({ product }: { product: Product }) {
  const palette = ["bg-brand", "bg-coral", "bg-sky-ink", "bg-butter-ink"];
  return (
    <div className="flex flex-col gap-4">
      {product.materials.map((m, i) => (
        <div key={m.name}>
          <div className="mb-1.5 flex justify-between text-sm">
            <span>{m.name}</span>
            <b className="tabular-nums">{m.percent}%</b>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-cream">
            <motion.div
              className={cn("h-full rounded-full", palette[i % palette.length])}
              initial={{ width: 0 }}
              whileInView={{ width: `${m.percent}%` }}
              viewport={{ once: true }}
              transition={{ duration: 0.9, delay: i * 0.12, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function InfoSections({ product }: { product: Product }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <AnimatedContent distance={40} duration={0.7}>
        <Card className="h-full">
          <h2 className="mb-3 text-2xl">About this product</h2>
          <p className="leading-relaxed text-ink-soft">{product.description}</p>
          <dl className="mt-5 divide-y divide-line rounded-3xl border border-line">
            {product.specs.map((s) => (
              <div key={s.label} className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] gap-3 px-4 py-3 text-sm">
                <dt className="font-semibold text-ink">{s.label}</dt>
                <dd className="text-ink-soft">{s.value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </AnimatedContent>
      <AnimatedContent distance={40} duration={0.7} delay={0.08}>
        <Card className="h-full">
          <h2 className="mb-4 flex items-center gap-2 text-2xl">
            <Ruler className="size-5 text-brand" aria-hidden /> Materials
          </h2>
          <MaterialBars product={product} />
          {product.certifications.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {product.certifications.map((c) => (
                <Badge key={c} tone="neutral" icon={<PackageCheck className="size-3.5 text-brand" aria-hidden />}>
                  {c}
                </Badge>
              ))}
            </div>
          )}
        </Card>
      </AnimatedContent>
      <AnimatedContent distance={40} duration={0.7}>
        <Card className="h-full">
          <h2 className="mb-4 flex items-center gap-2 text-2xl">
            <Droplets className="size-5 text-brand" aria-hidden /> Care guide
          </h2>
          <ul className="flex flex-col gap-2.5 text-sm text-ink-soft">
            {product.care.map((c) => (
              <li key={c} className="flex gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                {c}
              </li>
            ))}
          </ul>
        </Card>
      </AnimatedContent>
      <AnimatedContent distance={40} duration={0.7} delay={0.08}>
        <Card className="h-full">
          <h2 className="mb-4 flex items-center gap-2 text-2xl">
            <Lightbulb className="size-5 text-brand" aria-hidden /> How to use
          </h2>
          <ul className="flex flex-col gap-2.5 text-sm text-ink-soft">
            {product.usage.map((u) => (
              <li key={u} className="flex gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-coral" aria-hidden />
                {u}
              </li>
            ))}
          </ul>
        </Card>
      </AnimatedContent>
    </div>
  );
}

function ReviewForm(props: { product: Product; onCreated: (r: Review) => void }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  // The real API only accepts reviews from signed-in parents.
  if (!user && !FEATURES.guestReviews)
    return (
      <div className="flex flex-col items-start gap-3 rounded-3xl bg-cream p-5" data-testid="review-sign-in">
        <p className="font-display text-xl">Write a review</p>
        <p className="text-sm text-ink-soft">Sign in to share how it worked for your little one.</p>
        <ButtonLink to={`${paths.account}?next=${encodeURIComponent(pathname)}`} variant="secondary">
          Sign in to review
        </ButtonLink>
      </div>
    );
  return <ReviewFormInner {...props} />;
}

function ReviewFormInner({ product, onCreated }: { product: Product; onCreated: (r: Review) => void }) {
  const { user } = useAuth();
  const { notify } = useUI();
  const [rating, setRating] = useState(5);
  const [hover, setHover] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [childAge, setChildAge] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (body.trim().length < 10) return setError("Please write at least 10 characters.");
    setBusy(true);
    setError(null);
    try {
      const r = await reviewsApi.create(product.id, { rating, title, body, childAge }, user);
      onCreated(r);
      setTitle("");
      setBody("");
      setChildAge("");
      setRating(5);
      notify("Thanks! Your review is posted.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-3xl bg-cream p-5" noValidate>
      <p className="font-display text-xl">Write a review</p>
      <div className="flex gap-1" role="radiogroup" aria-label="Your rating" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onMouseEnter={() => setHover(n)}
            onClick={() => setRating(n)}
            className="rounded-md p-0.5 transition-transform hover:scale-110"
          >
            <Star className="size-7 text-butter-ink" fill={n <= (hover || rating) ? "#FDE68A" : "none"} aria-hidden />
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" className="ln-input" aria-label="Review title" maxLength={80} />
        <input value={childAge} onChange={(e) => setChildAge(e.target.value)} placeholder="Child's age" className="ln-input" aria-label="Child's age (optional)" maxLength={20} />
      </div>
      <textarea
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
          setError(null);
        }}
        rows={4}
        placeholder="How did it work for your little one?"
        aria-label="Your review"
        aria-invalid={Boolean(error)}
        className="w-full rounded-3xl border border-line bg-paper p-4 text-sm outline-none focus:border-brand"
        maxLength={1000}
      />
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <Button type="submit" loading={busy} className="self-start" disabled={!body.trim()}>
        Post review
      </Button>
    </form>
  );
}

function ReviewsSection({ product }: { product: Product }) {
  const { data, error, isLoading, reload, setData } = useReviews(product.id);
  // reviewCount is the server aggregate; add reviews posted during this session on top of it.
  const postedHere = data?.filter((r) => r.postedNow).length ?? 0;
  const total = product.reviewCount + postedHere;
  return (
    <Card id="reviews" className="scroll-mt-28">
      <div className="grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div>
          <h2 className="text-3xl">Reviews</h2>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-5xl">{product.rating.toFixed(1)}</span>
            <span className="text-ink-soft">/ 5 · {total} reviews</span>
          </div>
          <div className="mt-4 flex flex-col gap-1.5">
            {(["5", "4", "3", "2", "1"] as const).map((k) => {
              const pct = product.reviewCount ? Math.round((product.ratingBreakdown[k] / product.reviewCount) * 100) : 0;
              return (
                <div key={k} className="flex items-center gap-2 text-xs">
                  <span className="w-6 font-semibold">{k}★</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-cream">
                    <motion.div className="h-full rounded-full bg-butter" initial={{ width: 0 }} whileInView={{ width: `${pct}%` }} viewport={{ once: true }} transition={{ duration: 0.8 }} />
                  </div>
                  <span className="w-9 text-right tabular-nums text-ink-soft">{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : isLoading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-line" data-testid="review-list">
              {data?.map((r) => (
                <motion.li key={r.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="py-4 first:pt-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-sm">{r.author}</b>
                    {r.verifiedPurchase && <Badge tone="brand">Verified buyer</Badge>}
                    {r.childAge && <Badge tone="blush">Child {r.childAge}</Badge>}
                    <Rating value={r.rating} />
                    <span className="ml-auto text-xs text-ink-soft">{formatDate(r.createdAt)}</span>
                  </div>
                  <p className="mt-2 font-semibold">{r.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-soft">{r.body}</p>
                </motion.li>
              ))}
            </ul>
          )}
          <ReviewForm product={product} onCreated={(r) => setData((prev) => [{ ...r, postedNow: true }, ...(prev ?? [])])} />
        </div>
      </div>
    </Card>
  );
}

function Related({ product }: { product: Product }) {
  const { data } = useProducts({ categoryId: product.categoryId, pageSize: 5, sort: "rating" });
  const items = data?.items.filter((p) => p.id !== product.id).slice(0, 4) ?? [];
  if (!items.length) return null;
  return (
    <section>
      <h2 className="mb-5 text-3xl">You may also like</h2>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}

export default function ProductDetailsPage() {
  const { slug } = useParams();
  const { data: product, error, isLoading, reload } = useProduct(slug);

  if (error)
    return (
      <div className="ln-container py-16">
        <ErrorState message={error} onRetry={reload} />
        <div className="mt-6 text-center">
          <Link to={paths.shop} className="font-semibold text-brand hover:underline">
            Back to the shop
          </Link>
        </div>
      </div>
    );

  if (isLoading || !product)
    return (
      <div className="ln-container grid gap-8 py-10 lg:grid-cols-2">
        <Skeleton className="aspect-square" />
        <div className="flex flex-col gap-4 pt-6">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="mt-6 h-12 w-64" />
          <Skeleton className="h-14 w-full" />
        </div>
      </div>
    );

  return (
    <div className="ln-container flex flex-col gap-10 py-8 sm:py-10" key={product.id}>
      <div>
        <Breadcrumbs product={product} />
        <PurchasePanel product={product} />
      </div>
      <ErrorBoundary name="Product details" resetKeys={[product.id]}>
        <InfoSections product={product} />
      </ErrorBoundary>
      <ErrorBoundary name="Reviews" resetKeys={[product.id]}>
        <ReviewsSection product={product} />
      </ErrorBoundary>
      <ErrorBoundary name="Related products" fallback="silent" resetKeys={[product.id]}>
        <Related product={product} />
      </ErrorBoundary>
    </div>
  );
}
