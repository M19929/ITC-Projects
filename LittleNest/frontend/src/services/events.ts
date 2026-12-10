/**
 * Typed app event bus: the one place integrations hook in (analytics, CRM,
 * push/webhook relays, a live-chat widget…) without touching storefront code.
 *
 *   import { events } from "@/services/events";
 *   const off = events.on("order:placed", (e) => myAnalytics.track("purchase", e));
 *
 * Every event is also dispatched on `window` as `littlenest:<name>` (CustomEvent),
 * so a tag manager or third-party script can listen without importing anything.
 * Payloads carry ids and numbers only — never personal data or tokens.
 */

export interface AppEvents {
  "auth:login": { userId: string; role: string };
  "auth:logout": Record<string, never>;
  /** The API answered 401 for a signed-in user: the session is cleared. */
  "auth:expired": Record<string, never>;
  "cart:add": { productId: string; colorId: string; quantity: number };
  "cart:remove": { key: string };
  "order:placed": { orderId: string; total: number; sellers: number };
  "wishlist:change": { productId: string; saved: boolean };
  "compare:change": { productIds: string[] };
  "assistant:ask": { length: number; withChild: boolean };
  "api:error": { status: number; code?: string; method: string; path: string };
}

type Handler<K extends keyof AppEvents> = (payload: AppEvents[K]) => void;
const handlers = new Map<keyof AppEvents, Set<Handler<keyof AppEvents>>>();

export const events = {
  on<K extends keyof AppEvents>(type: K, handler: Handler<K>): () => void {
    const set = handlers.get(type) ?? new Set();
    set.add(handler as Handler<keyof AppEvents>);
    handlers.set(type, set);
    return () => set.delete(handler as Handler<keyof AppEvents>);
  },
  emit<K extends keyof AppEvents>(type: K, payload: AppEvents[K]) {
    handlers.get(type)?.forEach((h) => {
      try {
        h(payload);
      } catch {
        /* a broken integration must never break the shop */
      }
    });
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(`littlenest:${type}`, { detail: payload }));
  },
};
