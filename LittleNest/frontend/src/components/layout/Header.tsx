import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Heart, Search, ShoppingBag, User, X } from "lucide-react";
import { paths, shopWith } from "@/app/paths";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useShortlist } from "@/context/ShortlistContext";
import { useUI } from "@/context/UIContext";
import { IconButton } from "../ui/Button";

function Burger({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Open menu"
      onClick={onClick}
      className="group inline-flex size-11 flex-col items-start justify-center gap-[5px] rounded-full pl-3 text-brand transition-colors hover:bg-brand-mist"
    >
      <span className="block h-0.5 w-6 rounded bg-current" />
      <span className="block h-0.5 w-[17px] rounded bg-current transition-[width] duration-300 ease-soft group-hover:w-6" />
      <span className="block h-0.5 w-[11px] rounded bg-current transition-[width] duration-300 ease-soft group-hover:w-6" />
    </button>
  );
}

function SearchBar({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const [value, setValue] = useState(pathname === paths.shop ? params.get("q") ?? "" : "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  // Live search: update the shop results as the user types (debounced).
  useEffect(() => {
    const t = window.setTimeout(() => {
      const current = pathname === paths.shop ? params.get("q") ?? "" : "";
      if (value.trim() === current.trim() || (!value.trim() && pathname !== paths.shop)) return;
      const next = new URLSearchParams(pathname === paths.shop ? params : undefined);
      if (value.trim()) next.set("q", value.trim());
      else next.delete("q");
      navigate(`${paths.shop}${next.toString() ? `?${next}` : ""}`, { replace: pathname === paths.shop });
    }, 300);
    return () => window.clearTimeout(t);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e: FormEvent) => {
    e.preventDefault();
    navigate(shopWith({ q: value.trim() || undefined }));
  };

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden"
    >
      <form role="search" onSubmit={submit} className="ln-container pb-3">
        <div className="flex items-center gap-2 rounded-full border border-line bg-paper px-4 py-1.5 shadow-soft focus-within:border-brand">
          <Search className="size-4 shrink-0 text-brand" aria-hidden />
          <label htmlFor="site-search" className="sr-only">
            Search products
          </label>
          <input
            id="site-search"
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && onClose()}
            placeholder="Search products, sellers, colors…"
            maxLength={80}
            className="h-9 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-soft/70"
            autoComplete="off"
            enterKeyHint="search"
          />
          {value && (
            <button type="button" aria-label="Clear search" onClick={() => setValue("")} className="inline-flex size-8 items-center justify-center rounded-full text-ink-soft hover:bg-brand-mist">
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </form>
    </motion.div>
  );
}

export function Header() {
  const { setMenuOpen, searchOpen, setSearchOpen, openCart } = useUI();
  const { totals } = useCart();
  const { user } = useAuth();
  const { wishlist } = useShortlist();
  const count = totals.itemCount;

  return (
    <header className="sticky top-0 z-header border-b border-line bg-paper">
      <div className="ln-container grid h-[calc(var(--ln-header-h)-1px)] grid-cols-[1fr_auto_1fr] items-center">
        <div className="flex items-center gap-0.5">
          <Burger onClick={() => setMenuOpen(true)} />
          <IconButton label={searchOpen ? "Close search" : "Search"} aria-expanded={searchOpen} onClick={() => setSearchOpen(!searchOpen)}>
            {searchOpen ? <X className="size-5" aria-hidden /> : <Search className="size-5" aria-hidden />}
          </IconButton>
        </div>

        <Link to={paths.home} className="justify-self-center whitespace-nowrap rounded-xl px-2 font-display text-[17px] tracking-[0.28em] text-navy sm:text-2xl" aria-label="LittleNest home">
          LITTLE NEST<sup className="ml-0.5 align-super text-[9px] tracking-normal">®</sup>
        </Link>

        <div className="flex items-center justify-end gap-0.5">
          <Link
            to={paths.wishlist}
            aria-label={`Wishlist, ${wishlist.length} ${wishlist.length === 1 ? "item" : "items"}`}
            className="relative hidden size-11 items-center justify-center rounded-full text-brand transition-colors hover:bg-brand-mist sm:inline-flex"
          >
            <Heart className="size-5" aria-hidden />
            <AnimatePresence>
              {wishlist.length > 0 && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  transition={{ type: "spring", stiffness: 500, damping: 18 }}
                  className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-blush px-1 text-[11px] font-bold text-blush-ink"
                  data-testid="wishlist-count"
                >
                  {/* Pops on every change without duplicating the badge. */}
                  <motion.span key={wishlist.length} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }}>
                    {wishlist.length}
                  </motion.span>
                </motion.span>
              )}
            </AnimatePresence>
          </Link>
          <Link
            to={paths.account}
            aria-label={user ? `Account: ${user.name}` : "Sign in"}
            className="relative inline-flex size-11 items-center justify-center rounded-full text-brand transition-colors hover:bg-brand-mist"
          >
            <User className="size-5" aria-hidden />
            {user && <span className="absolute right-2 top-2 size-2.5 rounded-full border-2 border-paper bg-brand" aria-hidden />}
          </Link>
          <IconButton label={`Open cart, ${count} ${count === 1 ? "item" : "items"}`} onClick={openCart} data-testid="open-cart">
            <ShoppingBag className="size-5" aria-hidden />
            <AnimatePresence>
              {count > 0 && (
                <motion.span
                  key={count}
                  initial={{ scale: 0.4 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  transition={{ type: "spring", stiffness: 500, damping: 14 }}
                  className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-coral px-1 text-[11px] font-bold text-ink"
                  data-testid="cart-count"
                >
                  {count}
                </motion.span>
              )}
            </AnimatePresence>
          </IconButton>
        </div>
      </div>
      <AnimatePresence>{searchOpen && <SearchBar onClose={() => setSearchOpen(false)} />}</AnimatePresence>
    </header>
  );
}
