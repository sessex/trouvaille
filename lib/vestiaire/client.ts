import { searchCache } from "@/lib/cache";
import type { VestiaireSearchParams } from "./types";
import { VestiaireSearchResponseSchema, parseVestiaireItems } from "./types";
import type { VestiaireItem } from "./types";
import { VESTIAIRE_SEARCH_URL as SEARCH_URL, buildSearchBody } from "./search-body";

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "x-usecase": "plpStandard",
    Origin: "https://us.vestiairecollective.com",
    Referer: "https://us.vestiairecollective.com/",
    "User-Agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
  };
  if (process.env.VESTIAIRE_CF_COOKIES) {
    headers["Cookie"] = process.env.VESTIAIRE_CF_COOKIES;
  }
  return headers;
}

function buildCacheKey(params: VestiaireSearchParams): string {
  const facetParts = [
    ...(params.brandIds ?? []).map((id) => `b:${id}`),
    ...(params.categoryIds ?? []).map((id) => `c:${id}`),
    ...(params.colorIds ?? []).map((id) => `col:${id}`),
    ...(params.materialIds ?? []).map((id) => `m:${id}`),
  ].sort();
  return [
    ...facetParts,
    params.q ? `q:${params.q}` : "",
    params.sold ? "sold:1" : "sold:0",
  ]
    .filter(Boolean)
    .join("|");
}

// Simple 1 req/s throttle with jitter
let lastRequestAt = 0;
async function throttle() {
  const now = Date.now();
  const elapsed = now - lastRequestAt;
  const minDelay = 1000 + Math.random() * 300; // 1000–1300ms
  if (elapsed < minDelay) {
    await new Promise((r) => setTimeout(r, minDelay - elapsed));
  }
  lastRequestAt = Date.now();
}

export interface SearchResult {
  items: VestiaireItem[];
  totalHits: number;
}

export async function searchVestiaire(
  params: VestiaireSearchParams
): Promise<SearchResult> {
  const cacheKey = buildCacheKey(params);
  const cached = searchCache.get(cacheKey);
  if (cached) return cached as SearchResult;

  await throttle();

  const body = buildSearchBody(params);
  const res = await fetch(SEARCH_URL, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Vestiaire API error: ${res.status} ${res.statusText}`);
  }

  const json = await res.json();
  const parsed = VestiaireSearchResponseSchema.safeParse(json);

  if (!parsed.success) {
    throw new Error(`Vestiaire response parse error: ${parsed.error.message}`);
  }

  const items = parseVestiaireItems(parsed.data.items ?? []);

  const result: SearchResult = {
    items,
    totalHits: parsed.data.paginationStats?.totalHits ?? items.length,
  };

  searchCache.set(cacheKey, result);
  return result;
}

export async function resolveIdByName(
  field: "brand" | "color" | "materialLvl0" | "categoryLvl1" | "categoryLvl2",
  name: string
): Promise<string | null> {
  const res = await fetch(SEARCH_URL, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({
      pagination: { offset: 0, limit: 1 },
      fields: ["name"],
      q: name,
      sortBy: "relevance",
      filters: {},
      locale: { country: "US", currency: "USD", language: "us", sizeType: "US" },
      facets: { fields: [field] },
    }),
  });

  if (!res.ok) {
    console.warn(`[resolveIdByName] ${field}="${name}" HTTP ${res.status}`);
    return null;
  }

  const json = await res.json();
  const values: Array<{ id: string; name: string }> =
    json?.facets?.fields?.[field] ?? [];

  const match = values.find(
    (v) => v.name.toLowerCase() === name.toLowerCase()
  );
  const id = match?.id ?? values[0]?.id ?? null;
  console.log(`[resolveIdByName] ${field}="${name}" → ${values.length} candidates → id=${id}`);
  return id;
}
