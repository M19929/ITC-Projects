import { useState } from "react";
import { motion } from "motion/react";
import { Check, RotateCcw, Store } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useUI } from "@/context/UIContext";
import { errorMessage, productsApi } from "@/services/api";
import { ORDER_STEPS, type Order, type SellerOrder } from "@/types";
import { cn } from "@/utils/cn";
import { formatDate, money } from "@/utils/format";
import { Button } from "../ui/Button";
import { Badge, Card } from "../ui/Primitives";
import { ProductImage } from "../ui/ProductImage";

export function Timeline({ step }: { step: number }) {
  return (
    <ol className="flex items-start" aria-label={`Status: ${ORDER_STEPS[step]}`}>
      {ORDER_STEPS.map((s, i) => (
        <li key={s} className="relative flex flex-1 flex-col items-center text-center">
          {i > 0 && (
            <span className="absolute right-1/2 top-3.5 h-1 w-full -translate-y-1/2 rounded bg-line" aria-hidden>
              <motion.span
                className="block h-full rounded bg-brand"
                initial={{ width: 0 }}
                whileInView={{ width: i <= step ? "100%" : 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.7, delay: i * 0.15 }}
              />
            </span>
          )}
          <motion.span
            initial={{ scale: 0 }}
            whileInView={{ scale: 1 }}
            viewport={{ once: true }}
            transition={{ type: "spring", stiffness: 260, damping: 18, delay: i * 0.1 }}
            className={cn("relative z-10 flex size-7 items-center justify-center rounded-full border-2", i <= step ? "border-brand bg-brand text-white" : "border-line bg-paper")}
          >
            {i <= step && <Check className="size-3.5" aria-hidden />}
          </motion.span>
          <span className={cn("mt-2 px-0.5 text-[11px] font-semibold leading-tight sm:text-xs", i <= step ? "text-ink" : "text-ink-soft")}>{s}</span>
        </li>
      ))}
    </ol>
  );
}

function SellerOrderBlock({ so }: { so: SellerOrder }) {
  const { add } = useCart();
  const { notify, openCart } = useUI();
  const [busy, setBusy] = useState(false);

  const buyAgain = async () => {
    setBusy(true);
    try {
      const products = await productsApi.byIds(so.items.map((i) => i.productId));
      let added = 0;
      so.items.forEach((it) => {
        const p = products.find((x) => x.id === it.productId);
        if (!p) return;
        const color = p.colors.find((c) => c.id === it.colorId) ?? p.colors[0];
        add(p, color.id, it.size, it.quantity);
        added += it.quantity;
      });
      notify(added ? `${added} ${added === 1 ? "item" : "items"} added to cart` : "These items are no longer available", added ? "success" : "error");
      if (added) openCart();
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-3xl border border-line bg-cream p-4 sm:p-5" data-testid="seller-order">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
          <Store className="size-4" aria-hidden />
          {so.sellerName}
        </p>
        <span className="text-xs text-ink-soft">{so.trackingCode ? `Tracking ${so.trackingCode}` : "Tracking number pending"}</span>
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        {so.items.map((it) => (
          <div key={`${it.productId}-${it.colorId}-${it.size}`} className="relative" title={[it.name, it.colorName !== "Default" && it.colorName, it.size].filter(Boolean).join(" · ")}>
            <ProductImage src={it.image} alt={it.colorName !== "Default" ? `${it.name} in ${it.colorName}` : it.name} className="size-16 rounded-2xl" />
            {it.quantity > 1 && <span className="absolute -right-1 -top-1 rounded-full bg-brand px-1.5 text-[11px] font-bold text-white">×{it.quantity}</span>}
          </div>
        ))}
      </div>
      {so.cancelled ? (
        <p className="rounded-2xl bg-danger-soft px-4 py-2.5 text-sm font-semibold text-danger" aria-label="Status: Cancelled">
          This part of the order was cancelled by the seller.
        </p>
      ) : (
        <Timeline step={so.step} />
      )}
      <Button variant="secondary" size="sm" className="mt-5" loading={busy} icon={<RotateCcw className="size-4" />} onClick={buyAgain}>
        Buy again
      </Button>
    </div>
  );
}

export function OrderCard({ order }: { order: Order }) {
  const delivered = order.sellerOrders.every((s) => s.step === 3);
  return (
    <Card className="flex flex-col gap-5" data-testid="order-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold">{order.number}</p>
          <p className="text-xs text-ink-soft">
            {formatDate(order.createdAt)} · {order.sellerOrders.length} {order.sellerOrders.length === 1 ? "package" : "packages"} · {order.paymentMethod === "card" ? "Paid by card" : "Cash on delivery"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={delivered ? "brand" : "butter"}>{delivered ? "Delivered" : "In progress"}</Badge>
          <span className="font-bold tabular-nums">{money(order.total)}</span>
        </div>
      </div>
      {order.sellerOrders.map((so) => (
        <SellerOrderBlock key={so.id} so={so} />
      ))}
    </Card>
  );
}
