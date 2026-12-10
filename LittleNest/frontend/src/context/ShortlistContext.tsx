import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { wishlistApi } from "@/services/api";
import { events } from "@/services/events";
import { storage } from "@/utils/storage";
import { useAuth } from "./AuthContext";
import { useUI } from "./UIContext";

export const MAX_COMPARE = 3;

interface ShortlistContextValue {
  /** Saved product ids, newest first. */
  wishlist: string[];
  inWishlist: (id: string) => boolean;
  toggleWishlist: (id: string, name?: string) => void;
  /** Up to three product ids picked for side-by-side comparison. */
  compare: string[];
  inCompare: (id: string) => boolean;
  toggleCompare: (id: string, name?: string) => void;
  setCompare: (ids: string[]) => void;
  clearCompare: () => void;
}

const ShortlistContext = createContext<ShortlistContextValue | null>(null);
const GUEST_KEY = "wishlist:guest";
const COMPARE_KEY = "compare";

/**
 * Wishlist + compare list. Guests keep a local wishlist; when they sign in it is
 * merged into their account (GET/PUT /me/wishlist) so nothing is lost.
 */
export function ShortlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { notify } = useUI();
  const uid = user?.id ?? null;
  const [wishlist, setWishlist] = useState<string[]>(() => storage.get<string[]>(GUEST_KEY, []));
  const [compare, setCompareState] = useState<string[]>(() => storage.get<string[]>(COMPARE_KEY, []));
  const synced = useRef<string | null>(null);
  /** Changes made while the account list is still loading; applied once it arrives. */
  const pending = useRef<{ add: Set<string>; remove: Set<string> }>({ add: new Set(), remove: new Set() });
  /** Server writes run one after another, so overlapping diffs never race. */
  const writes = useRef<Promise<unknown>>(Promise.resolve());

  // Sign-in: merge the guest list into the account. Sign-out: back to an empty guest list.
  useEffect(() => {
    if (!uid) {
      synced.current = null;
      pending.current = { add: new Set(), remove: new Set() };
      setWishlist(storage.get<string[]>(GUEST_KEY, []));
      return;
    }
    let live = true;
    const guest = storage.get<string[]>(GUEST_KEY, []);
    wishlistApi
      .get()
      .then((server) => {
        const { add, remove } = pending.current;
        const merged = [...new Set([...add, ...guest, ...server])].filter((id) => !remove.has(id));
        pending.current = { add: new Set(), remove: new Set() };
        const changed = merged.length !== server.length || merged.some((id) => !server.includes(id));
        return changed ? wishlistApi.set(merged) : merged;
      })
      .then((ids) => {
        if (!live) return;
        storage.clear(GUEST_KEY);
        synced.current = uid;
        setWishlist(ids);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [uid]);

  const persist = useCallback(
    (next: string[], id: string, saved: boolean) => {
      if (!uid) {
        storage.set(GUEST_KEY, next);
        return;
      }
      if (synced.current !== uid) {
        // Still loading the account list: remember the change and apply it after the merge.
        const p = pending.current;
        (saved ? p.add : p.remove).add(id);
        (saved ? p.remove : p.add).delete(id);
        return;
      }
      writes.current = writes.current
        .then(() => wishlistApi.set(next))
        .catch(() => notify("Couldn't save your wishlist. Check your connection.", "error"));
    },
    [uid, notify],
  );

  useEffect(() => storage.set(COMPARE_KEY, compare), [compare]);

  // Side effects (toasts, API calls) run outside state updaters, so they fire once.
  const wishRef = useRef(wishlist);
  wishRef.current = wishlist;
  const compareRef = useRef(compare);
  compareRef.current = compare;

  const toggleWishlist = useCallback(
    (id: string, name?: string) => {
      const cur = wishRef.current;
      const has = cur.includes(id);
      const next = has ? cur.filter((x) => x !== id) : [id, ...cur];
      wishRef.current = next;
      setWishlist(next);
      persist(next, id, !has);
      events.emit("wishlist:change", { productId: id, saved: !has });
      notify(has ? `Removed${name ? ` ${name}` : ""} from your wishlist` : `Saved${name ? ` ${name}` : ""} to your wishlist`, has ? "info" : "success");
    },
    [persist, notify],
  );

  const toggleCompare = useCallback(
    (id: string, name?: string) => {
      const cur = compareRef.current;
      let next = cur;
      if (cur.includes(id)) next = cur.filter((x) => x !== id);
      else if (cur.length >= MAX_COMPARE) notify(`You can compare up to ${MAX_COMPARE} products. Remove one first.`, "info");
      else {
        next = [...cur, id];
        if (name) notify(`Added ${name} to compare`);
      }
      compareRef.current = next;
      setCompareState(next);
      if (next !== cur) events.emit("compare:change", { productIds: next });
    },
    [notify],
  );

  const value = useMemo<ShortlistContextValue>(
    () => ({
      wishlist,
      inWishlist: (id) => wishlist.includes(id),
      toggleWishlist,
      compare,
      inCompare: (id) => compare.includes(id),
      toggleCompare,
      setCompare: (ids) => setCompareState([...new Set(ids)].slice(0, MAX_COMPARE)),
      clearCompare: () => setCompareState([]),
    }),
    [wishlist, compare, toggleWishlist, toggleCompare],
  );

  return <ShortlistContext.Provider value={value}>{children}</ShortlistContext.Provider>;
}

export function useShortlist() {
  const ctx = useContext(ShortlistContext);
  if (!ctx) throw new Error("useShortlist must be used inside <ShortlistProvider>");
  return ctx;
}
