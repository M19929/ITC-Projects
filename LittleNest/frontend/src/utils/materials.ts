/**
 * Free-text material names ("Combed Cotton", "Beech wood", "Tritan (BPA-free)") → the backend's
 * reference materials (Commerce ReferenceDataSeeder). Same rules as scripts/seed-demo-catalog.mjs.
 */
const RULES: [RegExp, string][] = [
  [/organic cotton/i, "Organic Cotton"], [/recycled .*polyester/i, "Recycled Polyester"], [/cotton/i, "Cotton"],
  [/polyester/i, "Polyester"], [/elastane/i, "Elastane"], [/acrylic/i, "Acrylic"], [/leather/i, "Leather"],
  [/natural rubber/i, "Natural Rubber"], [/rubber/i, "Rubber"], [/silicone/i, "Silicone"], [/borosilicate|glass tools/i, "Borosilicate Glass"],
  [/plastic|tritan|polypropylene|abs|pvc/i, "BPA-free Plastic"], [/beech/i, "Beech Wood"], [/wood|pine|walnut/i, "Solid Wood"],
  [/alumin/i, "Aluminium"], [/foam/i, "Foam"], [/mesh/i, "Mesh"], [/paper|card/i, "Paper & Card"], [/wax/i, "Wax"],
  [/plant|preservative|bristle|pla\b/i, "Plant-based"], [/electronic|magnet/i, "Electronics"], [/wool/i, "Wool"], [/bamboo/i, "Bamboo"], [/linen/i, "Linen"],
];

export const canonicalMaterial = (name: string): string | undefined => RULES.find(([re]) => re.test(name))?.[1];
