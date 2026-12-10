import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

export type ToastTone = "success" | "info" | "error";
export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

interface UIContextValue {
  cartOpen: boolean;
  menuOpen: boolean;
  searchOpen: boolean;
  quickViewId: string | null;
  toasts: Toast[];
  openCart: () => void;
  closeCart: () => void;
  setMenuOpen: (v: boolean) => void;
  setSearchOpen: (v: boolean) => void;
  openQuickView: (productId: string) => void;
  closeQuickView: () => void;
  notify: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: number) => void;
  closeAllOverlays: () => void;
}

const UIContext = createContext<UIContextValue | null>(null);

/** Overlay and notification state. Only one overlay (menu / cart / quick view) is open at a time. */
export function UIProvider({ children }: { children: ReactNode }) {
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickViewId, setQuickViewId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const notify = useCallback(
    (message: string, tone: ToastTone = "success") => {
      const id = nextId.current++;
      setToasts((t) => [...t.slice(-2), { id, message, tone }]);
      window.setTimeout(() => dismissToast(id), 2600);
    },
    [dismissToast],
  );

  const value = useMemo<UIContextValue>(
    () => ({
      cartOpen,
      menuOpen,
      searchOpen,
      quickViewId,
      toasts,
      openCart: () => {
        setMenu(false);
        setQuickViewId(null);
        setCartOpen(true);
      },
      closeCart: () => setCartOpen(false),
      setMenuOpen: (v) => {
        if (v) {
          setCartOpen(false);
          setQuickViewId(null);
        }
        setMenu(v);
      },
      setSearchOpen,
      openQuickView: (id) => {
        setCartOpen(false);
        setMenu(false);
        setQuickViewId(id);
      },
      closeQuickView: () => setQuickViewId(null),
      notify,
      dismissToast,
      closeAllOverlays: () => {
        setCartOpen(false);
        setMenu(false);
        setQuickViewId(null);
      },
    }),
    [cartOpen, menuOpen, searchOpen, quickViewId, toasts, notify, dismissToast],
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error("useUI must be used inside <UIProvider>");
  return ctx;
}
