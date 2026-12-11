import { useEffect, useState, type FormEvent } from "react";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { Field } from "@/components/dashboard/Form";
import { Drawer } from "@/components/overlay/Overlay";
import { Button } from "@/components/ui/Button";
import { useUI } from "@/context/UIContext";
import { CATEGORIES } from "@/data/taxonomy";
import { FEATURES, errorMessage, isApiError, sellerApi } from "@/services/api";
import type { CategoryId, Product, SellerProductInput } from "@/types";
import { parseMaterials } from "@/utils/ai";
import { cn } from "@/utils/cn";
import { fileToDataUrl } from "@/utils/image";

const AGE_OPTIONS = [0, 3, 6, 9, 12, 18, 24, 36, 48, 60, 72, 96, 120, 144, 168];
const ageOption = (m: number) => (m === 0 ? "Birth" : m < 24 ? `${m} months` : `${Math.round((m / 12) * 10) / 10} years`);
const MAT_COLORS = ["bg-brand", "bg-coral", "bg-sky-ink", "bg-butter-ink", "bg-blush-ink"];

interface ColorRow {
  id?: string;
  name: string;
  hex: string;
  stock: string;
  image?: string;
}

interface FormState {
  name: string;
  shortDescription: string;
  price: string;
  categoryId: CategoryId;
  minAgeMonths: number;
  maxAgeMonths: number;
  materials: string;
  hasSmallParts: boolean;
  sizes: string;
  colors: ColorRow[];
}

const fromProduct = (p: Product): FormState => ({
  name: p.name,
  shortDescription: p.shortDescription,
  price: String(p.price),
  categoryId: p.categoryId,
  minAgeMonths: p.minAgeMonths,
  maxAgeMonths: p.maxAgeMonths,
  materials: p.materials.map((m) => `${m.name} ${m.percent}`).join(", "),
  hasSmallParts: p.hasSmallParts,
  sizes: p.sizes.join(", "),
  colors: p.colors.map((c) => ({ id: c.id, name: c.name, hex: c.hex, stock: String(c.stock), image: c.images[0] })),
});

const BLANK: FormState = {
  name: "",
  shortDescription: "",
  price: "",
  categoryId: "educational-toys",
  minAgeMonths: 12,
  maxAgeMonths: 48,
  materials: "",
  hasSmallParts: false,
  sizes: "",
  colors: [{ name: "Natural", hex: "#E8D8BE", stock: "10" }],
};

/** Add / edit a product. Opens as a right-hand drawer in the storefront style. */
export function ProductFormDrawer({ open, product, onClose, onSaved }: { open: boolean; product: Product | null; onClose: () => void; onSaved: (p: Product, created: boolean) => void }) {
  const { notify } = useUI();
  const [f, setF] = useState<FormState>(BLANK);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setF(product ? fromProduct(product) : BLANK);
      setErrors({});
    }
  }, [open, product]);

  const ages = [...new Set([...AGE_OPTIONS, f.minAgeMonths, f.maxAgeMonths])].sort((a, b) => a - b);
  const materials = parseMaterials(f.materials);
  const materialSum = materials ? Math.round(materials.reduce((s, m) => s + m.percent, 0)) : 0;
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((e) => ({ ...e, [k]: "" }));
  };
  const setColor = (i: number, patch: Partial<ColorRow>) => {
    setF((s) => ({ ...s, colors: s.colors.map((c, j) => (j === i ? { ...c, ...patch } : c)) }));
    setErrors((e) => ({ ...e, colors: "" }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fe: Record<string, string> = {};
    if (f.name.trim().length < 3) fe.name = "At least 3 characters.";
    else if (/[<>]/.test(f.name)) fe.name = "Please don't use < or > in the name.";
    if (Number(f.price) > 500_000) fe.price = "Price must be EGP 500,000 or less.";
    if (!(Number(f.price) > 0)) fe.price = "Enter a price above 0.";
    if (f.minAgeMonths > f.maxAgeMonths) fe.age = "Minimum age must be lower than the maximum.";
    if (materials === null) fe.materials = "Write it like: cotton 80, polyester 20";
    else if (materials.length && materialSum !== 100) fe.materials = `Percentages add up to ${materialSum}%, not 100%.`;
    if (!f.colors.length || f.colors.some((c) => !c.name.trim() || !/^\d+$/.test(c.stock))) fe.colors = "Each colour needs a name and a whole-number stock.";
    setErrors(fe);
    if (Object.values(fe).some(Boolean)) return;

    const input: SellerProductInput = {
      name: f.name,
      shortDescription: f.shortDescription,
      price: Number(f.price),
      categoryId: f.categoryId,
      minAgeMonths: f.minAgeMonths,
      maxAgeMonths: f.maxAgeMonths,
      materials: materials ?? [],
      hasSmallParts: f.hasSmallParts,
      sizes: f.sizes.split(",").map((s) => s.trim()).filter(Boolean),
      colors: f.colors.map((c) => ({ id: c.id, name: c.name, hex: c.hex, stock: Number(c.stock), image: c.image })),
      expectedStock: product ? product.colors.reduce((sum, c) => sum + c.stock, 0) : undefined,
    };
    setBusy(true);
    try {
      const saved = product ? await sellerApi.updateProduct(product.id, input) : await sellerApi.createProduct(input);
      onSaved(saved, !product);
    } catch (err) {
      if (isApiError(err) && err.fieldErrors) setErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, v[0]])));
      notify(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      label={product ? "Edit product" : "Add a product"}
      title={product ? "Edit product" : "Add a product"}
      className="max-w-[560px]"
      footer={
        <div className="flex gap-2">
          <Button type="submit" form="seller-product-form" block loading={busy}>
            {product ? "Save changes" : "Publish product"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      }
    >
      <form id="seller-product-form" onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="product-form">
        <Field label="Product name" error={errors.name}>
          {(id, d) => <input id={id} aria-describedby={d} className="ln-input" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} data-autofocus />}
        </Field>
        <Field label="Short description" hint="One sentence shoppers see on the product page.">
          {(id, d) => <textarea id={id} aria-describedby={d} rows={2} className="w-full rounded-3xl border border-line bg-paper px-4 py-2.5 text-sm outline-none focus:border-brand" value={f.shortDescription} onChange={(e) => set("shortDescription", e.target.value)} maxLength={160} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Price (EGP)" error={errors.price}>
            {(id, d) => <input id={id} aria-describedby={d} className="ln-input" type="number" min="0" step="0.5" inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} />}
          </Field>
          <Field label="Category">
            {(id) => (
              <select id={id} className="ln-select" value={f.categoryId} onChange={(e) => set("categoryId", e.target.value as CategoryId)}>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="From age" error={errors.age}>
            {(id, d) => (
              <select id={id} aria-describedby={d} className="ln-select" value={f.minAgeMonths} onChange={(e) => (set("minAgeMonths", Number(e.target.value)), setErrors((x) => ({ ...x, age: "" })))}>
                {ages.map((o) => (
                  <option key={o} value={o}>
                    {ageOption(o)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Up to age">
            {(id) => (
              <select id={id} className="ln-select" value={f.maxAgeMonths} onChange={(e) => (set("maxAgeMonths", Number(e.target.value)), setErrors((x) => ({ ...x, age: "" })))}>
                {ages.filter((o) => o > 0).map((o) => (
                  <option key={o} value={o}>
                    {ageOption(o)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <Field label="Materials (% must total 100)" error={errors.materials} hint={materials?.length ? `${materialSum}% entered` : "e.g. organic cotton 95, elastane 5"}>
          {(id, d) => <input id={id} aria-describedby={d} className="ln-input" value={f.materials} onChange={(e) => set("materials", e.target.value)} maxLength={160} placeholder="cotton 80, polyester 20" />}
        </Field>
        {materials && materials.length > 0 && (
          <div className="-mt-2 flex h-2.5 overflow-hidden rounded-full bg-cream" aria-hidden>
            {materials.map((m, i) => (
              <span key={m.name + i} className={cn("h-full transition-[width] duration-300", MAT_COLORS[i % MAT_COLORS.length])} style={{ width: `${Math.min(100, m.percent)}%` }} />
            ))}
          </div>
        )}

        <Field label="Sizes (optional)" hint="Comma separated, e.g. 2Y, 3Y, 4Y. Leave empty for toys and gear.">
          {(id, d) => <input id={id} aria-describedby={d} className="ln-input" value={f.sizes} onChange={(e) => set("sizes", e.target.value)} maxLength={80} />}
        </Field>

        <label className={cn("flex items-start gap-3 rounded-3xl border p-4 text-sm transition-colors", f.hasSmallParts ? "border-sand-ink/30 bg-sand/60" : "border-line")}>
          <input type="checkbox" className="mt-0.5 size-4 accent-brand" checked={f.hasSmallParts} onChange={(e) => set("hasSmallParts", e.target.checked)} />
          <span>
            <b>Contains small parts</b> (choking hazard under 3), as stated by the manufacturer. Shoppers with younger children will see a warning, and the AI assistant won't suggest it for them.
          </span>
        </label>

        <fieldset className="flex flex-col gap-3">
          <legend className="ln-label">Colours & stock</legend>
          {f.colors.map((c, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-3xl bg-cream p-2.5" data-testid="color-row">
              <label className="relative flex size-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl bg-paper ring-1 ring-line" title={product ? "Photo" : "Upload a photo"}>
                {c.image ? <img src={c.image} alt="" width={48} height={48} decoding="async" className="size-full object-cover" /> : <ImagePlus className="size-5 text-brand" aria-hidden />}
                {!product && (
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="absolute inset-0 cursor-pointer opacity-0"
                    aria-label={`Photo for ${c.name || `colour ${i + 1}`}`}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        setColor(i, { image: await fileToDataUrl(file) });
                      } catch (err) {
                        notify(errorMessage(err), "error");
                      }
                    }}
                  />
                )}
              </label>
              <input type="color" value={c.hex} onChange={(e) => setColor(i, { hex: e.target.value })} aria-label={`Swatch colour ${i + 1}`} className="size-9 shrink-0 cursor-pointer rounded-full border-0 bg-transparent p-0" disabled={Boolean(c.id)} />
              <input className="ln-input min-w-[7rem] flex-1" value={c.name} onChange={(e) => setColor(i, { name: e.target.value })} maxLength={30} placeholder="Colour name" aria-label={`Colour ${i + 1} name`} disabled={Boolean(c.id)} />
              <input className="ln-input w-24" type="number" min="0" step="1" inputMode="numeric" value={c.stock} onChange={(e) => setColor(i, { stock: e.target.value })} aria-label={`Stock for ${c.name || `colour ${i + 1}`}`} />
              {!c.id && f.colors.length > 1 && (
                <button type="button" onClick={() => setF((s) => ({ ...s, colors: s.colors.filter((_, j) => j !== i) }))} aria-label={`Remove colour ${i + 1}`} className="inline-flex size-9 items-center justify-center rounded-full text-ink-soft hover:bg-danger-soft hover:text-danger">
                  <Trash2 className="size-4" aria-hidden />
                </button>
              )}
            </div>
          ))}
          {errors.colors && <p className="pl-1 text-xs font-semibold text-danger">{errors.colors}</p>}
          {!product && FEATURES.colourVariants && f.colors.length < 6 && (
            <Button variant="ghost" size="sm" className="self-start" icon={<Plus className="size-4" />} onClick={() => setF((s) => ({ ...s, colors: [...s.colors, { name: "", hex: "#D9EDF8", stock: "5" }] }))}>
              Add a colour
            </Button>
          )}
          {product && <p className="pl-1 text-xs text-ink-soft">Colour names and photos are fixed once published; you can update stock any time.</p>}
        </fieldset>
      </form>
    </Drawer>
  );
}
