import { useRef, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { ShieldCheck, Store, UserRound } from "lucide-react";
import { ROLE_NAV } from "@/components/layout/navigation";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { Badge, Card } from "@/components/ui/Primitives";
import { useAuth } from "@/context/AuthContext";
import type { UserRole } from "@/types";
import { cn } from "@/utils/cn";

gsap.registerPlugin(useGSAP);

const ROLE_BADGE: Record<UserRole, { label: string; tone: "brand" | "sky" | "butter"; icon: typeof Store }> = {
  customer: { label: "Parent", tone: "brand", icon: UserRound },
  seller: { label: "Seller", tone: "sky", icon: Store },
  admin: { label: "Admin", tone: "butter", icon: ShieldCheck },
};

/** Account / seller / admin layout: sidebar on desktop, scrollable tabs on mobile. Same tokens as the storefront. */
export function DashboardShell({ eyebrow, title, actions, children }: { eyebrow: string; title: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  const nav = ROLE_NAV[user?.role ?? "customer"];
  const badge = ROLE_BADGE[user?.role ?? "customer"];

  // Cards rise in once per page (GSAP; skipped with reduced motion). Content is visible without JS animation.
  useGSAP(
    () => {
      const cards = ref.current?.querySelectorAll("[data-dash-card]");
      if (!cards?.length) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(cards, { y: 18, opacity: 0, duration: 0.55, ease: "power3.out", stagger: 0.06, clearProps: "transform,opacity" });
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: [pathname] },
  );

  const isActive = (to: string, match?: (p: string) => boolean) => (match ? match(pathname) : pathname === to);

  return (
    <div className="ln-container py-8 sm:py-10">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-8">
        <aside className="min-w-0 lg:sticky lg:top-[calc(var(--ln-header-h)+1.5rem)] lg:self-start">
          <Card className="hidden flex-col gap-4 p-4 lg:flex">
            <div className="flex items-center gap-3 px-1">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand font-display text-lg text-white">{user?.name.charAt(0).toUpperCase()}</span>
              <div className="min-w-0">
                <p className="truncate font-bold">{user?.name}</p>
                <Badge tone={badge.tone} icon={<badge.icon className="size-3" aria-hidden />}>
                  {user?.role === "seller" && user.store ? user.store.name : badge.label}
                </Badge>
              </div>
            </div>
            <nav aria-label={nav.title} className="flex flex-col gap-1">
              <p className="px-3 pb-1 text-xs font-bold uppercase tracking-[0.2em] text-brand">{nav.title}</p>
              {nav.items.map((item) => {
                const active = isActive(item.to, item.match);
                return (
                  <NavLink key={item.to} to={item.to} aria-current={active ? "page" : undefined} className={cn("relative isolate flex items-center gap-3 rounded-full px-3 py-2.5 text-sm font-semibold transition-colors", active ? "text-white" : "text-ink hover:bg-brand-mist")}>
                    {active && <motion.span layoutId="dash-nav" className="absolute inset-0 -z-10 rounded-full bg-brand" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                    <item.icon className="size-[18px]" aria-hidden />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
          </Card>
          <nav aria-label={`${nav.title} sections`} className="ln-scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
            {nav.items.map((item) => {
              const active = isActive(item.to, item.match);
              return (
                <NavLink key={item.to} to={item.to} aria-current={active ? "page" : undefined} className={cn("inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold", active ? "border-brand bg-brand text-white" : "border-line bg-paper text-ink")}>
                  <item.icon className="size-4" aria-hidden />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>
        </aside>

        <div ref={ref} className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.2em] text-brand">{eyebrow}</p>
              <h1 className="text-4xl sm:text-5xl">{title}</h1>
            </div>
            {actions}
          </div>
          <ErrorBoundary name="This section" resetKeys={[pathname]}>
            {children}
          </ErrorBoundary>
        </div>
      </div>
    </div>
  );
}
