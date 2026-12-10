import { NavLink, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { LogOut, Store } from "lucide-react";
import { useShortlist } from "@/context/ShortlistContext";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useUI } from "@/context/UIContext";
import { cn } from "@/utils/cn";
import { Drawer } from "../overlay/Overlay";
import { MAIN_NAV, NEST_NAV, ROLE_NAV, type NavItem } from "./navigation";

export function MenuDrawer() {
  const { menuOpen, setMenuOpen, notify } = useUI();
  const { user, logout } = useAuth();
  const { totals } = useCart();
  const { wishlist, compare } = useShortlist();
  const { pathname } = useLocation();
  const close = () => setMenuOpen(false);
  const counts: Record<string, number> = { "My cart": totals.itemCount, Wishlist: wishlist.length, Compare: compare.length };
  const extra = user && user.role !== "customer" ? ROLE_NAV[user.role] : null;

  const link = (item: NavItem, i: number) => {
    const active = item.match ? item.match(pathname) : pathname === item.to;
    const count = counts[item.label] ?? 0;
    return (
      <motion.div key={item.to + item.label} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.035 * i + 0.05, type: "spring", stiffness: 260, damping: 26 }}>
        <NavLink
          to={item.to}
          onClick={close}
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex items-center gap-3 rounded-full px-4 py-3 text-[15px] font-semibold transition-colors",
            active ? "bg-white text-brand" : "text-white hover:bg-white/10",
          )}
        >
          <item.icon className="relative size-[18px]" aria-hidden />
          <span className="relative">{item.label}</span>
          {count > 0 && <span className={cn("relative ml-auto rounded-full px-2 text-xs font-bold", active ? "bg-brand text-white" : "bg-white/20")}>{count}</span>}
        </NavLink>
      </motion.div>
    );
  };

  return (
    <Drawer
      open={menuOpen}
      onClose={close}
      side="left"
      tone="brand"
      label="Main menu"
      title={<span className="tracking-[0.25em]">LITTLE NEST</span>}
      className="max-w-[340px]"
    >
      <nav aria-label="Main" className="flex flex-col gap-1">
        {MAIN_NAV.map(link)}
      </nav>
      <p className="mb-1 mt-6 px-4 text-xs font-bold uppercase tracking-[0.2em] text-white/75">Your nest</p>
      <nav aria-label="Your nest" className="flex flex-col gap-1">
        {NEST_NAV.map((item, i) => link(item, i + MAIN_NAV.length))}
      </nav>
      {extra && (
        <>
          <p className="mb-1 mt-6 px-4 text-xs font-bold uppercase tracking-[0.2em] text-white/75">{extra.title}</p>
          <nav aria-label={extra.title} className="flex flex-col gap-1">
            {extra.items.filter((i) => i.to !== "/profile").map((item, i) => link(item, i + 11))}
          </nav>
        </>
      )}

      <div className="mt-6 rounded-3xl bg-white/10 p-4 text-sm">
        {user ? (
          <div className="flex flex-col gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-white/80">Signed in</p>
              <p className="mt-0.5 font-semibold">{user.name}</p>
              <p className="text-white/80">{user.email}</p>
            </div>
            {user.role === "seller" && (
              <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold">
                <Store className="size-3.5" aria-hidden /> Seller account{user.store ? ` · ${user.store.name}` : ""}
              </p>
            )}
            <button
              type="button"
              onClick={async () => {
                await logout();
                notify("You've been signed out", "info");
                close();
              }}
              className="inline-flex items-center gap-2 self-start rounded-full bg-white px-4 py-2 font-semibold text-brand"
            >
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </div>
        ) : (
          <p className="text-white/90">Sign in to track orders and save addresses.</p>
        )}
      </div>
    </Drawer>
  );
}
