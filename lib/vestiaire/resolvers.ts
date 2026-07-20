/**
 * Maps free-text facet names (as extracted by Claude) to Vestiaire numeric IDs.
 *
 * Resolution order:
 *   1. LRU resolver cache (in-memory, module-scoped, seeded on import)
 *   2. Seed tables in seed-ids.ts — normalized Title Case lookup
 *   3. Real-time Vestiaire facets API lookup (fallback for anything not in seed)
 *
 * Brand IDs are ALWAYS resolved at runtime — catalog too large to enumerate.
 * Colors/materials/categories use seed first, fall back to live API if missing.
 */

import { resolverCache } from "@/lib/cache";
import { resolveIdByName } from "./client";
import {
  BRAND_IDS,
  COLOR_IDS,
  MATERIAL_IDS,
  CATEGORY_LVL1_IDS,
  CATEGORY_LVL2_IDS,
  WOMEN_CATEGORY_IDS,
  MEN_CATEGORY_IDS,
} from "./seed-ids";

// ─── Seed cache warm-up ───────────────────────────────────────────────────────
// Store all seed entries by normalized (lowercase) key for case-insensitive lookup
function seedCache() {
  for (const [name, id] of Object.entries(BRAND_IDS)) {
    resolverCache.set(`brand:${name.toLowerCase()}`, id);
  }
  for (const [name, id] of Object.entries(COLOR_IDS)) {
    resolverCache.set(`color:${name.toLowerCase()}`, id);
  }
  for (const [name, id] of Object.entries(MATERIAL_IDS)) {
    resolverCache.set(`material:${name.toLowerCase()}`, id);
  }
  // Seed gender-specific category keys first
  for (const [name, id] of Object.entries(WOMEN_CATEGORY_IDS)) {
    resolverCache.set(`category:women:${name.toLowerCase()}`, id);
  }
  for (const [name, id] of Object.entries(MEN_CATEGORY_IDS)) {
    resolverCache.set(`category:men:${name.toLowerCase()}`, id);
  }
  // Gender-neutral fallback keys (women's as default) — LVL1
  for (const [name, id] of Object.entries(CATEGORY_LVL1_IDS)) {
    resolverCache.set(`category:lvl1:${name.toLowerCase()}`, id);
    // Also set unversioned key for backwards-compat callers
    resolverCache.set(`category:${name.toLowerCase()}`, id);
  }
  // LVL2 entries get their own prefix so we know which filter field to use
  for (const [name, id] of Object.entries(CATEGORY_LVL2_IDS)) {
    resolverCache.set(`category:lvl2:${name.toLowerCase()}`, id);
    // Only fall back to unversioned if no LVL1 entry exists
    const key = `category:${name.toLowerCase()}`;
    if (!resolverCache.has(key)) resolverCache.set(key, id);
  }
}
seedCache();

// ─── Common extraction aliases ────────────────────────────────────────────────
// Maps what Claude might output → normalized seed key (lowercase)
const COLOR_ALIASES: Record<string, string> = {
  tan: "camel",
  tanned: "camel",
  "light brown": "camel",
  nude: "beige",
  ivory: "white",
  cream: "ecru",
  off_white: "ecru",
  "off-white": "ecru",
  charcoal: "charcoal",
  "dark grey": "charcoal",
  "dark gray": "charcoal",
  "dark blue": "navy",
  "dark navy": "navy",
  teal: "turquoise",
  wine: "burgundy",
  maroon: "burgundy",
  olive: "khaki",
  army: "khaki",
};

const MATERIAL_ALIASES: Record<string, string> = {
  "virgin wool": "wool",
  "merino wool": "wool",
  merino: "wool",
  kashmir: "cashmere",
  "faux leather": "vegan leather",
  "pu leather": "vegan leather",
  "patent leather": "patent leather",
  denim: "denim - jeans",
  jersey: "cotton",
  flannel: "wool",
  tweed: "tweed",
  // Eyewear / hard plastics — Vestiaire uses "Plastic" (15) for all of these
  acetate: "plastic",
  "cellulose acetate": "plastic",
  nylon: "plastic",
  polycarbonate: "plastic",
  tr90: "plastic",
  propionate: "plastic",
  tortoiseshell: "plastic",
  "injection-molded": "plastic",
};

const CATEGORY_ALIASES: Record<string, string> = {
  // Common Claude outputs → seed keys
  coat: "coats",
  overcoat: "coats",
  blazer: "blazers",
  "suit jacket": "suit jacket",
  jacket: "jackets",
  trench: "trench coats",
  "trench coat": "trench coats",
  trenchcoat: "trench coats",
  parka: "parkas",
  puffer: "puffer",
  dress: "dresses",
  skirt: "skirts",
  trouser: "trousers",
  pants: "trousers",
  jean: "jeans",
  top: "tops",
  blouse: "blouses",
  shirt: "shirts",
  knitwear: "knitwear",
  sweater: "knitwear",
  jumper: "knitwear",
  cardigan: "cardigans",
  sweatshirt: "sweatshirts",
  suit: "suits",
  shorts: "shorts",
  jumpsuit: "jumpsuits",
  bag: "bags",
  handbag: "handbags",
  "shoulder bag": "handbags",   // Vestiaire uses Handbags (59) as the umbrella; "Shoulder bags" (60) is near-empty
  "crossbody bag": "handbags",
  crossbody: "handbags",
  backpack: "backpacks",
  boots: "boots",
  "ankle boots": "ankle boots",
  heels: "heels",
  trainers: "trainers",
  sneakers: "trainers",
  sandals: "sandals",
  "ballet flats": "ballet flats",
  flats: "flats",
  belt: "belts",
  scarf: "scarves",
  hat: "hats",
  sunglasses: "sunglasses",
  watch: "watches",
  jewellery: "jewellery",
  jewelry: "jewellery",
  necklace: "necklaces",
  bracelet: "bracelets",
  earrings: "earrings",
  ring: "rings",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normalizeKey(name: string): string {
  return name.toLowerCase().trim();
}

function resolveAlias(
  name: string,
  aliases: Record<string, string>
): string {
  const key = normalizeKey(name);
  return aliases[key] ?? key;
}

// ─── Brand ───────────────────────────────────────────────────────────────────

export async function resolveBrandId(brandName: string): Promise<string | null> {
  const key = `brand:${normalizeKey(brandName)}`;

  const cached = resolverCache.get(key);
  if (cached) return cached;

  const id = await resolveIdByName("brand", brandName);
  if (id) resolverCache.set(key, id);
  return id;
}

// ─── Category ────────────────────────────────────────────────────────────────

interface ResolvedCategory {
  id: string;
  level: 1 | 2;
}

export async function resolveCategoryId(
  categoryName: string,
  gender?: "women" | "men" | "unisex"
): Promise<ResolvedCategory | null> {
  const resolved = resolveAlias(categoryName, CATEGORY_ALIASES);

  // 1. Try gender-specific seed key first (always LVL1)
  if (gender === "women" || gender === "men") {
    const genderKey = `category:${gender}:${resolved}`;
    const cached = resolverCache.get(genderKey);
    if (cached) return { id: cached, level: 1 };
  }

  // 2. Try LVL1 seed key
  const lvl1Key = `category:lvl1:${resolved}`;
  const lvl1Cached = resolverCache.get(lvl1Key);
  if (lvl1Cached) return { id: lvl1Cached, level: 1 };

  // 3. Try LVL2 seed key
  const lvl2Key = `category:lvl2:${resolved}`;
  const lvl2Cached = resolverCache.get(lvl2Key);
  if (lvl2Cached) return { id: lvl2Cached, level: 2 };

  // 4. Live API fallback — try LVL1 first (gender-appropriate), then LVL2
  const lvl1Id = await resolveIdByName("categoryLvl1", categoryName);
  if (lvl1Id) {
    resolverCache.set(lvl1Key, lvl1Id);
    return { id: lvl1Id, level: 1 };
  }
  const lvl2Id = await resolveIdByName("categoryLvl2", categoryName);
  if (lvl2Id) {
    resolverCache.set(lvl2Key, lvl2Id);
    return { id: lvl2Id, level: 2 };
  }
  return null;
}

// ─── Color ───────────────────────────────────────────────────────────────────

export async function resolveColorId(colorName: string): Promise<string | null> {
  const resolved = resolveAlias(colorName, COLOR_ALIASES);
  const key = `color:${resolved}`;

  const cached = resolverCache.get(key);
  if (cached) return cached;

  const id = await resolveIdByName("color", colorName);
  if (id) resolverCache.set(key, id);
  return id;
}

// ─── Material ────────────────────────────────────────────────────────────────

export async function resolveMaterialId(materialName: string): Promise<string | null> {
  const resolved = resolveAlias(materialName, MATERIAL_ALIASES);
  const key = `material:${resolved}`;

  const cached = resolverCache.get(key);
  if (cached) return cached;

  const id = await resolveIdByName("materialLvl0", materialName);
  if (id) resolverCache.set(key, id);
  return id;
}

// ─── Batch resolve ───────────────────────────────────────────────────────────

export interface ResolvedIds {
  brandIds: string[];
  /** IDs to filter on `categoryLvl1.id` */
  categoryIds: string[];
  /** IDs to filter on `categoryLvl2.id` */
  categoryLvl2Ids: string[];
  colorIds: string[];
  materialIds: string[];
}

export async function resolveAll(facets: {
  category: string;
  color: string;
  material?: string;
  gender?: "women" | "men" | "unisex";
}): Promise<ResolvedIds> {
  // Brand is resolved via q text injection in the cascade — not here.
  const [categoryResult, colorId, materialId] = await Promise.all([
    resolveCategoryId(facets.category, facets.gender),
    resolveColorId(facets.color),
    facets.material ? resolveMaterialId(facets.material) : Promise.resolve(null),
  ]);

  return {
    brandIds: [],
    categoryIds: categoryResult?.level === 1 ? [categoryResult.id] : [],
    categoryLvl2Ids: categoryResult?.level === 2 ? [categoryResult.id] : [],
    colorIds: colorId ? [colorId] : [],
    materialIds: materialId ? [materialId] : [],
  };
}
