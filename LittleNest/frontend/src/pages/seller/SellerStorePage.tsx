import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Clock, ExternalLink, PackagePlus, Pencil, Save, Search, Trash2 } from "lucide-react";
import { paths } from "@/app/paths";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Field } from "@/components/dashboard/Form";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Badge, Card, EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { ProductImage } from "@/components/ui/ProductImage";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import { categoryName } from "@/data/taxonomy";
import { useAsync } from "@/hooks/useAsync";
import { FEATURES, errorMessage, sellerApi } from "@/services/api";
import type { Product, SellerAccount } from "@/types";
import { materialLabel } from "@/utils/ai";
import { ageRangeLabel, money } from "@/utils/format";
import { ProductFormDrawer } from "./ProductFormDrawer";

const stockOf = (p: Product) => p.colors.reduce((s, c) => s + c.stock, 0);
const isLow = (p: Product) => p.colors.some((c) => c.stock <= 5);

function StoreProfile({ store, onSaved }: { store: SellerAccount; onSaved: (s: SellerAccount) => void }) {
  const { notify } = useUI();
  const { user, updateUser } = useAuth();
  const [f, setF] = useState({ name: store.name, location: store.location, about: store.about ?? "" });
  const [busy, setBusy] = useState(false);
  const dirty = f.name !== store.name || f.location !== store.location || f.about !== (store.about ?? "");

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const s = await sellerApi.updateStore(f);
      onSaved(s);
      if (user?.store) updateUser({ ...user, store: { ...user.store, name: s.name } });
      notify("Store profile saved");
    } catch (err) {
      notify(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card data-dash-card>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl">Store profile</h2>
          <Badge tone={store.status === "approved" ? "brand" : store.status === "pending" ? "butter" : "danger"}>
            {store.status === "approved" ? "Approved · live" : store.status === "pending" ? "Awaiting approval" : "Not approved"}
          </Badge>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Store name">{(id) => <input id={id} className="ln-input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} />}</Field>
          {FEATURES.storeLocation && <Field label="City">{(id) => <input id={id} className="ln-input" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} maxLength={60} />}</Field>}
          <Field label="About your store" className="sm:col-span-2">
            {(id) => <textarea id={id} rows={2} className="w-full rounded-3xl border border-line bg-paper px-4 py-2.5 text-sm outline-none focus:border-brand" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} maxLength={240} />}
          </Field>
        </div>
        <Button type="submit" className="self-start" icon={<Save className="size-4" />} loading={busy} disabled={!dirty}>
          Save store
        </Button>
      </form>
    </Card>
  );
}

/** Price cell that saves on blur / Enter. */
function PriceInput({ product, onSaved }: { product: Product; onSaved: (p: Product) => void }) {
  const { notify } = useUI();
  const [value, setValue] = useState(String(product.price));
  const commit = async () => {
    const n = Number(value);
    if (n === product.price) return;
    if (!(n > 0)) {
      setValue(String(product.price));
      return notify("Enter a price above 0.", "error");
    }
    try {
      onSaved(await sellerApi.patchProduct(product.id, { price: n }));
      notify(`${product.name}: price set to ${money(n)}`);
    } catch (e) {
      setValue(String(product.price));
      notify(errorMessage(e), "error");
    }
  };
  return (
    <label className="inline-flex items-center gap-1 rounded-full border border-line bg-paper pl-3 focus-within:border-brand">
      <span className="text-xs font-semibold text-ink-soft">EGP</span>
      <input
        className="h-9 w-24 rounded-full bg-transparent pr-2 text-sm font-semibold outline-none"
        type="number"
        min="0"
        step="1"
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        aria-label={`Price of ${product.name}`}
      />
    </label>
  );
}

/** Stock cell for single-colour products (multi-colour stock is edited per colour in the drawer). */
function StockInput({ product, onSaved }: { product: Product; onSaved: (p: Product) => void }) {
  const { notify } = useUI();
  const color = product.colors[0];
  const [value, setValue] = useState(String(color.stock));
  const commit = async () => {
    const n = Number(value);
    if (n === color.stock) return;
    if (!Number.isInteger(n) || n < 0) {
      setValue(String(color.stock));
      return notify("Stock must be a whole number, 0 or more.", "error");
    }
    try {
      onSaved(await sellerApi.patchProduct(product.id, { stock: { [color.id]: n } }));
      notify(`${product.name}: ${n} in stock`);
    } catch (e) {
      setValue(String(color.stock));
      notify(errorMessage(e), "error");
    }
  };
  return (
    <input
      className="h-9 w-20 rounded-full border border-line bg-paper px-3 text-sm font-semibold outline-none focus:border-brand"
      type="number"
      min="0"
      step="1"
      inputMode="numeric"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
      aria-label={`Stock of ${product.name}`}
    />
  );
}

function ProductRow({ product, onEdit, onSaved, onDeleted }: { product: Product; onEdit: () => void; onSaved: (p: Product) => void; onDeleted: () => void }) {
  const { notify } = useUI();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const stock = stockOf(product);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -24 }}
      transition={{ type: "spring", stiffness: 320, damping: 30 }}
      className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-b border-line px-4 py-4 last:border-0 md:grid-cols-[64px_minmax(0,2fr)_110px_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,200px)]"
      data-testid="seller-product"
    >
      <ProductImage src={product.colors[0].images[0]} alt="" className="size-16 rounded-2xl" />
      <div className="min-w-0">
        <Link to={paths.product(product.slug)} className="inline-flex items-center gap-1 font-semibold hover:text-brand hover:underline">
          {product.name}
          <ExternalLink className="size-3.5 shrink-0 opacity-60" aria-hidden />
        </Link>
        <p className="text-xs text-ink-soft">
          {categoryName(product.categoryId)} · Ages {ageRangeLabel(product.minAgeMonths, product.maxAgeMonths)}
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          {product.hasSmallParts && <Badge tone="sand">Small parts</Badge>}
          {product.tags.includes("new-listing") && <Badge tone="butter">New listing</Badge>}
        </div>
      </div>
      <div className="col-start-2 md:col-start-auto">
        <PriceInput product={product} onSaved={onSaved} />
      </div>
      <div className="col-start-2 text-sm md:col-start-auto">
        {product.colors.length === 1 ? (
          <StockInput product={product} onSaved={onSaved} />
        ) : (
          <>
            <span className="font-semibold tabular-nums">{stock}</span> in stock
            <span className="text-ink-soft"> · {product.colors.length} colours</span>
          </>
        )}
        {isLow(product) && (
          <span className="mt-1 flex">
            <Badge tone="danger" icon={<AlertTriangle className="size-3" aria-hidden />}>
              Low stock
            </Badge>
          </span>
        )}
      </div>
      <p className="col-start-2 truncate text-xs text-ink-soft md:col-start-auto" title={materialLabel(product)}>
        {materialLabel(product) || "—"}
      </p>
      <div className="col-start-2 flex flex-wrap gap-2 md:col-start-auto md:justify-end">
        {confirm ? (
          <>
            <Button
              size="sm"
              variant="danger"
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await sellerApi.deleteProduct(product.id);
                  notify(`${product.name} deleted`, "info");
                  onDeleted();
                } catch (e) {
                  notify(errorMessage(e), "error");
                  setBusy(false);
                }
              }}
            >
              Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
              Keep
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="secondary" icon={<Pencil className="size-3.5" />} onClick={onEdit} aria-label={`Edit ${product.name}`}>
              Edit
            </Button>
            <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => setConfirm(true)} aria-label={`Delete ${product.name}`}>
              <span className="sr-only md:not-sr-only">Delete</span>
            </Button>
          </>
        )}
      </div>
    </motion.li>
  );
}

function SellerStore() {
  const { notify } = useUI();
  const store = useAsync(() => sellerApi.store(), []);
  const products = useAsync(() => sellerApi.products(), []);
  const [q, setQ] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [drawer, setDrawer] = useState(false);

  const list = useMemo(
    () => (products.data ?? []).filter((p) => (!onlyLow || isLow(p)) && (!q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()))),
    [products.data, q, onlyLow],
  );
  const replace = (p: Product) => products.setData((prev) => (prev ?? []).map((x) => (x.id === p.id ? p : x)));

  return (
    <DashboardShell
      eyebrow="Seller centre"
      title={store.data?.name ?? "My store"}
      actions={
        <Button icon={<PackagePlus className="size-4" />} onClick={() => (setEditing(null), setDrawer(true))} data-testid="add-product">
          Add product
        </Button>
      }
    >
      {store.data && store.data.status !== "approved" && (
        <div className="flex items-start gap-3 rounded-3xl bg-butter p-4 text-sm text-butter-ink" role="status">
          <Clock className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p>
            <b>Your store is awaiting approval.</b> You can add products now; they'll appear in the shop as soon as the LittleNest team approves your store.
          </p>
        </div>
      )}

      {store.error ? <ErrorState message={store.error} onRetry={store.reload} /> : store.data ? <StoreProfile store={store.data} onSaved={(s) => store.setData(() => s)} /> : <Skeleton className="h-56" />}

      <Card padded={false} data-dash-card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:px-5">
          <h2 className="text-2xl">
            Products <span className="text-ink-soft">({products.data?.length ?? "…"})</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 rounded-full border border-line px-3 focus-within:border-brand">
              <Search className="size-4 text-brand" aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your products" aria-label="Search your products" maxLength={80} className="h-9 w-44 bg-transparent text-sm outline-none" />
            </label>
            <button type="button" aria-pressed={onlyLow} onClick={() => setOnlyLow(!onlyLow)} className={`rounded-full border px-3 py-2 text-sm font-semibold transition-colors ${onlyLow ? "border-danger bg-danger-soft text-danger" : "border-line text-ink hover:border-brand/40"}`}>
              Low stock only
            </button>
          </div>
        </div>
        <div aria-hidden className="hidden grid-cols-[64px_minmax(0,2fr)_110px_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,200px)] gap-x-4 border-b border-line bg-cream/60 px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-soft md:grid">
          {/* Empty cells keep the columns aligned (sr-only spans would leave the grid flow). */}
          <span aria-hidden />
          <span>Product</span>
          <span>Price</span>
          <span>Stock</span>
          <span>Materials</span>
          <span aria-hidden />
        </div>
        {products.error ? (
          <div className="p-4">
            <ErrorState message={products.error} onRetry={products.reload} />
          </div>
        ) : !products.data ? (
          <div className="flex flex-col gap-3 p-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
        ) : list.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={<PackagePlus className="size-7" />}
              title={products.data.length ? "No products match" : "No products yet"}
              body={products.data.length ? "Try another search or turn off the low-stock filter." : "Add your first product: photo, price, age range and materials."}
              action={products.data.length ? undefined : <Button onClick={() => (setEditing(null), setDrawer(true))}>Add product</Button>}
            />
          </div>
        ) : (
          <ul>
            <AnimatePresence initial={false}>
              {list.map((p) => (
                <ProductRow key={p.id} product={p} onSaved={replace} onEdit={() => (setEditing(p), setDrawer(true))} onDeleted={() => products.setData((prev) => (prev ?? []).filter((x) => x.id !== p.id))} />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Card>

      <div className="flex flex-wrap gap-3">
        <ButtonLink to={paths.sellerOrders} variant="secondary">
          View orders & stats
        </ButtonLink>
        {store.data && (
          <ButtonLink to={`${paths.shop}?q=${encodeURIComponent(store.data.name)}`} variant="ghost" icon={<ExternalLink className="size-4" aria-hidden />}>
            See my store as shoppers do
          </ButtonLink>
        )}
      </div>

      <ProductFormDrawer
        open={drawer}
        product={editing}
        onClose={() => setDrawer(false)}
        onSaved={(p, created) => {
          setDrawer(false);
          products.setData((prev) => (created ? [p, ...(prev ?? [])] : (prev ?? []).map((x) => (x.id === p.id ? p : x))));
          notify(created ? `${p.name} published` : `${p.name} updated`);
        }}
      />
    </DashboardShell>
  );
}

export default function SellerStorePage() {
  return <SellerStore />;
}
