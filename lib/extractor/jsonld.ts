/**
 * JSON-LD structured data extraction for product price.
 * Tries a direct fetch of the retail URL with browser-like headers.
 * Fails silently — price is a hint, not required.
 */

function extractPriceFromSchema(schema: unknown): number | null {
  if (!schema || typeof schema !== "object") return null;
  const obj = schema as Record<string, unknown>;

  // Handle @graph arrays (common on Bloomingdale's, Nordstrom, etc.)
  if (Array.isArray(obj["@graph"])) {
    for (const item of obj["@graph"] as unknown[]) {
      const price = extractPriceFromSchema(item);
      if (price !== null) return price;
    }
  }

  const type = obj["@type"];
  const isProduct =
    type === "Product" || (Array.isArray(type) && type.includes("Product"));

  if (isProduct) {
    const offers = obj["offers"];
    if (offers && typeof offers === "object") {
      const o = offers as Record<string, unknown>;
      // Try price, then lowPrice (AggregateOffer)
      const raw = o["price"] ?? o["lowPrice"];
      if (raw !== null && raw !== undefined) {
        const num = typeof raw === "number" ? raw : parseFloat(String(raw));
        if (!isNaN(num) && num > 0) return num;
      }
    }
  }

  return null;
}

export function extractJsonLdBlocks(html: string): string[] {
  return [
    ...html.matchAll(
      /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    ),
  ].map(([, content]) => content.trim());
}

export function extractPriceFromHtml(html: string): number | null {
  for (const content of extractJsonLdBlocks(html)) {
    try {
      const data: unknown = JSON.parse(content);
      const schemas = Array.isArray(data) ? data : [data];
      for (const schema of schemas) {
        const price = extractPriceFromSchema(schema);
        if (price !== null) return price;
      }
    } catch {
      // Malformed JSON-LD — skip
    }
  }

  return null;
}

const DIRECT_FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

/**
 * Fetch the retail URL directly (no browser). Returns raw HTML + extracted price.
 * Fast for server-rendered sites; returns null html on bot block or network error.
 */
export async function fetchDirectHtml(
  url: string,
  signal?: AbortSignal
): Promise<{ html: string | null; price: number | null }> {
  try {
    const res = await fetch(url, {
      headers: DIRECT_FETCH_HEADERS,
      signal: signal ?? AbortSignal.timeout(8_000),
    });

    if (!res.ok) return { html: null, price: null };

    const html = await res.text();
    const price = extractPriceFromHtml(html);
    return { html, price };
  } catch {
    return { html: null, price: null };
  }
}

