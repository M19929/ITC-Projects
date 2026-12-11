/**
 * API configuration, read from Vite env variables (see .env.example).
 *
 * VITE_USE_MOCKS       "true" (default for `npm run dev`) serves the in-browser mock backend, no server needed.
 *                      "false" talks to the real LittleNest backends below.
 *                      `npm run build` refuses to run unless it is set explicitly (see vite.config.ts).
 * VITE_IDENTITY_API    Identity service (auth, profile, addresses, children, sellers, wishlist).
 * VITE_COMMERCE_API    Commerce service (catalog, reviews, cart, orders, seller workspace, inventory).
 * VITE_AI_API          AI service (assistant chat, comparison, suitability, safety & fabric analysis).
 */
const url = (value: unknown, fallback: string) => (typeof value === "string" && value.trim() ? value.trim() : fallback).replace(/\/$/, "");

export const USE_MOCKS = (import.meta.env.VITE_USE_MOCKS ?? "true") !== "false";
export const IDENTITY_API_URL = url(import.meta.env.VITE_IDENTITY_API, "http://localhost:5101");
export const COMMERCE_API_URL = url(import.meta.env.VITE_COMMERCE_API, "http://localhost:5102");
export const AI_API_URL = url(import.meta.env.VITE_AI_API, "http://localhost:5103");
/** Legacy single-base setting kept for custom gateways; the LittleNest backends use the two URLs above. */
export const API_BASE_URL = url(import.meta.env.VITE_API_BASE_URL, "/api");
export const REQUEST_TIMEOUT_MS = 15_000;

/**
 * What the active backend supports. The UI hides features the real API doesn't offer yet
 * instead of showing buttons that would fail.
 */
export const FEATURES = {
  /** One-click demo accounts (mock only; the real API has no demo login). */
  demoLogin: USE_MOCKS,
  /** Promo codes and per-seller shipping fees (mock only; the real checkout charges the cart total). */
  promoCodes: USE_MOCKS,
  shippingFees: USE_MOCKS,
  /** Admin user list / blocking (mock only; Identity has no admin user API yet). */
  adminUsers: USE_MOCKS,
  /** Store city field (mock only; Identity stores name + description). */
  storeLocation: USE_MOCKS,
  /** Several colour variants per product (mock only; Commerce has one stock and image set per product). */
  colourVariants: USE_MOCKS,
  /** Guests may post reviews (mock only; the real API requires sign-in). */
  guestReviews: USE_MOCKS,
  /** Guest checkout and order history on this device (mock only; the real API needs a signed-in shopper). */
  guestCheckout: USE_MOCKS,
} as const;
