/**
 * Tiered relaxation cascade for Vestiaire search.
 *
 * Tiers (in order):
 *   1. brand + category + color + material + q      (strict)
 *   2. brand + category + color + material           (drop q)
 *   3. brand + category + color alternates           (expand color, drop material)
 *   4. brand + category                              (drop color)
 *   5. category + color + q                          (drop brand — allBrands mode only)
 *
 * Consecutive identical tiers are deduplicated (e.g. if q is absent, tier 1 = tier 2).
 * First tier with totalHits ≥ MIN_HITS_TO_WIN wins.
 */

import type { VestiaireItem } from "@/lib/vestiaire/types";
import { MIN_HITS_TO_WIN } from "./thresholds";

// ─── Color alternates map ─────────────────────────────────────────────────────
// Keyed by Vestiaire color ID. Values include the original color + visually similar ones.
// IDs from seed-ids.ts: Black=14, White=1, Beige=2, Yellow=3, Orange=4, Pink=5,
// Red=6, Purple=7, Brown=8, Blue=9, Green=11, Khaki=12, Grey=13, Black=14,
// Silver=15, Gold=16, Multicolour=17, Navy=224, Ecru=219, Burgundy=220,
// Metallic=221, Camel=222, Turquoise=225, Charcoal=53
const COLOR_ALTERNATES: Record<string, string[]> = {
  "14": ["14", "13", "53"],      // Black → Black, Grey, Charcoal
  "13": ["13", "14", "53"],      // Grey → Grey, Black, Charcoal
  "53": ["53", "13", "14"],      // Charcoal → Charcoal, Grey, Black
  "9":  ["9", "224"],            // Blue → Blue, Navy
  "224": ["224", "9", "14"],     // Navy → Navy, Blue, Black
  "2":  ["2", "219", "222"],     // Beige → Beige, Ecru, Camel
  "219": ["219", "2", "222"],    // Ecru → Ecru, Beige, Camel
  "222": ["222", "2", "219"],    // Camel → Camel, Beige, Ecru
  "1":  ["1", "219", "2"],       // White → White, Ecru, Beige
  "8":  ["8", "222"],            // Brown → Brown, Camel
  "11": ["11", "12"],            // Green → Green, Khaki
  "12": ["12", "11"],            // Khaki → Khaki, Green
  "6":  ["6", "220"],            // Red → Red, Burgundy
  "220": ["220", "6"],           // Burgundy → Burgundy, Red
  "16": ["16", "15", "221"],     // Gold → Gold, Silver, Metallic
  "15": ["15", "16", "221"],     // Silver → Silver, Gold, Metallic
  "221": ["221", "15", "16"],    // Metallic → Metallic, Silver, Gold
  "225": ["225", "9"],           // Turquoise → Turquoise, Blue
};

function expandColorAlternates(colorIds: string[]): string[] {
  const result = new Set(colorIds);
  for (const id of colorIds) {
    for (const alt of COLOR_ALTERNATES[id] ?? []) {
      result.add(alt);
    }
  }
  return [...result];
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ResolvedIds {
  brandIds: string[];
  categoryIds: string[];
  categoryLvl2Ids: string[];
  colorIds: string[];
  materialIds: string[];
}

interface TierParams {
  brandIds: string[];
  categoryIds: string[];
  categoryLvl2Ids: string[];
  colorIds: string[];
  materialIds: string[];
  q?: string;
}

export interface SearchResult {
  items: VestiaireItem[];
  soldItems: VestiaireItem[];
  totalHits: number;
}

export type SearchFn = (
  params: TierParams,
  signal: AbortSignal
) => Promise<SearchResult>;

export interface CascadeResult {
  /** Items from the strict tier (tier 1, possibly empty). */
  strictItems: VestiaireItem[];
  /** Items from the winning relaxed tier, deduped against strictItems. */
  closeItems: VestiaireItem[];
  /** paginationStats.totalHits from the winning tier. */
  activeCount: number;
  /** Sold items collected across all tiers, deduped by id. */
  soldItems: VestiaireItem[];
}

// ─── Tier builder ─────────────────────────────────────────────────────────────

function tierKey(t: TierParams): string {
  return JSON.stringify({
    b: [...t.brandIds].sort(),
    c: [...t.categoryIds].sort(),
    c2: [...t.categoryLvl2Ids].sort(),
    col: [...t.colorIds].sort(),
    m: [...t.materialIds].sort(),
    q: t.q ?? null,
  });
}

function buildTiers(
  ids: ResolvedIds,
  q: string | undefined,
  allBrands: boolean,
  brandName?: string
): TierParams[] {
  const colorAlts = expandColorAlternates(ids.colorIds);

  // Always inject brand name into q — brand.id resolution is blocked server-side (CF WAF).
  // brandQ persists across all tiers as the brand filter; original q drops at Tier 2.
  // Must NOT set brandIds when using brand name in q — they AND together and return 0 results.
  const brandQ = !allBrands && brandName ? brandName : undefined;
  const mergeQ = (tierQ: string | undefined) =>
    [brandQ, tierQ].filter(Boolean).join(" ") || undefined;

  const candidates: TierParams[] = [
    // Tier 1: strict — brand + category + color + material + q
    {
      brandIds: ids.brandIds,
      categoryIds: ids.categoryIds,
      categoryLvl2Ids: ids.categoryLvl2Ids,
      colorIds: ids.colorIds,
      materialIds: ids.materialIds,
      q: mergeQ(q),
    },
    // Tier 2: drop original q (brandQ persists as brand stand-in)
    {
      brandIds: ids.brandIds,
      categoryIds: ids.categoryIds,
      categoryLvl2Ids: ids.categoryLvl2Ids,
      colorIds: ids.colorIds,
      materialIds: ids.materialIds,
      q: mergeQ(undefined),
    },
    // Tier 3: expand color alternates, drop material
    {
      brandIds: ids.brandIds,
      categoryIds: ids.categoryIds,
      categoryLvl2Ids: ids.categoryLvl2Ids,
      colorIds: colorAlts,
      materialIds: [],
      q: mergeQ(undefined),
    },
    // Tier 4: drop color
    {
      brandIds: ids.brandIds,
      categoryIds: ids.categoryIds,
      categoryLvl2Ids: ids.categoryLvl2Ids,
      colorIds: [],
      materialIds: [],
      q: mergeQ(undefined),
    },
  ];

  if (allBrands) {
    // Tier 5: drop brand (never inject brandQ here — this tier is intentionally brandless)
    candidates.push({
      brandIds: [],
      categoryIds: ids.categoryIds,
      categoryLvl2Ids: ids.categoryLvl2Ids,
      colorIds: ids.colorIds,
      materialIds: [],
      q,
    });
  }

  // Deduplicate consecutive identical tiers (e.g. q absent → tier1 = tier2)
  const seen = new Set<string>();
  const tiers: TierParams[] = [];
  for (const t of candidates) {
    const k = tierKey(t);
    if (!seen.has(k)) {
      seen.add(k);
      tiers.push(t);
    }
  }
  return tiers;
}

// ─── Cascade runner ───────────────────────────────────────────────────────────

export async function runRelaxationCascade(
  resolvedIds: ResolvedIds,
  q: string | undefined,
  allBrands: boolean,
  searchFn: SearchFn,
  signal: AbortSignal,
  brandName?: string
): Promise<CascadeResult> {
  const tiers = buildTiers(resolvedIds, q, allBrands, brandName);

  // Run the first tier to get strict items
  const firstResult = await searchFn(tiers[0], signal);
  const strictItems = firstResult.items;

  // Accumulate sold items across all tiers, deduped by id
  const soldMap = new Map<string, VestiaireItem>(
    firstResult.soldItems.map((i) => [i.id, i])
  );

  // Strict tier wins immediately
  if (firstResult.totalHits >= MIN_HITS_TO_WIN) {
    return { strictItems, closeItems: [], activeCount: firstResult.totalHits, soldItems: [...soldMap.values()] };
  }

  // Run remaining tiers until one wins
  const strictIds = new Set(strictItems.map((i) => i.id));
  let bestResult = firstResult;

  for (let i = 1; i < tiers.length; i++) {
    const result = await searchFn(tiers[i], signal);
    for (const s of result.soldItems) soldMap.set(s.id, s);

    if (result.totalHits > bestResult.totalHits) {
      bestResult = result;
    }

    if (result.totalHits >= MIN_HITS_TO_WIN) {
      const closeItems = result.items.filter((item) => !strictIds.has(item.id));
      return { strictItems, closeItems, activeCount: result.totalHits, soldItems: [...soldMap.values()] };
    }
  }

  // No tier won — return strict items + best relaxed tier items (deduped)
  const closeItems = bestResult.items.filter((item) => !strictIds.has(item.id));
  return { strictItems, closeItems, activeCount: bestResult.totalHits, soldItems: [...soldMap.values()] };
}
