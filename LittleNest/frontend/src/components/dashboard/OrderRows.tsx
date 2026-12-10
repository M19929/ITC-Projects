import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ProductImage } from "@/components/ui/ProductImage";
import { Badge, EmptyState, Pill } from "@/components/ui/Primitives";
import { useUI } from "@/context/UIContext";
import { errorMessage } from "@/services/api";
import { ORDER_STEPS, type OrderStep, type SellerOrderRow } from "@/types";
import { cn } from "@/utils/cn";
import { formatDate, money } from "@/utils/format";
import { Package } from "lucide-react";

const STEP_TONE: Record<OrderStep, "butter" | "sky" | "blush" | "brand"> = { 0: "butter", 1: "sky", 2: "blush", 3: "brand" };
const FILTERS: { key: "all" | OrderStep; label: string }[] = [
  { key: "all", label: "All" },
  { key: 0, label: "New" },
  { key: 1, label: "Shipped" },
  { key: 2, label: "In transit" },
  { key: 3, label: "Delivered" },
];

/**
 * Seller-order list with status updates. Used by the seller centre (own orders)
 * and the admin dashboard (every seller). Status changes show up in the shopper's
 * "My orders" timeline.
 */
export function OrderRows({
  rows,
  onStep,
  showSeller,
  group,
}: {
  rows: SellerOrderRow[];
  onStep: (sellerOrderId: string, step: OrderStep) => Promise<SellerOrderRow>;
  showSeller?: boolean;
  group: string;
}) {
  const { notify } = useUI();
  const [filter, setFilter] = useState<"all" | OrderStep>("all");
  const [local, setLocal] = useState<Record<string, OrderStep>>({});
  const stepOf = (r: SellerOrderRow) => local[r.sellerOrderId] ?? r.step;
  const shown = rows.filter((r) => filter === "all" || stepOf(r) === filter);

  const change = async (r: SellerOrderRow, step: OrderStep) => {
    const prev = stepOf(r);
    setLocal((l) => ({ ...l, [r.sellerOrderId]: step }));
    try {
      await onStep(r.sellerOrderId, step);
      notify(`${r.orderNumber}: ${ORDER_STEPS[step]}`);
    } catch (e) {
      setLocal((l) => ({ ...l, [r.sellerOrderId]: prev }));
      notify(errorMessage(e), "error");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="ln-scroll -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filter orders by status">
        {FILTERS.map((f) => {
          const count = f.key === "all" ? rows.length : rows.filter((r) => stepOf(r) === f.key).length;
          return (
            <Pill key={String(f.key)} role="tab" group={`orders-${group}`} active={filter === f.key} onClick={() => setFilter(f.key)} className="shrink-0">
              {f.label} <span className="ml-1 opacity-75">{count}</span>
            </Pill>
          );
        })}
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={<Package className="size-7" />} title="No orders here" body="Orders with this status will show up here." />
      ) : (
        <ul className="flex flex-col gap-3" data-testid="order-rows">
          <AnimatePresence initial={false}>
            {shown.map((r) => {
              const step = stepOf(r);
              return (
                <motion.li
                  key={r.sellerOrderId}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 320, damping: 30 }}
                  className="grid gap-3 rounded-3xl border border-line bg-paper p-4 shadow-soft md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_auto] md:items-center"
                  data-testid="order-row"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-bold">
                      {r.orderNumber}
                      <Badge tone={STEP_TONE[step]}>{ORDER_STEPS[step]}</Badge>
                    </p>
                    <p className="text-sm text-ink-soft">
                      {formatDate(r.createdAt)} · {r.customer}
                      {showSeller && <> · {r.sellerName}</>}
                    </p>
                  </div>
                  <ul className="flex min-w-0 flex-wrap items-center gap-2">
                    {r.items.map((it, i) => (
                      <li key={i} className="flex min-w-0 items-center gap-2 rounded-full bg-cream py-1 pl-1 pr-3 text-xs">
                        <ProductImage src={it.image} alt="" className="size-7 rounded-full" />
                        <span className="truncate">
                          {it.quantity}× {it.name}
                          {it.size && ` · ${it.size}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-between gap-3 md:justify-end">
                    <b className="tabular-nums">{money(r.total)}</b>
                    <select
                      className={cn("ln-select w-auto py-2")}
                      value={step}
                      onChange={(e) => change(r, Number(e.target.value) as OrderStep)}
                      aria-label={`Status of ${r.orderNumber}${showSeller ? ` from ${r.sellerName}` : ""}`}
                    >
                      {ORDER_STEPS.map((label, i) => (
                        <option key={label} value={i}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
