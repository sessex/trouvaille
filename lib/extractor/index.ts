import { extractorCache } from "@/lib/cache";
import { extractWithClaude, type ExtractedFacetsClaude } from "./claude";
import { fetchDirectHtml, extractJsonLdBlocks } from "./jsonld";
import type { ExtractedFacets } from "@/lib/vestiaire/types";

export type ExtractionResult =
  | { success: true; facets: ExtractedFacets }
  | { success: false; error: "fetch_failed" | "extraction_failed"; reason: string };

// Minimum required fields — if Claude returns fewer than these, we fail gracefully
const REQUIRED_FIELDS: Array<keyof ExtractedFacetsClaude> = ["brand", "category", "color"];

// How long to wait for the direct HTML path before falling back to Jina.
// Server-rendered sites typically respond in 200-800ms; 2.5s is generous.
const DIRECT_RACE_TIMEOUT_MS = 2_500;

// Fetch a retail page via Jina Reader (r.jina.ai).
// Jina fetches with a real browser, bypassing bot protection, and returns
// clean markdown including image alt text / descriptions Claude can use for
// visual inference (color, material) when not stated in text.
async function fetchViaJina(url: string, signal?: AbortSignal): Promise<string> {
  const jinaUrl = `https://r.jina.ai/${url}`;
  const res = await fetch(jinaUrl, {
    headers: {
      Accept: "text/markdown",
      // Strip boilerplate before Jina returns content — smaller payload, less noise for Claude
      "X-Remove-Selector": "header, footer, nav, .nav, .header, .footer, .sidebar, [class*='navigation'], [class*='cookie'], [class*='newsletter']",
      // Don't wait forever for JS-heavy sections we don't need
      "X-Timeout": "8",
    },
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`Jina fetch failed: HTTP ${res.status}`);
  }

  return res.text();
}

// Extract compact product content from raw HTML for Claude.
// Pulls: title, og: meta tags, JSON-LD blocks, h1.
// This is enough for Claude to extract brand/category/color/material/price
// from server-rendered sites without needing Jina.
function extractDirectContent(html: string): string {
  const parts: string[] = [];

  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (titleMatch) parts.push(`Title: ${titleMatch[1].trim()}`);

  for (const [, prop, content] of html.matchAll(
    /<meta[^>]+property=["']og:([^"']+)["'][^>]+content=["']([^"']*?)["']/gi
  )) {
    if (content.trim()) parts.push(`og:${prop}: ${content.trim()}`);
  }

  for (const block of extractJsonLdBlocks(html)) {
    parts.push(block);
  }

  const h1Match = html.match(/<h1[^>]*>([^<]+)<\/h1>/i);
  if (h1Match) parts.push(`H1: ${h1Match[1].trim()}`);

  return parts.join("\n\n");
}

// Returns true if the direct content has enough structured signal for Claude
// to extract all required facets without needing Jina's browser rendering.
function hasProductSignal(content: string): boolean {
  const hasJsonLdProduct =
    content.includes('"@type"') &&
    (content.includes('"Product"') || content.includes("'Product'"));
  const hasOgTitle = content.includes("og:title") && content.length > 400;
  return hasJsonLdProduct || hasOgTitle;
}

async function fetchContent(
  url: string
): Promise<{ content: string; price: number | null }> {
  const jinaController = new AbortController();

  const directPromise = fetchDirectHtml(url);
  const jinaPromise = fetchViaJina(url, jinaController.signal);

  let timeoutId: ReturnType<typeof setTimeout>;
  const directResult = await Promise.race([
    directPromise,
    new Promise<null>((resolve) => {
      timeoutId = setTimeout(() => resolve(null), DIRECT_RACE_TIMEOUT_MS);
    }),
  ]);
  clearTimeout(timeoutId!);

  if (directResult?.html) {
    const content = extractDirectContent(directResult.html);
    if (hasProductSignal(content)) {
      // Cancel Jina — we have enough without it.
      // Suppress the resulting AbortError so it doesn't become an unhandled rejection.
      jinaController.abort();
      jinaPromise.catch(() => {});
      return { content, price: directResult.price };
    }
  }

  // Direct path timed out or lacked product signal — wait for Jina.
  // Also await the direct fetch in case it provides the price hint.
  const [jinaMarkdown, directFallback] = await Promise.all([jinaPromise, directPromise]);
  return { content: jinaMarkdown, price: directFallback?.price ?? null };
}

export async function extractFromUrl(url: string): Promise<ExtractionResult> {
  // Cache keyed on URL — 24h TTL configured in lib/cache.ts
  const cached = extractorCache.get(url);
  if (cached) return cached as ExtractionResult;

  let content: string;
  let price: number | null;
  try {
    ({ content, price } = await fetchContent(url));
  } catch (err) {
    return {
      success: false,
      error: "fetch_failed",
      reason: `Could not fetch page: ${String(err)}`,
    };
  }

  // Inject price as a hint at the top so Claude doesn't miss it even if
  // the content is truncated or the price is in a JS-rendered section.
  const contentWithHints =
    price !== null
      ? `[Structured data hint] Retail price: $${price}\n\n${content}`
      : content;

  let raw;
  try {
    raw = await extractWithClaude(contentWithHints);
  } catch (err) {
    return {
      success: false,
      error: "extraction_failed",
      reason: `Claude extraction error: ${String(err)}`,
    };
  }

  // Validate minimum required fields
  const missing = REQUIRED_FIELDS.filter((f) => !raw[f]);
  if (missing.length > 0) {
    return {
      success: false,
      error: "extraction_failed",
      reason: `Missing required fields: ${missing.join(", ")}`,
    };
  }

  // Normalize: map nullable fields from Claude schema to optional in ExtractedFacets
  const facets: ExtractedFacets = {
    brand: raw.brand,
    category: raw.category,
    color: raw.color,
    ...(raw.material ? { material: raw.material } : {}),
    ...(raw.retailPrice !== null ? { retailPrice: raw.retailPrice } : {}),
    ...(raw.gender ? { gender: raw.gender } : {}),
    ...(raw.subtitle ? { subtitle: raw.subtitle, q: raw.subtitle } : {}),
    ...(raw.tags && raw.tags.length > 0 ? { tags: raw.tags } : {}),
  };

  const result: ExtractionResult = { success: true, facets };
  extractorCache.set(url, result);
  return result;
}
