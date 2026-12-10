import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Banknote, Check, CheckCircle2, CreditCard, Lock, MapPin, Package, Plus, ShoppingBag, Truck } from "lucide-react";
import { paths } from "@/app/paths";
import { OrderSummary } from "@/components/cart/OrderSummary";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { ProductImage } from "@/components/ui/ProductImage";
import { useCart } from "@/context/CartContext";
import { useAddresses } from "@/hooks/useCatalog";
import { addressesApi, errorMessage, isApiError, ordersApi } from "@/services/api";
import { events } from "@/services/events";
import type { Address, NewAddressInput, Order, PaymentMethod } from "@/types";
import { cn } from "@/utils/cn";
import { money } from "@/utils/format";

const STEPS = [
  { label: "Shipping", icon: MapPin },
  { label: "Payment", icon: CreditCard },
  { label: "Confirmation", icon: CheckCircle2 },
];

function Stepper({ step }: { step: number }) {
  return (
    <ol className="mb-8 flex items-center gap-2 sm:gap-3" aria-label="Checkout progress">
      {STEPS.map((s, i) => {
        const n = i + 1;
        const done = step > n;
        const current = step === n;
        return (
          <li key={s.label} className="flex flex-1 items-center gap-2 sm:gap-3 last:flex-none" aria-current={current ? "step" : undefined}>
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors duration-300",
                done || current ? "bg-brand text-white" : "border border-line bg-paper text-ink-soft",
              )}
            >
              {done ? <Check className="size-4" aria-hidden /> : n}
            </span>
            <span className={cn("hidden text-sm font-semibold sm:inline", current ? "text-ink" : "text-ink-soft")}>{s.label}</span>
            {i < STEPS.length - 1 && (
              <span className="relative h-0.5 flex-1 overflow-hidden rounded bg-line">
                <motion.span className="absolute inset-y-0 left-0 bg-brand" initial={false} animate={{ width: step > n ? "100%" : "0%" }} transition={{ duration: 0.5 }} />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function AddressForm({ onSaved, onCancel }: { onSaved: (a: Address) => void; onCancel: () => void }) {
  const [form, setForm] = useState<NewAddressInput>({ street: "", buildingNumber: "", apartmentNumber: "", city: "", postalCode: "" });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Limits match the Identity API (AddressRequest).
  const LIMITS: Record<keyof NewAddressInput, number> = { street: 150, buildingNumber: 20, apartmentNumber: 20, city: 100, postalCode: 20 };
  const field = (k: keyof NewAddressInput, label: string, props: Record<string, unknown> = {}) => (
    <label className="flex flex-col gap-1 text-sm font-semibold">
      {label}
      <input
        value={String(form[k] ?? "")}
        onChange={(e) => setForm({ ...form, [k]: e.target.value })}
        className={cn("ln-input font-normal", errors[k] && "border-danger")}
        aria-invalid={Boolean(errors[k])}
        maxLength={LIMITS[k]}
        {...props}
      />
    </label>
  );
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // Client-side checks first (the API validates again).
    const fe: Record<string, string[]> = {};
    if (!form.street.trim()) fe.street = ["Required"];
    if (!form.buildingNumber.trim()) fe.buildingNumber = ["Required"];
    if (!form.city.trim()) fe.city = ["Required"];
    const bad = (v?: string) => Boolean(v && /[<>]/.test(v));
    if ((Object.keys(form) as (keyof NewAddressInput)[]).some((k) => bad(form[k]))) fe.street = ["Invalid characters"];
    if (form.postalCode?.trim() && !/^[A-Za-z0-9 -]{3,20}$/.test(form.postalCode.trim())) fe.postalCode = ["Invalid postal code"];
    if (Object.keys(fe).length) {
      setErrors(fe);
      setError(fe.postalCode && Object.keys(fe).length === 1 ? "Please enter a valid postal code." : "Please fill in the street, building number and city.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSaved(await addressesApi.create(form));
    } catch (err) {
      setError(errorMessage(err));
      if (isApiError(err)) setErrors(err.fieldErrors ?? {});
    } finally {
      setBusy(false);
    }
  };
  return (
    <motion.form
      onSubmit={submit}
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className="overflow-hidden"
      noValidate
    >
      <div className="mt-4 grid gap-3 rounded-3xl border border-line bg-cream p-4 sm:grid-cols-2">
        {field("street", "Street", { autoComplete: "address-line1", placeholder: "e.g. 26th of July St" })}
        {field("buildingNumber", "Building number", { inputMode: "numeric" })}
        {field("apartmentNumber", "Apartment (optional)", { autoComplete: "address-line2" })}
        {field("city", "City", { autoComplete: "address-level2" })}
        {field("postalCode", "Postal code (optional)", { autoComplete: "postal-code", inputMode: "numeric" })}
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger sm:col-span-2">
            {error}
          </p>
        )}
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" loading={busy}>
            Save address
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </motion.form>
  );
}

const formatCard = (v: string) =>
  v
    .replace(/\D/g, "")
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, "$1 ");
const formatExpiry = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};
function cardErrors(card: { number: string; expiry: string; cvc: string; name: string }) {
  const e: Record<string, string> = {};
  if (card.name.trim().length < 2) e.name = "Enter the name on the card.";
  if (card.number.replace(/\s/g, "").length < 15) e.number = "Enter a valid card number.";
  const [mm, yy] = card.expiry.split("/").map(Number);
  const now = new Date();
  const expired = yy !== undefined && (2000 + yy < now.getFullYear() || (2000 + yy === now.getFullYear() && mm < now.getMonth() + 1));
  if (!mm || mm < 1 || mm > 12 || !yy || card.expiry.length < 5 || expired) e.expiry = "Enter a valid future date (MM/YY).";
  if (!/^\d{3,4}$/.test(card.cvc)) e.cvc = "3–4 digits.";
  return e;
}

function Confirmation({ order }: { order: Order }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 22 }}>
      <Card className="mx-auto max-w-3xl px-6 py-12 text-center sm:px-10" data-testid="order-confirmation">
        <motion.div initial={{ rotate: -90, scale: 0 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 220, damping: 16, delay: 0.15 }} className="mx-auto inline-flex">
          <CheckCircle2 className="size-16 text-brand" aria-hidden />
        </motion.div>
        <h2 className="mt-4 text-4xl">Thank you, your order is placed!</h2>
        <p className="mt-2 text-ink-soft">
          Order <b className="text-ink" data-testid="order-number">{order.number}</b> was split into {order.sellerOrders.length} {order.sellerOrders.length === 1 ? "shipment" : "shipments"}, one per seller. Total paid {money(order.total)}.
        </p>
        <ul className="mx-auto mt-8 grid max-w-xl gap-3 text-left">
          {order.sellerOrders.map((so, i) => (
            <li key={so.id} className="flex items-center gap-3 rounded-3xl border border-line bg-cream p-3">
              <ProductImage src={so.items[0]?.image} alt="" className="size-14 rounded-2xl" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">
                  Package {i + 1} · {so.sellerName}
                </p>
                <p className="text-xs text-ink-soft">
                  {so.items.reduce((n, it) => n + it.quantity, 0)} items · {money(so.subtotal + so.shipping)}
                </p>
              </div>
              <Package className="size-5 text-brand" aria-hidden />
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink to={paths.orders} icon={<Truck className="size-4" aria-hidden />}>
            Track my order
          </ButtonLink>
          <ButtonLink to={paths.shop} variant="secondary">
            Keep shopping
          </ButtonLink>
        </div>
      </Card>
    </motion.div>
  );
}

export default function CheckoutPage() {
  const { lines, items, totals, promo, clear, isHydrating } = useCart();
  const addresses = useAddresses();
  const [step, setStep] = useState(1);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [payment, setPayment] = useState<PaymentMethod>("cod");
  const [card, setCard] = useState({ name: "", number: "", expiry: "", cvc: "" });
  const [touched, setTouched] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!addressId && addresses.data?.length) setAddressId((addresses.data.find((a) => a.isDefault) ?? addresses.data[0]).id);
  }, [addresses.data, addressId]);

  const errs = payment === "card" ? cardErrors(card) : {};
  const canPay = Object.keys(errs).length === 0;

  const place = async () => {
    setTouched(true);
    if (!canPay || !addressId) return;
    setPlacing(true);
    setPlaceError(null);
    try {
      const created = await ordersApi.create({
        addressId,
        paymentMethod: payment,
        promoCode: promo?.code,
        items: lines.map((l) => ({ productId: l.productId, colorId: l.colorId, size: l.size, quantity: l.quantity })),
        cardLast4: payment === "card" ? card.number.replace(/\s/g, "").slice(-4) : undefined,
      });
      setOrder(created);
      events.emit("order:placed", { orderId: created.id, total: created.total, sellers: created.sellerOrders.length });
      setStep(3);
      clear();
    } catch (err) {
      setPlaceError(errorMessage(err));
    } finally {
      setPlacing(false);
    }
  };

  if (order)
    return (
      <div className="ln-container py-8 sm:py-10">
        <Stepper step={3} />
        <Confirmation order={order} />
      </div>
    );

  if (!lines.length)
    return (
      <div className="ln-container py-8 sm:py-10">
        <h1 className="mb-6 text-4xl sm:text-5xl">Checkout</h1>
        {isHydrating && items.length ? (
          <Skeleton className="h-64" />
        ) : (
          <EmptyState icon={<ShoppingBag className="size-7" />} title="Nothing to check out" body="Your cart is empty." action={<ButtonLink to={paths.shop}>Browse the shop</ButtonLink>} />
        )}
      </div>
    );

  const inputCls = (k: string) => cn("ln-input", touched && errs[k] && "border-danger");

  return (
    <div className="ln-container py-8 sm:py-10">
      <h1 className="mb-6 text-4xl sm:text-5xl">Checkout</h1>
      <Stepper step={step} />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex gap-3 rounded-3xl bg-butter p-4 text-sm text-butter-ink">
            <Package className="size-5 shrink-0" aria-hidden />
            <span>Items from different sellers ship as separate, trackable packages. You pay once.</span>
          </div>

          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.div key="ship" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }}>
                <Card>
                  <h2 className="mb-4 text-2xl">Delivery address</h2>
                  {addresses.error ? (
                    <ErrorState message={addresses.error} onRetry={addresses.reload} />
                  ) : !addresses.data ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Skeleton className="h-28" />
                      <Skeleton className="h-28" />
                    </div>
                  ) : (
                    <div role="radiogroup" aria-label="Delivery address" className="grid gap-3 sm:grid-cols-2">
                      {addresses.data.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          role="radio"
                          aria-checked={addressId === a.id}
                          onClick={() => setAddressId(a.id)}
                          className={cn(
                            "rounded-3xl border-2 p-4 text-left transition-colors duration-200",
                            addressId === a.id ? "border-brand bg-brand-mist" : "border-line bg-paper hover:border-brand/40",
                          )}
                        >
                          <span className="flex items-center justify-between">
                            <MapPin className="size-4 text-brand" aria-hidden />
                            {addressId === a.id && <Check className="size-4 text-brand" aria-hidden />}
                          </span>
                          <p className="mt-1.5 font-bold">{a.label}</p>
                          <p className="text-sm text-ink-soft">
                            {a.line1}, {a.city}
                          </p>
                          <p className="text-xs text-ink-soft">
                            {a.recipient}{a.phone ? ` · ${a.phone}` : ""}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                  <AnimatePresence>
                    {adding && (
                      <AddressForm
                        onCancel={() => setAdding(false)}
                        onSaved={(a) => {
                          addresses.setData((prev) => [...(prev ?? []), a]);
                          setAddressId(a.id);
                          setAdding(false);
                        }}
                      />
                    )}
                  </AnimatePresence>
                  {!adding && (
                    <Button variant="secondary" className="mt-4" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
                      Add new address
                    </Button>
                  )}
                  <div className="mt-6 flex justify-end border-t border-line pt-5">
                    <Button disabled={!addressId} onClick={() => setStep(2)} data-testid="to-payment">
                      Continue to payment <ArrowRight className="size-4" aria-hidden />
                    </Button>
                  </div>
                </Card>
              </motion.div>
            ) : (
              <motion.div key="pay" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
                <Card>
                  <h2 className="mb-4 text-2xl">Payment method</h2>
                  <div role="radiogroup" aria-label="Payment method" className="grid gap-3 sm:grid-cols-2">
                    {(
                      [
                        ["cod", "Cash on delivery", "Pay each courier when packages arrive", Banknote],
                        ["card", "Credit / debit card", "Visa, Mastercard, Meeza", CreditCard],
                      ] as const
                    ).map(([k, label, hint, Icon]) => (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        aria-checked={payment === k}
                        onClick={() => setPayment(k)}
                        className={cn("rounded-3xl border-2 p-4 text-left transition-colors duration-200", payment === k ? "border-brand bg-brand-mist" : "border-line bg-paper hover:border-brand/40")}
                      >
                        <Icon className="size-5 text-brand" aria-hidden />
                        <p className="mt-1.5 font-bold">{label}</p>
                        <p className="text-xs text-ink-soft">{hint}</p>
                      </button>
                    ))}
                  </div>

                  <AnimatePresence initial={false}>
                    {payment === "card" && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                        <div className="mt-5 grid gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
                          <div className="flex aspect-[1.586] flex-col justify-between rounded-3xl bg-gradient-to-br from-brand-sage to-brand p-5 text-white shadow-lift" aria-hidden>
                            <CreditCard className="size-6" />
                            <div>
                              <p className="font-mono text-lg tracking-widest">{card.number || "•••• •••• •••• ••••"}</p>
                              <div className="mt-2 flex justify-between text-xs uppercase opacity-90">
                                <span className="truncate">{card.name || "Name on card"}</span>
                                <span>{card.expiry || "MM/YY"}</span>
                              </div>
                            </div>
                          </div>
                          <div className="grid gap-3">
                            <input className={inputCls("name")} placeholder="Name on card" autoComplete="cc-name" aria-label="Name on card" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} />
                            <input
                              className={inputCls("number")}
                              placeholder="Card number"
                              inputMode="numeric"
                              autoComplete="cc-number"
                              aria-label="Card number"
                              value={card.number}
                              onChange={(e) => setCard({ ...card, number: formatCard(e.target.value) })}
                            />
                            <div className="grid grid-cols-2 gap-3">
                              <input className={inputCls("expiry")} placeholder="MM/YY" inputMode="numeric" autoComplete="cc-exp" aria-label="Expiry date" value={card.expiry} onChange={(e) => setCard({ ...card, expiry: formatExpiry(e.target.value) })} />
                              <input
                                className={inputCls("cvc")}
                                placeholder="CVC"
                                inputMode="numeric"
                                autoComplete="cc-csc"
                                aria-label="Security code"
                                value={card.cvc}
                                onChange={(e) => setCard({ ...card, cvc: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                              />
                            </div>
                            {touched && !canPay && (
                              <ul role="alert" className="text-xs font-semibold text-danger">
                                {Object.values(errs).map((m) => (
                                  <li key={m}>{m}</li>
                                ))}
                              </ul>
                            )}
                            <p className="inline-flex items-center gap-1.5 text-xs text-ink-soft">
                              <Lock className="size-3.5" aria-hidden /> Card details are tokenised by the payment provider and never stored.
                            </p>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {placeError && (
                    <p role="alert" className="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
                      {placeError}
                    </p>
                  )}
                  <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-line pt-5">
                    <Button variant="ghost" onClick={() => setStep(1)} icon={<ArrowLeft className="size-4" />}>
                      Back
                    </Button>
                    <Button onClick={place} loading={placing} icon={<Lock className="size-4" />} data-testid="place-order">
                      Place order · {money(totals.total)}
                    </Button>
                  </div>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <OrderSummary />
      </div>
    </div>
  );
}
