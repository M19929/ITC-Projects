/** All prices are Egyptian pounds. */
export const CURRENCY = "EGP" as const;

/** "EGP 1,299" · "EGP 1,299.50" (whole pounds are shown without decimals). */
export const money = (n: number) => {
  const v = Number.isFinite(n) ? n : 0;
  const digits = Math.abs(v - Math.round(v)) < 0.005 ? 0 : 2;
  const text = new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(v));
  return `${v < 0 ? "-" : ""}EGP ${text}`;
};

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso));

/** "0–12m", "6–18m", "3–5y", "6m–4y" */
export const ageRangeLabel = (minMonths: number, maxMonths: number) => {
  if (maxMonths <= 24) return `${minMonths}–${maxMonths}m`;
  if (minMonths % 12 === 0) return `${minMonths / 12}–${Math.round(maxMonths / 12)}y`;
  return `${minMonths}m–${Math.round(maxMonths / 12)}y`;
};

export const minAgeLabel = (minMonths: number) => (minMonths < 12 ? `${minMonths}m+` : `${Math.round(minMonths / 12)}y+`);

export const pluralize = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
