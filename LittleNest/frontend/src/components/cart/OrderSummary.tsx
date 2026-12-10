import { FEATURES } from "@/services/api/config";
import { useState, type FormEvent, type ReactNode } from "react";
import { Tag, Truck, X } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { errorMessage } from "@/services/api";
import { money } from "@/utils/format";
import { Button } from "../ui/Button";
import { Card } from "../ui/Primitives";

function Row({ label, value, tone, testId }: { label: ReactNode; value: string; tone?: "muted" | "brand"; testId?: string }) {
  return (
    <div className={`flex justify-between gap-3 text-sm ${tone === "muted" ? "text-ink-soft" : tone === "brand" ? "font-semibold text-brand-ink" : ""}`}>
      <span className="inline-flex items-center gap-1.5">{label}</span>
      <span className="tabular-nums" data-testid={testId}>
        {value}
      </span>
    </div>
  );
}

export function PromoForm() {
  const { promo, applyPromo, clearPromo, promoNotice } = useCart();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return setError("Enter a promo code.");
    setBusy(true);
    setError(null);
    try {
      await applyPromo(code);
      setCode("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (promo)
    return (
      <div className="rounded-2xl bg-brand-mist px-3.5 py-2.5 text-sm text-brand-ink">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold" data-testid="applied-promo">
            <Tag className="size-4" aria-hidden />
            {promo.code}
          </span>
          <button type="button" onClick={clearPromo} aria-label={`Remove promo ${promo.code}`} className="inline-flex size-7 items-center justify-center rounded-full hover:bg-white/70">
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <p className="text-xs opacity-90">{promoNotice ?? promo.description}</p>
      </div>
    );

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor="promo" className="sr-only">
        Promo code
      </label>
      <div className="flex gap-2">
        <input
          id="promo"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setError(null);
          }}
          placeholder="Promo code"
          maxLength={20}
          autoComplete="off"
          className="ln-input uppercase placeholder:normal-case"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "promo-error" : undefined}
        />
        <Button type="submit" variant="secondary" size="sm" className="h-[42px]" loading={busy}>
          Apply
        </Button>
      </div>
      {error && (
        <p id="promo-error" role="alert" className="mt-1.5 text-xs font-semibold text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

export function OrderSummary({ cta, showPromo = true }: { cta?: ReactNode; showPromo?: boolean }) {
  const { totals, packages, promo } = useCart();
  return (
    <Card className="flex h-fit flex-col gap-3 lg:sticky lg:top-[calc(var(--ln-header-h)+1.5rem)]" data-testid="order-summary">
      <h2 className="text-2xl">Order summary</h2>
      <Row label={`Subtotal (${totals.itemCount} ${totals.itemCount === 1 ? "item" : "items"})`} value={money(totals.subtotal)} testId="summary-subtotal" />
      {packages.map((p) => (
        <Row
          key={p.sellerId}
          tone="muted"
          label={
            <>
              <Truck className="size-3.5" aria-hidden /> {p.sellerName}
            </>
          }
          value={p.shipping === 0 ? "Free" : money(p.shipping)}
        />
      ))}
      {totals.discount > 0 && <Row tone="brand" label={`Promo ${promo?.code}`} value={`−${money(totals.discount)}`} testId="summary-discount" />}
      {showPromo && FEATURES.promoCodes && <PromoForm />}
      <div className="flex items-baseline justify-between border-t border-line pt-3">
        <span className="text-lg font-bold">Total</span>
        <span className="text-2xl font-bold tabular-nums" data-testid="summary-total">
          {money(totals.total)}
        </span>
      </div>
      {cta}
    </Card>
  );
}
