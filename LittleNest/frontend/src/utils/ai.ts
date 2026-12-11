/*
 * Rule-based "AI" used by the mock backend and by the UI for age guidance.
 *
 * In production the assistant and comparison summary come from the API
 * (POST /assistant/chat, POST /assistant/compare) — see services/api/endpoints.ts.
 * Pages only call those endpoints, so swapping this for a real model needs no UI changes.
 * Everything is based on the product data sellers and manufacturers provide.
 */
import { CATEGORIES } from "@/data/taxonomy";
import type { AssistantReply, CategoryId, ChildProfile, CompareInsight, FitWarning, Product, ProductInsight, Recommendation, SuitabilityStatus } from "@/types";
import { ageRangeLabel, minAgeLabel, money } from "./format";

// ───────────── ages ─────────────

/** Whole months between a date of birth and `now` (never negative). */
export function ageInMonths(dob: string, now = new Date()): number | null {
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  let m = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
  if (now.getDate() < d.getDate()) m -= 1;
  return Math.max(0, m);
}

/** "newborn", "5 months", "1 year", "3 years", "2½ years" */
export function formatAge(months: number | null | undefined): string {
  if (months == null) return "";
  if (months < 1) return "newborn";
  if (months < 24) return `${months} month${months === 1 ? "" : "s"}`;
  const y = Math.floor(months / 12);
  const half = months % 12 >= 6 ? "½" : "";
  return `${y}${half} years`;
}

export const childAge = (child: ChildProfile | null | undefined) => (child ? ageInMonths(child.dob) : null);

/**
 * Age and safety guidance for one product and one child.
 * `danger`: not safe (small parts under 3) · `warn`: too young · `info`: probably outgrown.
 */
export function fitWarnings(product: Pick<Product, "minAgeMonths" | "maxAgeMonths" | "hasSmallParts">, child: ChildProfile | null | undefined): FitWarning[] {
  const age = childAge(child);
  if (age == null || !child) return [];
  const out: FitWarning[] = [];
  if (product.hasSmallParts && age < 36)
    out.push({ level: "danger", text: `Small parts: not safe under 3. ${child.name} is ${formatAge(age)}.` });
  if (age < product.minAgeMonths)
    out.push({ level: "warn", text: `Made for ages ${minAgeLabel(product.minAgeMonths)}. ${child.name} is ${formatAge(age)}.` });
  if (age > product.maxAgeMonths + 12)
    out.push({ level: "info", text: `Made for younger children (${ageRangeLabel(product.minAgeMonths, product.maxAgeMonths)}). ${child.name} is ${formatAge(age)}.` });
  return out;
}

/** True when nothing blocks the product for this child (info notes don't count). */
export const isGoodFit = (product: Product, child: ChildProfile | null | undefined) =>
  fitWarnings(product, child).every((w) => w.level === "info");

// ───────────── materials ─────────────

const NATURAL = /cotton|wool|linen|bamboo|silk|wood|beech|maple|pine|oak|rubber|straw|cork|glass/i;

export const cottonShare = (p: Product) => p.materials.filter((m) => /cotton/i.test(m.name)).reduce((s, m) => s + m.percent, 0);
export const naturalShare = (p: Product) => p.materials.filter((m) => NATURAL.test(m.name)).reduce((s, m) => s + m.percent, 0);
export const materialLabel = (p: Product) => p.materials.map((m) => `${m.percent}% ${m.name}`).join(" · ");

/** "cotton 80, polyester 20" → [{name:"Cotton", percent:80}, …]; null when it can't be read. */
export function parseMaterials(input: string): { name: string; percent: number }[] | null {
  if (!input.trim()) return [];
  const parts = input.split(/[,،+]/).map((s) => s.trim()).filter(Boolean);
  const out: { name: string; percent: number }[] = [];
  for (const part of parts) {
    const m = part.match(/^(?:(\d+(?:\.\d+)?)\s*%?\s+([^\d%]+?)|([^\d%]+?)\s*:?\s*(\d+(?:\.\d+)?)\s*%?)$/);
    if (!m) return null;
    const name = (m[2] ?? m[3]).trim();
    const percent = Number(m[1] ?? m[4]);
    out.push({ name: name.charAt(0).toUpperCase() + name.slice(1), percent });
  }
  return out;
}

// ───────────── understanding a question ─────────────

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
// Arabic-Indic digits -> 0-9, Arabic decimal separator "٫" -> ".", Arabic thousands separator "٬" -> ",".
const normalise = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/٫/g, ".").replace(/٬/g, ",").toLowerCase();

// Budget parsing (same rules as services/ai/app/engine.py). A number is only a budget when a currency is
// next to it ("under EGP 500", "500 جنيه") or the message talks about price ("budget", "price", "سعر"...):
// "toys for kids under 3" is an age, not EGP 3.
const NUMBER = String.raw`(\d[\d,]*(?:\.\d+)?)(?!\d|[.,]\d)`;
// A lone "ج" is the currency only when it is not the start of a word (جاكيت = jacket).
const CURRENCY = String.raw`(?:\begp\b|\bl\.e\.?|\ble\b|e£|£|\bpounds?\b|جنيه(?:ات)?|ج\.م|ج(?![؀-ۿ]))`;
const LIMIT = String.raw`(?:under|below|less than|max(?:imum)?|up to|cheaper than|within|أقل من|اقل من|لحد|حتى|في حدود|بحد أقصى)`;
const NOT_AGE = String.raw`(?!\s*-?\s*(?:months?|mos?\b|month-old|years?|yrs?|y\.?o\b|year-old|شهر|شهور|أشهر|اشهر|سنة|سنه|سنين|سنوات|عام|اعوام|أعوام))`;
const PRICE_WORDS = /\b(budget|price[sd]?|cost\w*|spend\w*|cheap\w*|afford\w*)\b|ميزاني|سعر|أسعار|اسعار|تكلف|ثمن/;
const BUDGET_WITH_CURRENCY = [
  new RegExp(`${LIMIT}\\s*${CURRENCY}\\s*${NUMBER}`),
  new RegExp(`${LIMIT}\\s*${NUMBER}\\s*${CURRENCY}`),
  new RegExp(`${CURRENCY}\\s*${NUMBER}`),
  new RegExp(`${NUMBER}\\s*${CURRENCY}`),
];
const BUDGET_WITH_PRICE_WORD = [
  new RegExp(`${LIMIT}\\s*${NUMBER}${NOT_AGE}`),
  new RegExp(`(?:budget|ميزاني[\\u0600-\\u06FF]*)\\D{0,12}?${NUMBER}${NOT_AGE}`),
];

function parseBudget(q: string): number | undefined {
  const patterns = PRICE_WORDS.test(q) ? [...BUDGET_WITH_CURRENCY, ...BUDGET_WITH_PRICE_WORD] : BUDGET_WITH_CURRENCY;
  for (const re of patterns) {
    const m = q.match(re);
    if (m) return Number(m[1].replace(/,/g, ""));
  }
  return undefined;
}
export const isArabic = (s: string) => /[؀-ۿ]/.test(s);

const CATEGORY_WORDS: [CategoryId, RegExp][] = [
  ["educational-toys", /\b(toys?|educational|learning|puzzles?|blocks?|montessori|stack\w*|play|games?|sensory|stem|science)\b|لعب|ألعاب|العاب|تعليمي|بازل|مكعبات/],
  ["clothing", /\b(cloth\w*|shirts?|tees?|t-shirts?|hoodies?|dress\w*|pyjamas?|pajamas?|jackets?|outfits?|wear|jumpers?|sweaters?|bodysuits?|hats?|raincoats?)\b|ملابس|هدوم|تيشيرت|فستان|بيجام|جاكيت|لبس/],
  ["shoes", /\b(shoes?|sneakers?|boots?|trainers?|walkers?)\b|حذاء|جزم|كوتشي|شوز/],
  ["school-supplies", /\b(school|backpacks?|bags?|lunch|crayons?|stationery|drawing)\b|مدرس|شنط|ألوان|الوان/],
  ["feeding", /\b(feed\w*|bottles?|cups?|plates?|bibs?|bowls?|weaning|sippy|tableware)\b|رضاع|تغذي|أكل|اكل|ببرون|طبق/],
  ["baby-care", /\b(bath\w*|lotion|skin\w*|thermometer|brush|hygiene|teeth\w*|teether|pacifier|dummy)\b|عناي|حمام|استحمام|كريم|بشر|ترمومتر|سنان/],
  ["nursery", /\b(sleep\w*|nursery|crib|cot|bassinet|night ?light|blankets?|bedtime|swaddle)\b|نوم|سرير|بطاني/],
  ["travel", /\b(strollers?|pram|pushchair|car ?seat|booster|carrier|travel|high ?chair)\b|عربي|عربة|كرسي|سفر|حمال/],
];

const STOP = new Set("a an the for my our of to and or with in on is are it some any me i we can you please recommend need want find show looking under below less than old year years month months gift baby kid kids child children".split(" "));

export interface Understood {
  ageMonths?: number;
  budget?: number;
  categories: CategoryId[];
  keywords: string[];
  gift: boolean;
}

export function understand(message: string): Understood {
  const q = normalise(message);
  let ageMonths: number | undefined;
  const years = q.match(/(\d+(?:\.\d+)?)\s*-?\s*(?:years?|yrs?|y\.?o\b|year-old|سنة|سنه|سنين|سنوات|عام|اعوام|أعوام)/);
  const months = q.match(/(\d+)\s*-?\s*(?:months?|mos?\b|month-old|شهر|شهور|أشهر|اشهر)/);
  if (months) ageMonths = Number(months[1]);
  else if (years) ageMonths = Math.round(Number(years[1]) * 12);
  else if (/سنتين|عامين/.test(q)) ageMonths = 24;
  else if (/شهرين/.test(q)) ageMonths = 2;
  else if (/\bnewborn\b|مولود|حديث الولادة/.test(q)) ageMonths = 0;
  else if (/\btoddler\b/.test(q)) ageMonths = 30;

  const budget = parseBudget(q);

  const categories = CATEGORY_WORDS.filter(([, re]) => re.test(q)).map(([id]) => id);
  const keywords = (q.match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w));
  return { ageMonths, budget, categories, keywords, gift: /\bgift|present\b|هدي/.test(q) };
}

// ───────────── recommendations ─────────────

const totalStock = (p: Product) => p.colors.reduce((s, c) => s + c.stock, 0);
const categoryLabel = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)?.name ?? id;

export function recommend(message: string, child: ChildProfile | null | undefined, products: Product[]): AssistantReply {
  const ar = isArabic(message);
  const u = understand(message);
  const childMonths = childAge(child);
  const age = u.ageMonths ?? childMonths ?? undefined;
  const usingChild = u.ageMonths === undefined && childMonths != null && child;
  const interests = (child?.interests ?? []).map((i) => i.toLowerCase());
  const hasCriteria = age !== undefined || u.budget !== undefined || u.categories.length > 0 || u.keywords.length > 0;

  const scored: Recommendation[] = [];
  for (const p of products) {
    if (totalStock(p) <= 0) continue;
    if (u.categories.length && !u.categories.includes(p.categoryId)) continue;
    if (u.budget !== undefined && p.price > u.budget) continue;
    if (age !== undefined && (age < p.minAgeMonths || age > p.maxAgeMonths + 12)) continue;
    if (age !== undefined && age < 36 && p.hasSmallParts) continue; // safety first: no small parts under 3

    const text = [p.name, p.shortDescription, ...p.tags, categoryLabel(p.categoryId)].join(" ").toLowerCase();
    const interestHits = interests.filter((i) => i && text.includes(i.replace(/s$/, "")));
    const keywordHits = u.keywords.filter((k) => text.includes(k.replace(/s$/, "")));
    let score = p.rating / 5 + Math.min(p.reviewCount, 400) / 2000;
    score += 2 * interestHits.length + 0.8 * keywordHits.length;
    if (p.tags.includes("bestseller")) score += 0.25;

    const reasons: string[] = [];
    if (age !== undefined) reasons.push(ar ? `مناسب لعمر ${formatAge(age)}` : `Fits ${formatAge(age)}`);
    if (u.budget !== undefined) reasons.push(ar ? `في حدود ${money(u.budget)}` : `Under ${money(u.budget)}`);
    if (interestHits.length) reasons.push(ar ? `يناسب اهتمامات ${child!.name}` : `Matches ${child!.name}'s interests: ${interestHits.join(", ")}`);
    if (age !== undefined && age < 36) reasons.push(ar ? "بدون قطع صغيرة" : "No small parts");
    if (p.materials[0] && naturalShare(p) >= 80) reasons.push(ar ? `${p.materials[0].percent}% ${p.materials[0].name}` : `${p.materials[0].percent}% ${p.materials[0].name.toLowerCase()}`);
    reasons.push(ar ? `تقييم ${p.rating.toFixed(1)}★` : `Rated ${p.rating.toFixed(1)}★ by ${p.reviewCount} parents`);
    scored.push({ product: p, score, reasons });
  }
  scored.sort((a, b) => b.score - a.score);
  const items = scored.slice(0, 4);

  const who = usingChild ? child!.name : null;
  let reply: string;
  if (!hasCriteria && !who) {
    reply = ar
      ? "أهلاً! قولّي سن الطفل، الميزانية، أو نوع المنتج اللي بتدوّر عليه. دي أكتر حاجات الأهالي بيحبوها دلوقتي:"
      : "Hi! Tell me your child's age, your budget or what you're shopping for. Meanwhile, here are parents' current favourites:";
  } else if (items.length) {
    reply = ar
      ? `لقيت ${items.length} اختيارات مناسبة${who ? ` لـ ${who}` : ""} من المنتجات المتاحة على LittleNest:`
      : `Here ${items.length === 1 ? "is the best match" : `are the ${items.length} best matches`}${who ? ` for ${who}` : ""} on LittleNest:`;
  } else {
    reply = ar
      ? "ملقيتش منتج مناسب بالشروط دي. جرّب ميزانية أعلى أو نوع منتج تاني."
      : "I couldn't find a safe match for that. Try a higher budget or a different kind of product.";
  }

  const suggestions = ar
    ? ["هدية لطفل 3 سنين أقل من 500 جنيه", "ملابس قطن لطفل 6 شهور", "ألعاب تعليمية لعمر 2 سنة"]
    : [
        u.budget ? `Same, under ${money(Math.max(150, Math.round((u.budget * 0.7) / 50) * 50))}` : "Something under EGP 300",
        u.categories.includes("clothing") ? "Educational toys instead" : "Soft cotton clothing",
        age !== undefined && age < 36 ? "Bath and sleep essentials" : "Gifts for a 6 year old",
      ];

  return {
    reply,
    items: hasCriteria || who ? items : [...products].filter((p) => totalStock(p) > 0).sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount).slice(0, 3).map((product) => ({ product, score: product.rating, reasons: [`Rated ${product.rating.toFixed(1)}★ by ${product.reviewCount} parents`] })),
    understood: { ageMonths: age, budget: u.budget, categories: u.categories, childName: who ?? undefined },
    suggestions,
  };
}

// ───────────── comparison ─────────────

export function compareInsights(list: Product[], child: ChildProfile | null | undefined): CompareInsight[] {
  if (list.length < 2) return [];
  const out: CompareInsight[] = [];
  const cheapest = [...list].sort((a, b) => a.price - b.price)[0];
  const priciest = [...list].sort((a, b) => b.price - a.price)[0];
  out.push({
    icon: "price",
    text:
      cheapest.price === priciest.price
        ? `Same price: ${money(cheapest.price)}.`
        : `${cheapest.name} is the best value at ${money(cheapest.price)}, ${money(priciest.price - cheapest.price)} less than ${priciest.name}.`,
  });
  const best = [...list].sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)[0];
  out.push({ icon: "rating", text: `${best.name} is the highest rated: ${best.rating.toFixed(1)}★ from ${best.reviewCount} parents.` });

  const withCotton = list.filter((p) => cottonShare(p) > 0);
  if (withCotton.length >= 2) {
    const top = [...withCotton].sort((a, b) => cottonShare(b) - cottonShare(a))[0];
    out.push({
      icon: "fabric",
      text: `${top.name} has the most cotton (${cottonShare(top)}%). More cotton is usually softer and more breathable on sensitive skin; blends with polyester dry faster and keep their shape longer.`,
    });
  } else {
    const natural = [...list].sort((a, b) => naturalShare(b) - naturalShare(a))[0];
    if (naturalShare(natural) > 0) out.push({ icon: "fabric", text: `${natural.name} uses the most natural materials (${materialLabel(natural)}).` });
  }

  const risky = list.filter((p) => p.hasSmallParts);
  out.push({
    icon: "safety",
    text: risky.length ? `Small parts (choking hazard under 3): ${risky.map((p) => p.name).join(", ")}.` : "None of these has small parts.",
  });

  if (child) {
    const age = childAge(child);
    const ok = list.filter((p) => isGoodFit(p, child));
    const pick = [...ok].sort((a, b) => b.rating - a.rating)[0];
    out.push({
      icon: "child",
      text: ok.length
        ? `For ${child.name} (${formatAge(age)}): ${ok.map((p) => p.name).join(", ")} ${ok.length === 1 ? "is" : "are"} a safe fit. Our pick: ${pick.name}.`
        : `For ${child.name} (${formatAge(age)}): none of these is a good fit yet.`,
    });
  } else {
    out.push({ icon: "age", text: "Add a child in your profile to see which one fits their age." });
  }
  return out;
}

// ───────────── product check (same rules as the AI service) ─────────────

export function fabricSummary(p: Product): string {
  if (!p.materials.length) return "The seller has not listed the materials for this product yet.";
  const cotton = cottonShare(p);
  const natural = naturalShare(p);
  const parts = [`Made of ${materialLabel(p)}.`];
  if (cotton >= 95) parts.push("Pure cotton: soft and breathable, a good choice for sensitive skin.");
  else if (cotton >= 60) parts.push(`Mostly cotton (${cotton}%): soft and breathable; the rest adds stretch or durability.`);
  else if (cotton > 0) parts.push(`A blend with ${cotton}% cotton: dries faster and keeps its shape, slightly less breathable.`);
  else if (natural >= 80) parts.push(`${natural}% natural materials.`);
  else parts.push("Mainly synthetic or other materials; check the care label.");
  return parts.join(" ");
}

export function productInsight(p: Product, child: ChildProfile | null | undefined): ProductInsight {
  let fit: ProductInsight["fit"] = null;
  const age = childAge(child);
  if (child && age != null) {
    const warnings = fitWarnings(p, child);
    const status: SuitabilityStatus = warnings.some((w) => w.level !== "info") ? "NotSuitable" : warnings.length ? "PartiallySuitable" : "Suitable";
    fit = {
      status,
      childName: child.name,
      reasons: warnings.length ? warnings.map((w) => w.text) : [`A good fit for ${child.name} (${formatAge(age)}): made for ${ageRangeLabel(p.minAgeMonths, p.maxAgeMonths)}.`],
    };
  }
  return {
    fit,
    fabric: fabricSummary(p),
    safety: p.hasSmallParts ? "Contains small parts: choking hazard for children under 3. Adult supervision recommended." : "The seller declares no small parts.",
    notice: "Based on the seller's declaration and records in LittleNest, not an independent safety certificate.",
    source: "local",
  };
}
