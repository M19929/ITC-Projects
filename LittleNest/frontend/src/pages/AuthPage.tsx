import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { BarChart3, Eye, EyeOff, Heart, Lock, LogOut, Mail, Package, Phone, ShieldCheck, Sparkles, Store, User, UserRound, Zap } from "lucide-react";
import { paths } from "@/app/paths";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, Pill } from "@/components/ui/Primitives";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import { FEATURES, errorMessage, isApiError } from "@/services/api";
import type { UserRole } from "@/types";
import { cleanText, isPhone } from "@/utils/sanitize";
import { cn } from "@/utils/cn";

gsap.registerPlugin(useGSAP);

/** Where each role lands after signing in. */
const HOME_FOR: Record<UserRole, string> = { customer: paths.home, seller: paths.sellerStore, admin: paths.admin };

function Field({
  icon,
  error,
  children,
}: {
  icon: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div className={cn("flex items-center gap-2.5 rounded-full border bg-paper px-4 py-1 transition-colors focus-within:border-brand", error ? "border-danger" : "border-line")}>
        <span className="text-brand-sage">{icon}</span>
        {children}
      </div>
      {error && <p className="mt-1 pl-4 text-xs font-semibold text-danger">{error}</p>}
    </div>
  );
}

const inputCls = "h-11 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-soft/70";

function BrandPanel() {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-shape]", { scale: 0.3, opacity: 0, y: 60, duration: 1, ease: "back.out(1.6)", stagger: 0.12 });
        gsap.to("[data-shape]", { y: "+=14", rotation: "+=6", duration: 3.2, ease: "sine.inOut", yoyo: true, repeat: -1, stagger: { each: 0.4, from: "random" }, delay: 1 });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );
  return (
    <div ref={ref} className="relative isolate flex min-h-[280px] flex-col justify-end overflow-hidden bg-gradient-to-br from-blush via-[#F3E3EE] to-sky p-8 md:min-h-full md:p-10">
      <span data-shape className="absolute left-10 top-10 -z-10 size-24 rounded-full bg-butter shadow-[inset_-8px_-10px_18px_rgba(0,0,0,0.08)]" />
      <span data-shape className="absolute right-12 top-24 -z-10 size-16 rounded-2xl bg-coral shadow-[inset_-8px_-10px_18px_rgba(0,0,0,0.08)]" />
      <span data-shape className="absolute left-28 top-44 -z-10 size-20 rounded-full bg-brand-mist shadow-[inset_-8px_-10px_18px_rgba(0,0,0,0.08)]" />
      <span data-shape className="absolute bottom-40 right-20 -z-10 size-12 rotate-12 rounded-xl bg-[#C9B6E4] shadow-[inset_-6px_-8px_14px_rgba(0,0,0,0.08)]" />
      <p className="font-display text-3xl text-blush-ink sm:text-4xl">A calmer way to shop for kids</p>
      <div className="mt-5 flex flex-col gap-2">
        {[
          { t: "Verified local brands", i: Store },
          { t: "Clear age & material guidance", i: ShieldCheck },
          { t: "One checkout, many sellers", i: Package },
        ].map(({ t, i: Icon }) => (
          <span key={t} className="inline-flex w-fit items-center gap-2 rounded-full bg-paper/85 px-4 py-2 text-sm font-semibold text-brand">
            <Icon className="size-4" aria-hidden /> {t}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function AuthPage() {
  const { user, login, register, demoLogin, logout } = useAuth();
  const { notify } = useUI();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Return to the page that asked for sign-in. Only same-site paths: no "//host" or "https://…" (open redirect).
  const next = params.get("next");
  const safeNext = next && /^\/(?!\/)[\w\-./?=&%]*$/.test(next) ? next : null;
  const destination = (u: { role: UserRole; store?: { status?: string } }) =>
    safeNext ?? (u.role === "customer" && u.store?.status === "pending" ? paths.sellerStore : HOME_FOR[u.role]);
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [role, setRole] = useState<"customer" | "seller">("customer");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState<"form" | UserRole | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "", storeName: "", specialty: "" });
  const set = (k: keyof typeof f) => (e: ChangeEvent<HTMLInputElement>) => {
    setF({ ...f, [k]: e.target.value });
    setFieldErrors((fe) => ({ ...fe, [k]: "" }));
  };

  const validate = () => {
    const fe: Record<string, string> = {};
    if (mode === "register" && !f.name.trim()) fe.name = "Please enter your full name.";
    if (!/^\S+@\S+\.\S+$/.test(f.email)) fe.email = "Enter a valid email address.";
    if (f.password.length < 8) fe.password = "At least 8 characters.";
    else if (mode === "register" && f.password.length > 128) fe.password = "At most 128 characters.";
    if (mode === "register" && role === "seller" && !f.storeName.trim()) fe.storeName = "Please enter your store name.";
    if (mode === "register" && f.name.trim() && cleanText(f.name, 60) !== f.name.trim().replace(/\s+/g, " ")) fe.name = "Please use letters, not symbols like < or >.";
    if (mode === "register" && f.phone && !isPhone(f.phone)) fe.phone = "Enter a valid phone number.";
    setFieldErrors(fe);
    return Object.keys(fe).length === 0;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!validate()) return;
    setBusy("form");
    try {
      const u =
        mode === "signin"
          ? await login({ email: f.email, password: f.password, remember })
          : await register({ name: f.name, email: f.email, phone: f.phone, password: f.password, role, storeName: f.storeName, specialty: f.specialty });
      notify(mode === "signin" ? `Welcome back, ${u.name.split(" ")[0]}` : `Welcome to LittleNest, ${u.name.split(" ")[0]}`);
      navigate(destination(u));
    } catch (err) {
      setError(errorMessage(err));
      if (isApiError(err) && err.fieldErrors) setFieldErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, v[0]])));
    } finally {
      setBusy(null);
    }
  };

  const demo = async (role: UserRole) => {
    setBusy(role);
    setError(null);
    try {
      const u = await demoLogin(role);
      notify(`Signed in as ${u.name}`);
      navigate(HOME_FOR[role]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (user)
    return (
      <div className="ln-container max-w-2xl py-12">
        <Card className="flex flex-col gap-5 p-8">
          <div className="flex items-center gap-4">
            <span className="flex size-14 items-center justify-center rounded-full bg-brand text-xl font-bold text-white">{user.name.charAt(0).toUpperCase()}</span>
            <div>
              <h1 className="text-3xl">{user.name}</h1>
              <p className="text-sm text-ink-soft">
                {user.email} · {user.role === "seller" ? `Seller${user.store ? ` · ${user.store.name}` : ""}` : user.role === "admin" ? "Admin" : "Customer"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            {user.role === "seller" && (
              <ButtonLink to={paths.sellerStore} icon={<Store className="size-4" aria-hidden />}>
                Seller centre
              </ButtonLink>
            )}
            {user.role === "admin" && (
              <ButtonLink to={paths.admin} icon={<BarChart3 className="size-4" aria-hidden />}>
                Admin dashboard
              </ButtonLink>
            )}
            <ButtonLink to={paths.profile} variant={user.role === "customer" ? "primary" : "secondary"} icon={<UserRound className="size-4" aria-hidden />}>
              Profile & children
            </ButtonLink>
            <ButtonLink to={paths.orders} variant="secondary" icon={<Package className="size-4" aria-hidden />}>
              My orders
            </ButtonLink>
            <ButtonLink to={paths.wishlist} variant="secondary" icon={<Heart className="size-4" aria-hidden />}>
              Wishlist
            </ButtonLink>
            <Button
              variant="ghost"
              icon={<LogOut className="size-4" />}
              onClick={async () => {
                await logout();
                notify("You've been signed out", "info");
              }}
            >
              Sign out
            </Button>
          </div>
        </Card>
      </div>
    );

  return (
    <div className="ln-container py-8 sm:py-12">
      <div className="grid overflow-hidden rounded-4xl border border-line bg-brand-mist shadow-soft md:grid-cols-2">
        <BrandPanel />
        <div className="flex items-center p-4 sm:p-8 md:p-10">
          <form onSubmit={submit} noValidate className="flex w-full flex-col gap-4 rounded-4xl bg-paper p-6 shadow-lift sm:p-8">
            <h1 className="text-3xl">{mode === "signin" ? "Welcome back" : "Create your account"}</h1>
            <div className="flex gap-2" role="tablist" aria-label="Sign in or create account">
              <Pill role="tab" group="auth" active={mode === "signin"} onClick={() => (setMode("signin"), setError(null), setFieldErrors({}))}>
                Sign in
              </Pill>
              <Pill role="tab" group="auth" active={mode === "register"} onClick={() => (setMode("register"), setError(null), setFieldErrors({}))}>
                Create account
              </Pill>
            </div>

            {mode === "register" && (
              <Field icon={<User className="size-4" aria-hidden />} error={fieldErrors.name}>
                <input className={inputCls} placeholder="Full name" aria-label="Full name" autoComplete="name" maxLength={60} value={f.name} onChange={set("name")} />
              </Field>
            )}
            <Field icon={<Mail className="size-4" aria-hidden />} error={fieldErrors.email}>
              <input className={inputCls} type="email" placeholder="Email" aria-label="Email" autoComplete="email" maxLength={254} value={f.email} onChange={set("email")} />
            </Field>
            {mode === "register" && (
              <Field icon={<Phone className="size-4" aria-hidden />} error={fieldErrors.phone}>
                <input className={inputCls} type="tel" placeholder="Phone (optional)" aria-label="Phone" autoComplete="tel" maxLength={24} value={f.phone} onChange={set("phone")} />
              </Field>
            )}
            <Field icon={<Lock className="size-4" aria-hidden />} error={fieldErrors.password}>
              <input
                className={inputCls}
                type={show ? "text" : "password"}
                placeholder="Password"
                aria-label="Password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                value={f.password}
                onChange={set("password")}
              maxLength={200} />
              <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)} className="inline-flex size-8 items-center justify-center rounded-full text-ink-soft hover:bg-brand-mist">
                {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </button>
            </Field>

            {mode === "register" && (
              <>
                <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account type">
                  {(
                    [
                      ["customer", "Customer", User],
                      ["seller", "Seller", Store],
                    ] as const
                  ).map(([k, label, Icon]) => (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={role === k}
                      onClick={() => setRole(k)}
                      className={cn("rounded-3xl border-2 p-4 text-left text-sm font-bold transition-colors", role === k ? "border-brand bg-brand-mist" : "border-line hover:border-brand/40")}
                    >
                      <Icon className="size-5 text-brand" aria-hidden />
                      <span className="mt-1 block">{label}</span>
                    </button>
                  ))}
                </div>
                <AnimatePresence initial={false}>
                  {role === "seller" && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="flex flex-col gap-3 overflow-hidden">
                      <Field icon={<Store className="size-4" aria-hidden />} error={fieldErrors.storeName}>
                        <input className={inputCls} placeholder="Store name" aria-label="Store name" maxLength={60} value={f.storeName} onChange={set("storeName")} />
                      </Field>
                      <Field icon={<Sparkles className="size-4" aria-hidden />}>
                        <input className={inputCls} placeholder="Business specialty (optional)" aria-label="Business specialty" maxLength={80} value={f.specialty} onChange={set("specialty")} />
                      </Field>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}

            {mode === "signin" && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 accent-brand" />
                Remember me
              </label>
            )}
            {error && (
              <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-2.5 text-sm font-semibold text-danger">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" loading={busy === "form"} disabled={busy !== null}>
              {mode === "signin" ? "Sign in" : "Create account"}
            </Button>
            {FEATURES.demoLogin && (
            <div className="flex flex-col gap-2 rounded-3xl bg-cream p-3">
              <p className="px-1 text-xs font-bold uppercase tracking-[0.14em] text-ink-soft">Try a demo account</p>
              <Button variant="soft" icon={<Zap className="size-4" />} loading={busy === "customer"} disabled={busy !== null} onClick={() => demo("customer")}>
                Demo parent login
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" variant="secondary" icon={<Store className="size-3.5" />} loading={busy === "seller"} disabled={busy !== null} onClick={() => demo("seller")}>
                  Demo seller
                </Button>
                <Button size="sm" variant="secondary" icon={<ShieldCheck className="size-3.5" />} loading={busy === "admin"} disabled={busy !== null} onClick={() => demo("admin")}>
                  Demo admin
                </Button>
              </div>
            </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
