import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Ban, Check, Banknote, LayoutGrid, Package, RotateCcw, Search, ShoppingBag, Store, Trash2, UserCheck, Users, X } from "lucide-react";
import { paths, shopWith } from "@/app/paths";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { StatTile } from "@/components/dashboard/Form";
import { OrderRows } from "@/components/dashboard/OrderRows";
import CountUp from "@/components/reactbits/CountUp";
import { Button } from "@/components/ui/Button";
import { Badge, ErrorState, Pill, Skeleton } from "@/components/ui/Primitives";
import { ProductImage } from "@/components/ui/ProductImage";
import { useUI } from "@/context/UIContext";
import { useAsync } from "@/hooks/useAsync";
import { FEATURES, adminApi, errorMessage } from "@/services/api";
import type { SellerStatus } from "@/types";
import { cn } from "@/utils/cn";
import { formatDate, money } from "@/utils/format";

type Tab = "sellers" | "users" | "products" | "categories" | "orders";
const TABS: { key: Tab; label: string; icon: typeof Store }[] = [
  { key: "sellers", label: "Sellers", icon: Store },
  { key: "users", label: "Users", icon: Users },
  { key: "products", label: "Products", icon: Package },
  { key: "categories", label: "Categories", icon: LayoutGrid },
  { key: "orders", label: "Orders", icon: ShoppingBag },
];

const STATUS_TONE: Record<SellerStatus, "brand" | "butter" | "danger"> = { approved: "brand", pending: "butter", rejected: "danger" };
const th = "px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.12em] text-ink-soft";
const td = "px-4 py-3.5 align-middle";

function Table({ children, min = 640, label, empty }: { children: React.ReactNode; min?: number; label: string; empty?: string }) {
  return (
    <div className="overflow-hidden rounded-4xl border border-line bg-paper shadow-soft">
      {/* relative: keeps visually-hidden header labels inside the scroll box on small screens */}
      <div className="ln-scroll relative overflow-x-auto" data-lenis-prevent>
        <table className="w-full border-collapse text-sm" style={{ minWidth: min }} aria-label={label}>
          {children}
        </table>
      </div>
      {empty && (
        <p className="px-5 py-8 text-center text-sm text-ink-soft" role="status" data-testid="admin-empty">
          {empty}
        </p>
      )}
    </div>
  );
}

function SellersTab({ onChange }: { onChange: () => void }) {
  const { notify } = useUI();
  const { data, error, reload, setData } = useAsync(() => adminApi.sellers(), []);
  const set = async (id: string, status: SellerStatus) => {
    try {
      const s = await adminApi.setSellerStatus(id, status);
      setData((prev) => (prev ?? []).map((x) => (x.id === id ? s : x)));
      notify(`${s.name} ${status === "approved" ? "approved" : "rejected"}`, status === "approved" ? "success" : "info");
      onChange();
    } catch (e) {
      notify(errorMessage(e), "error");
    }
  };
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-64" />;
  const sorted = [...data].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  return (
    <Table label="Sellers" min={720} empty={sorted.length ? undefined : "No sellers yet. Customers who apply to sell will show up here."}>
      <thead className="border-b border-line bg-cream/60">
        <tr>
          <th className={th}>Store</th>
          <th className={th}>Owner</th>
          <th className={th}>City</th>
          <th className={th}>Joined</th>
          <th className={th}>Status</th>
          <th className={th}>
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((s) => (
          <tr key={s.id} className="border-b border-line last:border-0" data-testid="admin-seller">
            <td className={td}>
              <p className="font-semibold">{s.name}</p>
              {s.about && <p className="max-w-[16rem] truncate text-xs text-ink-soft">{s.about}</p>}
            </td>
            <td className={td}>
              {s.owner}
              <p className="text-xs text-ink-soft">{s.email}</p>
            </td>
            <td className={td}>{s.location}</td>
            <td className={cn(td, "whitespace-nowrap")}>{formatDate(s.joinedAt)}</td>
            <td className={td}>
              <Badge tone={STATUS_TONE[s.status]}>{s.status}</Badge>
            </td>
            <td className={td}>
              <div className="flex justify-end gap-2">
                {s.status !== "approved" && (
                  <Button size="sm" icon={<Check className="size-3.5" />} onClick={() => set(s.id, "approved")} aria-label={`Approve ${s.name}`}>
                    Approve
                  </Button>
                )}
                {s.status !== "rejected" && (
                  <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} onClick={() => set(s.id, "rejected")} aria-label={`Reject ${s.name}`}>
                    Reject
                  </Button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function UsersTab() {
  const { notify } = useUI();
  const { data, error, reload, setData } = useAsync(() => adminApi.users(), []);
  const toggle = async (id: string, blocked: boolean) => {
    try {
      const u = await adminApi.setUserBlocked(id, blocked);
      setData((prev) => (prev ?? []).map((x) => (x.id === id ? u : x)));
      notify(`${u.name} ${blocked ? "blocked" : "unblocked"}`, blocked ? "info" : "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    }
  };
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-64" />;
  return (
    <Table label="Users">
      <thead className="border-b border-line bg-cream/60">
        <tr>
          <th className={th}>Name</th>
          <th className={th}>Email</th>
          <th className={th}>Role</th>
          <th className={th}>Status</th>
          <th className={th}>
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {data.map((u) => (
          <tr key={u.id} className="border-b border-line last:border-0" data-testid="admin-user">
            <td className={cn(td, "font-semibold")}>{u.name}</td>
            <td className={td}>{u.email}</td>
            <td className={td}>
              <Badge tone={u.role === "admin" ? "butter" : u.role === "seller" ? "sky" : "neutral"}>{u.role}</Badge>
            </td>
            <td className={td}>
              <Badge tone={u.blocked ? "danger" : "brand"}>{u.blocked ? "Blocked" : "Active"}</Badge>
            </td>
            <td className={td}>
              {u.role !== "admin" && (
                <div className="flex justify-end">
                  <Button size="sm" variant={u.blocked ? "secondary" : "ghost"} icon={u.blocked ? <UserCheck className="size-3.5" /> : <Ban className="size-3.5" />} onClick={() => toggle(u.id, !u.blocked)} aria-label={`${u.blocked ? "Unblock" : "Block"} ${u.name}`}>
                    {u.blocked ? "Unblock" : "Block"}
                  </Button>
                </div>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function ProductsTab({ onChange }: { onChange: () => void }) {
  const { notify } = useUI();
  const { data, error, reload, setData } = useAsync(() => adminApi.products(), []);
  const [q, setQ] = useState("");
  const list = useMemo(() => (data ?? []).filter((p) => !q.trim() || `${p.name} ${p.seller.name}`.toLowerCase().includes(q.trim().toLowerCase())), [data, q]);
  const set = async (id: string, removed: boolean, name: string) => {
    try {
      await adminApi.setProductRemoved(id, removed);
      setData((prev) => (prev ?? []).map((x) => (x.id === id ? { ...x, removed } : x)));
      notify(removed ? `${name} removed from the shop` : `${name} restored`, removed ? "info" : "success");
      onChange();
    } catch (e) {
      notify(errorMessage(e), "error");
    }
  };
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-64" />;
  return (
    <div className="flex flex-col gap-3">
      <label className="flex max-w-sm items-center gap-2 rounded-full border border-line bg-paper px-4 focus-within:border-brand">
        <Search className="size-4 text-brand" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products or sellers" aria-label="Search products or sellers" className="h-10 flex-1 bg-transparent text-sm outline-none" />
      </label>
      <Table label="Products" min={760} empty={list.length ? undefined : q.trim() ? `No products match "${q.trim()}".` : "No products yet."}>
        <thead className="border-b border-line bg-cream/60">
          <tr>
            <th className={th}>Product</th>
            <th className={th}>Seller</th>
            <th className={th}>Price</th>
            <th className={th}>Stock</th>
            <th className={th}>Status</th>
            <th className={th}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {list.map((p) => {
            const stock = p.colors.reduce((s, c) => s + c.stock, 0);
            const status = p.removed ? "Removed" : p.sellerStatus !== "approved" ? "Seller not approved" : "Live";
            return (
              <tr key={p.id} className={cn("border-b border-line last:border-0", p.removed && "bg-cream/70")} data-testid="admin-product">
                <td className={td}>
                  <div className="flex items-center gap-3">
                    <ProductImage src={p.colors[0].images[0]} alt="" className="size-11 shrink-0 rounded-xl" />
                    <Link to={paths.product(p.slug)} className="font-semibold hover:text-brand hover:underline">
                      {p.name}
                    </Link>
                  </div>
                </td>
                <td className={td}>{p.seller.name}</td>
                <td className={cn(td, "tabular-nums")}>{money(p.price)}</td>
                <td className={cn(td, "tabular-nums", stock <= 5 && "font-semibold text-danger")}>{stock}</td>
                <td className={td}>
                  <Badge tone={status === "Live" ? "brand" : status === "Removed" ? "danger" : "butter"}>{status}</Badge>
                </td>
                <td className={td}>
                  <div className="flex justify-end">
                    {p.removed ? (
                      <Button size="sm" variant="secondary" icon={<RotateCcw className="size-3.5" />} onClick={() => set(p.id, false, p.name)} aria-label={`Restore ${p.name}`}>
                        Restore
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => set(p.id, true, p.name)} aria-label={`Remove ${p.name}`}>
                        Remove
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </div>
  );
}

function CategoriesTab() {
  const { data, error, reload } = useAsync(() => adminApi.categories(), []);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-64" />;
  const tones = ["bg-blush text-blush-ink", "bg-sky text-sky-ink", "bg-butter text-butter-ink", "bg-brand-mist text-brand-ink", "bg-sand text-sand-ink"];
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {data.map((c, i) => (
        <li key={c.id}>
          <Link to={shopWith({ category: c.id })} className={cn("flex h-full flex-col gap-1 rounded-4xl p-5 shadow-clay transition-transform duration-300 ease-soft hover:-translate-y-1", tones[i % tones.length])}>
            <span className="font-display text-4xl tabular-nums">{c.products}</span>
            <span className="font-bold">{c.name}</span>
            <span className="text-sm opacity-85">{c.description}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function OrdersTab() {
  const { data, error, reload } = useAsync(() => adminApi.orders(), []);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-64" />;
  return <OrderRows group="admin" rows={data} onStep={adminApi.setOrderStep} showSeller />;
}

function Admin() {
  const [tab, setTab] = useState<Tab>("sellers");
  const overview = useAsync(() => adminApi.overview(), []);
  const o = overview.data;

  return (
    <DashboardShell eyebrow="Admin" title="Marketplace overview">
      {overview.error ? (
        <ErrorState message={overview.error} onRetry={overview.reload} />
      ) : !o ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3" data-testid="admin-stats">
          {o.users !== undefined && <StatTile label="Users" icon={<Users className="size-4" aria-hidden />} value={<CountUp to={o.users} duration={1} />} />}
          <StatTile label="Sellers" tone="sky" icon={<Store className="size-4" aria-hidden />} value={<CountUp to={o.sellers} duration={1} />} />
          <StatTile label="Awaiting approval" tone="butter" icon={<UserCheck className="size-4" aria-hidden />} value={<CountUp to={o.pendingSellers} duration={1} />} />
          <StatTile label="Live products" tone="blush" icon={<Package className="size-4" aria-hidden />} value={<CountUp to={o.products} duration={1} />} />
          <StatTile label="Orders" tone="sand" icon={<ShoppingBag className="size-4" aria-hidden />} value={<CountUp to={o.orders} duration={1} />} />
          <StatTile label="Gross sales" icon={<Banknote className="size-4" aria-hidden />} value={<CountUp to={o.gmv} prefix="EGP " separator="," duration={1.2} />} />
        </div>
      )}

      <div className="ln-scroll -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Admin sections">
        {TABS.filter((t) => t.key !== "users" || FEATURES.adminUsers).map((t) => (
          <Pill key={t.key} role="tab" group="admin-tabs" active={tab === t.key} onClick={() => setTab(t.key)} className="inline-flex shrink-0 items-center gap-2">
            <t.icon className="size-4" aria-hidden />
            {t.label}
          </Pill>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} className="min-w-0" role="tabpanel" aria-label={TABS.find((t) => t.key === tab)!.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
          {tab === "sellers" && <SellersTab onChange={overview.reload} />}
          {tab === "users" && <UsersTab />}
          {tab === "products" && <ProductsTab onChange={overview.reload} />}
          {tab === "categories" && <CategoriesTab />}
          {tab === "orders" && <OrdersTab />}
        </motion.div>
      </AnimatePresence>
    </DashboardShell>
  );
}

export default function AdminPage() {
  return <Admin />;
}
