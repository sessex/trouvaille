import { LRUCache } from "lru-cache";

// Extractor cache: URL → ExtractedFacets, 24h TTL
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const extractorCache = new LRUCache<string, any>({
  max: 200,
  ttl: 1000 * 60 * 60 * 24,
});

// ID resolver cache: "brand:toteme" → "7227", permanent (IDs don't change)
export const resolverCache = new LRUCache<string, string>({
  max: 2000,
});

// Search cache: sorted facet tuple + q + sold flag → search results, 1h TTL
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const searchCache = new LRUCache<string, any>({
  max: 500,
  ttl: 1000 * 60 * 60,
});
