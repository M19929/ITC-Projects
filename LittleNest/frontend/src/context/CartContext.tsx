import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { productsApi, promosApi } from "@/services/api";
import { events } from "@/services/events";
import type { CartItem, CartLine, CartTotals, Product, Promo, SellerPackage } from "@/types";
import { buildLines, computeTotals, groupBySeller, lineKey, promoProblem } from "@/utils/cart";
import { storage } from "@/utils/storage";

interface CartContextValue {
  items: CartItem[];
  lines: CartLine[];
  packages: SellerPackage[];
  totals: CartTotals;
  promo: Promo | null;
  promoNotice: string | null;
  isHydrating: boolean;
  add: (product: Product, colorId: string, size: string, quantity?: number) => void;
  setQuantity: (key: string, quantity: number) => void;
  removeLine: (key: string) => void;
  clear: () => void;
  applyPromo: (code: string) => Promise<Promo>;
  clearPromo: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);
const ITEMS_KEY = "cart:items";
const PROMO_KEY = "cart:promo";
const MAX_QTY = 20;

/**
 * Cart state. Items persist locally (productId + colorId + size + quantity);
 * products are hydrated through the API so prices always come from the server.
 * To sync with a server cart later, mirror `items` to PUT /me/cart in an effect here.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => storage.get<CartItem[]>(ITEMS_KEY, []));
  const [promo, setPromo] = useState<Promo | null>(() => storage.get<Promo | null>(PROMO_KEY, null));
  const [products, setProducts] = useState<Map<string, Product>>(new Map());
  const [isHydrating, setHydrating] = useState(false);

  useEffect(() => storage.set(ITEMS_KEY, items), [items]);
  useEffect(() => storage.set(PROMO_KEY, promo), [promo]);

  // Fetch any product we don't have yet (e.g. cart restored from storage).
  const missing = useMemo(() => [...new Set(items.map((i) => i.productId))].filter((id) => !products.has(id)), [items, products]);
  useEffect(() => {
    if (!missing.length) return;
    let live = true;
    setHydrating(true);
    productsApi
      .byIds(missing)
      .then((list) => {
        if (!live) return;
        setProducts((prev) => {
          const next = new Map(prev);
          list.forEach((p) => next.set(p.id, p));
          return next;
        });
        // Drop items whose product no longer exists.
        const found = new Set(list.map((p) => p.id));
        setItems((cur) => cur.filter((i) => !missing.includes(i.productId) || found.has(i.productId)));
      })
      .catch(() => undefined)
      .finally(() => live && setHydrating(false));
    return () => {
      live = false;
    };
  }, [missing]);

  const lines = useMemo(() => buildLines(items, products), [items, products]);
  const packages = useMemo(() => groupBySeller(lines, promo), [lines, promo]);
  const totals = useMemo(() => computeTotals(packages, promo), [packages, promo]);
  const promoNotice = promo ? promoProblem(promo, totals.subtotal) : null;

  const add = useCallback((product: Product, colorId: string, size: string, quantity = 1) => {
    setProducts((prev) => (prev.has(product.id) ? prev : new Map(prev).set(product.id, product)));
    const stock = product.colors.find((c) => c.id === colorId)?.stock ?? MAX_QTY;
    setItems((cur) => {
      const key = lineKey({ productId: product.id, colorId, size });
      const existing = cur.find((i) => lineKey(i) === key);
      if (existing)
        return cur.map((i) => (lineKey(i) === key ? { ...i, quantity: Math.min(stock, MAX_QTY, i.quantity + quantity) } : i));
      return [...cur, { productId: product.id, colorId, size, quantity: Math.min(stock, MAX_QTY, quantity) }];
    });
    events.emit("cart:add", { productId: product.id, colorId, quantity });
  }, []);

  const setQuantity = useCallback(
    (key: string, quantity: number) =>
      setItems((cur) =>
        cur.map((i) => {
          if (lineKey(i) !== key) return i;
          const stock = products.get(i.productId)?.colors.find((c) => c.id === i.colorId)?.stock ?? MAX_QTY;
          return { ...i, quantity: Math.max(1, Math.min(stock, MAX_QTY, quantity)) };
        }),
      ),
    [products],
  );

  const removeLine = useCallback((key: string) => {
    setItems((cur) => cur.filter((i) => lineKey(i) !== key));
    events.emit("cart:remove", { key });
  }, []);
  const clear = useCallback(() => {
    setItems([]);
    setPromo(null);
  }, []);

  const applyPromo = useCallback(
    async (code: string) => {
      const p = await promosApi.validate(code, totals.subtotal);
      setPromo(p);
      return p;
    },
    [totals.subtotal],
  );

  const value = useMemo<CartContextValue>(
    () => ({ items, lines, packages, totals, promo, promoNotice, isHydrating, add, setQuantity, removeLine, clear, applyPromo, clearPromo: () => setPromo(null) }),
    [items, lines, packages, totals, promo, promoNotice, isHydrating, add, setQuantity, removeLine, clear, applyPromo],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
