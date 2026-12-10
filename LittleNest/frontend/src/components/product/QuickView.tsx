import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, ShoppingCart, Store } from "lucide-react";
import { paths } from "@/app/paths";
import { useCart } from "@/context/CartContext";
import { useUI } from "@/context/UIContext";
import { useProduct } from "@/hooks/useCatalog";
import type { Product } from "@/types";
import { Modal } from "../overlay/Overlay";
import { Button } from "../ui/Button";
import { ErrorState, Rating, Skeleton } from "../ui/Primitives";
import { ProductGallery } from "./ProductGallery";
import { ChildFit } from "../family/FamilyBits";
import { AgeBadge, Price, ProductHighlights, SafetyNote, SmallPartsBadge } from "./ProductMeta";
import { ColorSwatches, QuantityStepper, SizePicker } from "./Variants";

function QuickViewBody({ product }: { product: Product }) {
  const { add } = useCart();
  const { notify, closeQuickView } = useUI();
  const [colorId, setColorId] = useState(product.colors[0].id);
  const [size, setSize] = useState("");
  const [qty, setQty] = useState(1);
  const [done, setDone] = useState(false);
  const [sizeError, setSizeError] = useState(false);
  const color = product.colors.find((c) => c.id === colorId) ?? product.colors[0];

  const submit = () => {
    if (product.sizes.length && !size) return setSizeError(true);
    add(product, color.id, size, qty);
    notify(`${product.name} added to cart`);
    setDone(true);
    window.setTimeout(closeQuickView, 650);
  };

  return (
    <div className="grid gap-6 p-5 sm:grid-cols-2 sm:p-7">
      <div>
        <ProductGallery name={product.name} color={color} compact showColor={product.colors.length > 1} overlay={<><AgeBadge product={product} size="md" /><SmallPartsBadge product={product} /></>} />
        <ProductHighlights product={product} className="mt-3 sm:grid-cols-1" />
      </div>
      <div className="flex min-w-0 flex-col gap-4 pt-1 sm:pt-6">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand">
          <Store className="size-3.5" aria-hidden />
          {product.seller.name}
        </span>
        <h2 className="pr-10 text-2xl sm:text-3xl">{product.name}</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Rating value={product.rating} count={product.reviewCount} />
          <Price product={product} className="text-lg" />
        </div>
        <p className="text-sm text-ink-soft">{product.shortDescription}</p>
        <ColorSwatches colors={product.colors} value={color.id} onChange={setColorId} showLabel name={product.name} />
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
          <p role="alert" className="-mt-2 text-sm font-semibold text-danger">
            Please choose a size.
          </p>
        )}
        <SafetyNote product={product} />
        <ChildFit product={product} />
        <div className="flex flex-wrap items-center gap-3">
          <QuantityStepper value={qty} onChange={setQty} max={Math.min(20, color.stock)} label={product.name} />
          <Button className="flex-1" onClick={submit} disabled={done || color.stock === 0} icon={done ? <Check className="size-4" /> : <ShoppingCart className="size-4" />}>
            {color.stock === 0 ? "Sold out" : done ? "Added" : "Add to cart"}
          </Button>
        </div>
        <Link
          to={paths.product(product.slug, product.colors.length > 1 ? color.id : undefined)}
          onClick={closeQuickView}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand underline-offset-4 hover:underline"
        >
          View full details <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

export function QuickView() {
  const { quickViewId, closeQuickView } = useUI();
  const [lastId, setLastId] = useState<string | null>(quickViewId);
  useEffect(() => {
    if (quickViewId) setLastId(quickViewId);
  }, [quickViewId]);
  const { data, error, isLoading, reload } = useProduct(lastId ?? undefined);

  return (
    <Modal open={Boolean(quickViewId)} onClose={closeQuickView} label={data ? `Quick view: ${data.name}` : "Quick view"}>
      {isLoading || !data ? (
        error ? (
          <div className="p-8">
            <ErrorState message={error} onRetry={reload} />
          </div>
        ) : (
          <div className="grid gap-6 p-7 sm:grid-cols-2">
            <Skeleton className="aspect-square" />
            <div className="flex flex-col gap-3 pt-6">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="mt-4 h-10 w-40" />
            </div>
          </div>
        )
      ) : (
        <QuickViewBody key={data.id} product={data} />
      )}
    </Modal>
  );
}
