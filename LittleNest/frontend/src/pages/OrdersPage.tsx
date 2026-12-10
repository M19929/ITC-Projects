import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Package } from "lucide-react";
import { paths } from "@/app/paths";
import { OrderCard } from "@/components/orders/OrderCard";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState, ErrorState, Pill, Skeleton } from "@/components/ui/Primitives";
import { useOrders } from "@/hooks/useCatalog";

const TABS = ["All", "Active", "Delivered"] as const;
type Tab = (typeof TABS)[number];

export default function OrdersPage() {
  const { data, error, isLoading, reload } = useOrders();
  const [tab, setTab] = useState<Tab>("All");
  const list =
    data?.filter((o) =>
      tab === "All" ? true : tab === "Active" ? o.sellerOrders.some((s) => s.step < 3) : o.sellerOrders.every((s) => s.step === 3),
    ) ?? [];

  return (
    <div className="ln-container max-w-5xl py-8 sm:py-10">
      <h1 className="mb-6 text-4xl sm:text-5xl">My orders</h1>
      <div className="mb-6 flex gap-2" role="group" aria-label="Filter orders">
        {TABS.map((t) => (
          <Pill key={t} group="orders" active={tab === t} onClick={() => setTab(t)}>
            {t}
            {data && <span className="ml-1.5 opacity-75">{t === "All" ? data.length : t === "Active" ? data.filter((o) => o.sellerOrders.some((s) => s.step < 3)).length : data.filter((o) => o.sellerOrders.every((s) => s.step === 3)).length}</span>}
          </Pill>
        ))}
      </div>
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : isLoading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-64" />
          <Skeleton className="h-48" />
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon={<Package className="size-7" />} title="No orders here yet" body="Orders you place will appear in this list." action={<ButtonLink to={paths.shop}>Start shopping</ButtonLink>} />
      ) : (
        <div className="flex flex-col gap-5">
          <AnimatePresence mode="popLayout" initial={false}>
            {list.map((o) => (
              <motion.div key={o.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ type: "spring", stiffness: 240, damping: 26 }}>
                <OrderCard order={o} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
