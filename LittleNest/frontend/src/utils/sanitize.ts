/*
 * Input hygiene for everything users type. React already escapes output, so
 * these helpers are about keeping stored data clean and payloads well-formed:
 * no markup, no control/invisible characters, sane lengths, valid formats.
 * They run in the API layer (services/api/validate.ts), so every backend
 * receives the same clean data whichever form it came from.
 */

// C0/C1 control characters (except tab/newline), zero-width and bidi-override marks.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤﻿]/g;
const TAG = /<\/?[a-z!][^>]*>/gi;
const ANGLE = /[<>]/g;
const SCRIPT_URL = /\b(?:javascript|vbscript|data)\s*:/gi;

/** One-line text: no tags/angle brackets/control chars, collapsed spaces, capped length. */
export function cleanText(value: unknown, max = 120): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value)
    .normalize("NFC")
    .replace(CONTROL, "")
    .replace(TAG, "")
    .replace(ANGLE, "")
    .replace(SCRIPT_URL, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Multi-line text (reviews, descriptions): like cleanText but keeps line breaks (max two in a row). */
export function cleanMultiline(value: unknown, max = 1000): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL, "")
    .replace(TAG, "")
    .replace(ANGLE, "")
    .replace(SCRIPT_URL, "")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

/** Search box text. */
export const cleanSearch = (value: unknown) => cleanText(value, 80);

export const cleanEmail = (value: unknown) => cleanText(value, 254).toLowerCase().replace(/\s/g, "");
export const isEmail = (value: string) => /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i.test(value);

/** Keeps digits, spaces, + ( ) - only. */
export const cleanPhone = (value: unknown) => cleanText(value, 24).replace(/[^\d+()\s-]/g, "").trim();
export const isPhone = (value: string) => !value || /^\+?[\d\s()-]{7,20}$/.test(value);

/** A finite number clamped to [min, max]; NaN becomes `fallback`. */
export function cleanNumber(value: unknown, min: number, max: number, fallback = min): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Whole number clamped to [min, max]. */
export const cleanInt = (value: unknown, min: number, max: number, fallback = min) => Math.round(cleanNumber(value, min, max, fallback));

/** "#a1b2c3" or the fallback. */
export const cleanHex = (value: unknown, fallback = "#E6F2F0") => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback);

/** ISO date (YYYY-MM-DD) or "". */
export const cleanDate = (value: unknown) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "");

/** Only safe image sources for user uploads: our own paths or a raster data URL. */
export const cleanImageSrc = (value: unknown) =>
  typeof value === "string" && (/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(value) || /^\/[\w\-./]+\.(jpe?g|png|webp|svg)$/i.test(value)) ? value : undefined;

/** An id/slug from a URL or payload: letters, digits, _ and - only. */
export const cleanId = (value: unknown) => (typeof value === "string" ? value.replace(/[^\w-]/g, "").slice(0, 80) : "");

/** Distinct, cleaned list items (tags, interests, sizes). */
export const cleanList = (values: unknown, maxItems = 12, maxLen = 30) =>
  Array.isArray(values) ? [...new Set(values.map((v) => cleanText(v, maxLen)).filter(Boolean))].slice(0, maxItems) : [];
