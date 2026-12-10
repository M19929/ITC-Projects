import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Package, Trash2, Truck } from "lucide-react";
import { paths } from "@/app/paths";
import { useCart } from "@/context/CartContext";
import { FREE_SHIPPING_THRESHOLD } from "@/data/promos";
import { cn } from "@/utils/cn";
import { money } from "@/utils/format";
import { variantName } from "../product/ProductMeta";
import { QuantityStepper } from "../product/Variants";
import { ProductImage } from "../ui/ProductImage";

/** Cart lines grouped into one package per seller (each ships separately). */
export function CartLines({ compact, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const { packages, setQuantity, removeLine } = useCart();
  return (
    <div className="flex flex-col gap-4" data-testid="cart-lines">
      {packages.map((pkg, i) => {
        const toFree = FREE_SHIPPING_THRESHOLD - pkg.subtotal;
        return (
          <section
            key={pkg.sellerId}
            aria-label={`Package ${i + 1} from ${pkg.sellerName}`}
            className={cn("rounded-3xl border border-line", compact ? "bg-cream p-3.5" : "bg-paper p-4 shadow-soft sm:p-5")}
            data-testid="seller-package"
          >
            <header className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
                <Package className="size-4" aria-hidden />
                Package {i + 1} · {pkg.sellerName}
              </p>
              <p className="inline-flex items-center gap-1 text-xs text-ink-soft">
                <Truck className="size-3.5" aria-hidden />
                {pkg.shipping === 0 ? "Free shipping" : toFree > 0 ? `${money(toFree)} to free shipping` : money(pkg.shipping)}
              </p>
            </header>
            <ul>
              <AnimatePresence initial={false}>
                {pkg.lines.map((l) => {
                  const color = l.product.colors.find((c) => c.id === l.colorId) ?? l.product.colors[0];
                  return (
                    <motion.li
                      key={l.key}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: 40, height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0 }}
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                      className="flex items-center gap-3 overflow-hidden border-t border-line/70 py-3 first:border-t-0"
                      data-testid="cart-line"
                    >
                      <Link to={paths.product(l.product.slug, color.id)} onClick={onNavigate} className="shrink-0">
                        <ProductImage src={color.images[0]} alt={variantName(l.product, color.name)} className={cn("rounded-2xl", compact ? "size-16" : "size-20")} />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link to={paths.product(l.product.slug, color.id)} onClick={onNavigate} className="line-clamp-2 text-sm font-semibold leading-snug text-ink hover:text-brand">
                          {l.product.name}
                        </Link>
                        {(l.product.colors.length > 1 || l.size) && (
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-soft">
                            {l.product.colors.length > 1 && (
                              <>
                                <span className="inline-block size-3 rounded-full border border-black/10" style={{ background: color.hex }} aria-hidden />
                                {color.name}
                              </>
                            )}
                            {l.product.colors.length > 1 && l.size && " · "}
                            {l.size}
                          </p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <QuantityStepper compact value={l.quantity} onChange={(n) => setQuantity(l.key, n)} max={Math.min(20, color.stock)} label={l.product.name} />
                          <span className="text-sm font-bold tabular-nums" data-testid="line-total">
                            {money(l.lineTotal)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${variantName(l.product, color.name)} from cart`}
                        onClick={() => removeLine(l.key)}
                        className="inline-flex size-9 shrink-0 items-center justify-center self-start rounded-full text-danger transition-colors hover:bg-danger-soft"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          </section>
        );
      })}
    </div>
  );
}
