import type { AgeGroup, Category, SellerSummary } from "@/types";

export const CATEGORIES: Category[] = [
  { id: "clothing", name: "Clothing", description: "Soft, breathable everyday wear" },
  { id: "educational-toys", name: "Educational Toys", description: "Montessori-inspired play" },
  { id: "baby-care", name: "Baby Care", description: "Gentle bath and skin care" },
  { id: "feeding", name: "Feeding", description: "Bottles, plates and lunch gear" },
  { id: "shoes", name: "Shoes", description: "Flexible soles for growing feet" },
  { id: "school-supplies", name: "School Supplies", description: "Backpacks and creative kits" },
  { id: "nursery", name: "Nursery & Sleep", description: "Calm, cosy room and sleep essentials" },
  { id: "travel", name: "Strollers & Travel", description: "Car seats, strollers, carriers and high chairs" },
];

/** Age bands, always shown in this order (youngest first). Every product belongs to exactly one. */
export const AGE_GROUPS: AgeGroup[] = [
  { id: "0-12m", name: "Newborns", band: "0–12m", label: "Newborns · 0–12m", minMonths: 0, maxMonths: 12 },
  { id: "1-3y", name: "Toddlers", band: "1–3y", label: "Toddlers · 1–3y", minMonths: 12, maxMonths: 36 },
  { id: "3-5y", name: "Preschool", band: "3–5y", label: "Preschool · 3–5y", minMonths: 36, maxMonths: 60 },
  { id: "6-9y", name: "Kids", band: "6–9y", label: "Kids · 6–9y", minMonths: 72, maxMonths: 108 },
];

export const ageGroup = (id: string) => AGE_GROUPS.find((a) => a.id === id) ?? AGE_GROUPS[0];
/** Position in the youngest-first sequence (for sorting). */
export const ageRank = (id: string) => Math.max(0, AGE_GROUPS.findIndex((a) => a.id === id));
/** Band for a new product, from its starting age. */
export const ageGroupForMonths = (minMonths: number) =>
  (minMonths < 12 ? "0-12m" : minMonths < 36 ? "1-3y" : minMonths < 72 ? "3-5y" : "6-9y") as AgeGroup["id"];

export const SELLERS: Record<string, SellerSummary> = {
  tinythreads: { id: "s_tinythreads", slug: "tinythreads-boutique", name: "TinyThreads Boutique", location: "Cairo", rating: 4.8, verified: true },
  smartplay: { id: "s_smartplay", slug: "smartplay-toys", name: "SmartPlay Toys", location: "Alexandria", rating: 4.7, verified: true },
  purecare: { id: "s_purecare", slug: "purecare-baby", name: "PureCare Baby", location: "Giza", rating: 4.9, verified: true },
  littlesteps: { id: "s_littlesteps", slug: "little-steps-co", name: "Little Steps Co.", location: "Tanta", rating: 4.6, verified: true },
  nestnook: { id: "s_nestnook", slug: "nest-and-nook", name: "Nest & Nook", location: "Mansoura", rating: 4.8, verified: true },
  roamkids: { id: "s_roamkids", slug: "roam-kids-gear", name: "Roam Kids Gear", location: "Cairo", rating: 4.7, verified: true },
};

export const categoryName = (id: string) => CATEGORIES.find((c) => c.id === id)?.name ?? id;
