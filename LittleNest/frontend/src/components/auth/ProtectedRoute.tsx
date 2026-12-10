import { useState, type FormEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Clock, LogIn, ShieldCheck, Store, UserRound, Zap } from "lucide-react";
import { paths } from "@/app/paths";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Primitives";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import { FEATURES, errorMessage, sellerApi } from "@/services/api";
import { cleanText } from "@/utils/sanitize";
import type { UserRole } from "@/types";

const AREA: Record<UserRole, string> = { customer: "your family profile", seller: "the seller centre", admin: "the admin dashboard" };
const DEMO_LABEL: Record<UserRole, string> = { customer: "demo parent", seller: "demo seller", admin: "demo admin" };

/**
 * Route guard for account, seller and admin pages (used in app/router.tsx).
 * Signed-out visitors and the wrong role get a friendly way in instead of the page;
 * public storefront routes are never wrapped. The API enforces the same rules
 * server-side (401/403), so this is UX, not the security boundary.
 */
export function ProtectedRoute({ role, area, children }: { role?: UserRole; area?: string; children: ReactNode }) {
  const { user, demoLogin, refreshSession } = useAuth();
  const { notify } = useUI();
  const { pathname, search } = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (user && (!role || user.role === role)) return <>{children}</>;

  const target: UserRole = role ?? "customer";
  const wrongRole = Boolean(user);
  const signInHref = `${paths.account}?next=${encodeURIComponent(pathname + search)}`;
  const demo = async () => {
    setBusy(true);
    setError(null);
    try {
      const u = await demoLogin(target);
      notify(`Signed in as ${u.name}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  // A signed-in customer on a seller page: apply for a store, or see the application status.
  if (user && target === "seller" && user.role === "customer")
    return <SellerOnboarding status={user.store?.status} storeName={user.store?.name} onApproved={refreshSession} />;

  return (
    <div className="ln-container max-w-2xl py-14">
      <Card className="flex flex-col items-center gap-4 px-6 py-12 text-center" data-testid="role-gate">
        <span className="flex size-16 items-center justify-center rounded-full bg-brand-mist text-brand-ink">
          {target === "seller" ? <Store className="size-7" aria-hidden /> : target === "admin" ? <ShieldCheck className="size-7" aria-hidden /> : <UserRound className="size-7" aria-hidden />}
        </span>
        <h1 className="text-3xl">{wrongRole ? `This area is for ${target} accounts` : `Sign in to open ${area ?? AREA[target]}`}</h1>
        <p className="max-w-md text-sm text-ink-soft">
          {wrongRole
            ? FEATURES.demoLogin
              ? `You're signed in as ${user!.name} (${user!.role}). Switch to the ${DEMO_LABEL[target]} account to look around.`
              : `You're signed in as ${user!.name} (${user!.role}). Sign in with a ${target} account to continue.`
            : target === "customer"
              ? "Add your children once and LittleNest tailors age guidance, AI picks and comparisons to them."
              : FEATURES.demoLogin
                ? `Use your ${target} account, or try the ${DEMO_LABEL[target]} account.`
                : `Sign in with your ${target} account.`}
        </p>
        {error && (
          <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-2 text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {FEATURES.demoLogin && (
            <Button icon={<Zap className="size-4" />} loading={busy} onClick={demo}>
              {wrongRole ? `Switch to ${DEMO_LABEL[target]}` : `Continue as ${DEMO_LABEL[target]}`}
            </Button>
          )}
          {!wrongRole && (
            <ButtonLink to={signInHref} variant={FEATURES.demoLogin ? "secondary" : "primary"} icon={<LogIn className="size-4" aria-hidden />}>
              Sign in
            </ButtonLink>
          )}
        </div>
      </Card>
    </div>
  );
}

/** "Become a seller": apply for a store (Identity: POST /seller/application), then wait for an admin. */
function SellerOnboarding({ status, storeName, onApproved }: { status?: string; storeName?: string; onApproved: () => Promise<unknown> }) {
  const { notify } = useUI();
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState<string | undefined>(status);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = cleanText(name, 150);
    if (clean.length < 2 || /[<>]/.test(name)) return setError("Please enter your store name (letters, no < or >).");
    setBusy(true);
    setError(null);
    try {
      const s = await sellerApi.apply({ name: clean, location: "", about });
      setApplied(s.status);
      notify(s.status === "approved" ? "Your store is approved" : "Application sent. We'll review it shortly.");
      if (s.status === "approved") await onApproved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setBusy(true);
    try {
      const u = (await onApproved()) as { role?: string } | undefined;
      notify(u?.role === "seller" ? "Your store is approved. Welcome to the seller centre!" : "Still waiting for approval.", u?.role === "seller" ? "success" : "info");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ln-container max-w-2xl py-14">
      <Card className="flex flex-col gap-4 px-6 py-10" data-testid="seller-onboarding">
        <span className="flex size-16 items-center justify-center self-center rounded-full bg-sky text-sky-ink">
          {applied === "pending" ? <Clock className="size-7" aria-hidden /> : <Store className="size-7" aria-hidden />}
        </span>
        {applied === "pending" ? (
          <>
            <h1 className="text-center text-3xl">Your store is awaiting approval</h1>
            <p className="text-center text-sm text-ink-soft">
              {storeName ? `"${storeName}" was` : "Your application was"} sent to the LittleNest team. Once an admin approves it, the seller centre opens here.
            </p>
            <Button className="self-center" loading={busy} onClick={check}>
              Check status
            </Button>
          </>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <h1 className="text-center text-3xl">{applied === "rejected" ? "Apply again to sell on LittleNest" : "Sell on LittleNest"}</h1>
            <p className="text-center text-sm text-ink-soft">Tell us about your store. An admin reviews every application before products go live.</p>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Store name
              <input className="ln-input font-normal" value={name} onChange={(e) => setName(e.target.value)} maxLength={150} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              About your store (optional)
              <textarea className="w-full rounded-3xl border border-line bg-paper px-4 py-2.5 text-sm font-normal outline-none focus:border-brand" rows={3} value={about} onChange={(e) => setAbout(e.target.value)} maxLength={500} />
            </label>
            {error && (
              <p role="alert" className="text-sm font-semibold text-danger">
                {error}
              </p>
            )}
            <Button type="submit" loading={busy} className="self-start">
              Apply to sell
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
