import { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { AlertTriangle, Banknote, PackageOpen, ShoppingBag } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { StatTile } from "@/components/dashboard/Form";
import { OrderRows } from "@/components/dashboard/OrderRows";
import CountUp from "@/components/reactbits/CountUp";
import { Card, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { useAsync } from "@/hooks/useAsync";
import { sellerApi } from "@/services/api";
import type { SellerStats } from "@/types";
import { money } from "@/utils/format";

gsap.registerPlugin(useGSAP);

function SalesChart({ daily }: { daily: SellerStats["daily"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const max = Math.max(...daily.map((d) => d.total), 1);
  const total = daily.reduce((s, d) => s + d.total, 0);
  const best = daily.reduce((a, b) => (b.total > a.total ? b : a), daily[0]);
  const label = (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric" }).format(new Date(`${iso}T12:00:00`));

  useGSAP(
    () => {
      const bars = ref.current?.querySelectorAll("[data-bar]");
      if (!bars?.length) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(bars, { scaleY: 0, transformOrigin: "50% 100%", duration: 0.9, ease: "power3.out", stagger: 0.07, clearProps: "transform" });
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: [daily] },
  );

  return (
    <Card data-dash-card>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl">Sales, last 7 days</h2>
          <p className="text-sm text-ink-soft">
            {money(total)} in total{best.total > 0 && <> · best day {label(best.date)}</>}
          </p>
        </div>
      </div>
      <div ref={ref} className="grid h-56 grid-cols-7 items-end gap-2 sm:gap-4" role="img" aria-label={`Daily sales: ${daily.map((d) => `${label(d.date)} ${money(d.total)}`).join(", ")}`} data-testid="sales-chart">
        {daily.map((d) => (
          <div key={d.date} className="flex h-full flex-col items-center justify-end gap-1.5">
            <span className="text-[11px] font-semibold tabular-nums text-ink-soft">{d.total ? money(d.total).replace(".00", "") : ""}</span>
            <div
              data-bar
              className={`w-full max-w-12 rounded-t-2xl rounded-b-md ${d.date === best.date && d.total > 0 ? "bg-brand" : "bg-brand-sage/45"}`}
              style={{ height: `${Math.max(3, (d.total / max) * 100)}%` }}
            />
            <span className="whitespace-nowrap text-[11px] font-semibold text-ink-soft">{label(d.date)}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function SellerOrders() {
  const stats = useAsync(() => sellerApi.stats(), []);
  const orders = useAsync(() => sellerApi.orders(), []);

  return (
    <DashboardShell eyebrow="Seller centre" title="Orders & stats">
      {stats.error ? (
        <ErrorState message={stats.error} onRetry={stats.reload} />
      ) : !stats.data ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="seller-stats">
            <StatTile label="Revenue" icon={<Banknote className="size-4" aria-hidden />} value={<CountUp to={stats.data.revenue} prefix="EGP " separator="," duration={1.2} />} />
            <StatTile label="Orders" tone="sky" icon={<ShoppingBag className="size-4" aria-hidden />} value={<CountUp to={stats.data.orders} duration={1} />} />
            <StatTile label="To prepare" tone="butter" icon={<PackageOpen className="size-4" aria-hidden />} value={<CountUp to={stats.data.toPrepare} duration={1} />} />
            <StatTile label="Low stock" tone="blush" icon={<AlertTriangle className="size-4" aria-hidden />} value={<CountUp to={stats.data.lowStock} duration={1} />} />
          </div>
          <SalesChart daily={stats.data.daily} />
        </>
      )}

      <section data-dash-card>
        <h2 className="mb-4 text-2xl">Orders</h2>
        {orders.error ? (
          <ErrorState message={orders.error} onRetry={orders.reload} />
        ) : !orders.data ? (
          <Skeleton className="h-64" />
        ) : (
          <OrderRows
            group="seller"
            rows={orders.data}
            onStep={async (id, step) => {
              const r = await sellerApi.setOrderStep(id, step);
              stats.reload();
              return r;
            }}
          />
        )}
      </section>
    </DashboardShell>
  );
}

export default function SellerOrdersPage() {
  return <SellerOrders />;
}
