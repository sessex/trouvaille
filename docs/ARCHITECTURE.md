# Architecture

## Overview
Next.js 16 monorepo. Client → 3 internal API route handlers + direct browser fetch → Vestiaire search API + Claude API. No DB. Stateless. In-process LRU cache on Vercel warm invocations.

**Key architectural decision:** The Vestiaire search call runs in the browser via `useVestiaireSearch`. The fetch originates from the user's IP regardless of where Next.js is deployed, so Cloudflare never sees a server IP. This is the production architecture — not a workaround. ID resolution stays server-side where the seed tables and LRU cache live.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router) + TypeScript |
| Styling | Tailwind CSS + shadcn/ui |
| LLM | Claude Sonnet 4.6 (extraction) |
| Validation | Zod (route handler inputs + extractor output) |
| Cache | In-process LRU (module-scope) |
| Deploy | Vercel (single target) |

---

## Repo Structure

```
├── app/
│   ├── page.tsx                      # Client component shell (uses useVestiaireSearch)
│   ├── layout.tsx
│   ├── _components/
│   │   ├── SearchForm.tsx            # "use client" — URL input, size, brand scope
│   │   ├── TopBar.tsx                # Locked extracted item header post-search
│   │   ├── ResultsGrid.tsx           # Results list + strict/close section divider
│   │   ├── ResultCard.tsx            # image · name · designer · size · price · savings %
│   │   └── DetailPanel.tsx           # "use client" — right panel, async recommendation
│   └── api/
│       ├── extract/route.ts          # POST — Claude extraction
│       ├── match/route.ts            # GET — resolve facet names → IDs only (no search)
│       └── recommend/route.ts        # GET — sold comps → verdict
├── hooks/
│   └── useVestiaireSearch.ts         # Browser-side Vestiaire search (bypasses Cloudflare)
├── lib/
│   ├── vestiaire/
│   │   ├── client.ts                 # searchVestiaire(), resolveIdByName() — server-only
│   │   ├── search-body.ts            # buildSearchBody(), URL, fields — client-safe
│   │   ├── resolvers.ts              # brand/category/color/material name → Vestiaire ID
│   │   ├── seed-ids.ts               # Known ID mappings (brand, category, color, material)
│   │   └── types.ts                  # Zod schemas + TS types
│   ├── extractor/
│   │   ├── claude.ts                 # Claude primary extraction
│   │   ├── jsonld.ts                 # JSON-LD hint parser
│   │   └── index.ts                  # Orchestration: fetch HTML → hints → Claude → Zod
│   ├── matcher/
│   │   ├── rank.ts                   # Value score computation
│   │   ├── relax.ts                  # Tiered relaxation logic
│   │   └── thresholds.ts             # Tunable verdict constants
│   └── cache.ts                      # LRU singleton
```

---

## Key Directories

| Path | Purpose |
|---|---|
| `app/api/` | Internal route handlers. POST/GET. Zod-validated in, typed response out. |
| `hooks/` | Client-side React hooks. `useVestiaireSearch` does the actual Vestiaire fetch from the browser. |
| `lib/vestiaire/` | Vestiaire API client + ID resolution. `client.ts` is server-only. `search-body.ts` is client-safe. |
| `lib/extractor/` | Claude-primary extraction pipeline. JSON-LD as hint only. |
| `lib/matcher/` | Value scoring + tiered relaxation. Pure functions. Thresholds externalized. |

---

## Page Routes

| Route | Description |
|---|---|
| `/` | Single page. Initial state: centered search form. Post-search: locked top bar + results grid + right panel. |

---

## API Routes

### Reverse-Engineered Vestiaire Endpoints

**Endpoint:** `POST https://search.vestiairecollective.com/v1/product/search`

```
Content-Type: application/json
x-usecase: plpStandard
```

No auth required. Verified: stripped all user/session headers, cold replay returns real items.

**Request shape (verified):**
```json
{
  "pagination": { "offset": 0, "limit": 60 },
  "fields": ["name","brand","price","discount","link","pictures","seller","colors","size","stock","dutyFree"],
  "sortBy": "relevance",
  "q": "double breasted",
  "filters": {
    "brand.id": ["217"],
    "categoryLvl1.id": ["21"],
    "color.id": ["219"],
    "materialLvl0.id": ["2"],
    "sold": ["1"]
  },
  "locale": { "country": "US", "currency": "USD", "language": "us", "sizeType": "US" },
  "facets": {
    "fields": ["brand","color","materialLvl0","categoryLvl1","condition"],
    "stats": ["price"]
  }
}
```

**Key behaviors:**
- `sold: ["1"]` → sold items (comp baseline). `sold: ["0"]` or omit → active listings.
- `filters.*` values always arrays. Multi-value = OR (e.g. multiple color IDs).
- All IDs are strings. Discover via `facets.fields` in any response.
- Valid `sortBy`: `"relevance"`, `"recency"`. Price sort not confirmed — sort client-side.
- `pagination.limit` tested to 60. Treat as ceiling.
- Price always in cents. Divide by 100 before display.
- `q` + `filters` are AND'd. `q:"toteme"` + `brand.id:["217"]` (DVN) → 0 results. Never include brand name in `q`.
- `q` searches item name + description full-text. Multi-word raw strings work (`"double breasted"`). No fuzzy matching — misspellings silently return 0. Omit key entirely when empty; do not send `q: ""`.
- Omit `q` from sold-comp queries — keyword specificity shrinks already-small cohorts.

**Image URL resolution:** `https://images.vestiairecollective.com/images/resized/w=500,q=75,f=auto` + `item.pictures[0].url`

Note: The API returns `pictures` as an array of plain strings (e.g. `"/produit/65626252-1_2.jpg"`). `VestiaireItemSchema` normalizes these to `{ url: string }` objects via a Zod transform so the image URL pattern above holds consistently.

**Product URL resolution:** `https://us.vestiairecollective.com` + `item.link`

### Internal Endpoints

| Route | Method | Input | Output |
|---|---|---|---|
| `/api/extract` | POST | `{ url: string }` | `ExtractedFacets` |
| `/api/match` | GET | `?brand&category&color&material?&q?&allBrands?` | `{ resolvedIds, q }` — IDs only, no search |
| `/api/recommend` | GET | `?brandId&categoryId&colorIds&materialId&currentPrice&activeCount` | `Recommendation` |

**Note:** `/api/match` no longer calls Vestiaire. It resolves facet names → numeric IDs server-side (seed tables + LRU cache), then returns those IDs for the client to use. The actual Vestiaire search POST is made by `useVestiaireSearch` directly from the browser.

### Client-side Vestiaire search

`hooks/useVestiaireSearch(facets)` is the entry point for search results:

1. `GET /api/match?...` → `{ resolvedIds, q }` (server resolves names to IDs)
2. `POST https://search.vestiairecollective.com/v1/product/search` directly from the browser

The browser fetch bypasses Cloudflare's block on Vercel serverless IPs — user IPs are trusted. CORS is permissive on Vestiaire's search endpoint (verified). For local dev, a `VESTIAIRE_CF_COOKIES` env var can be added to `client.ts` for the resolver fallback path (brands not in seed), but the main search path requires no cookies.

---

## Data Model

### ExtractedFacets
```ts
{
  brand: string
  category: string
  color: { value: string; alternates: string[] }
  material: string | null
  retailPrice: number                    // cents
  gender: 'women' | 'men'
  parentID: 2 | 12                       // Vestiaire category gender scope (women=2, men=12)
  q: string | null                       // 2–3 distinctive keywords from product description
                                         // e.g. "double breasted pinstripe". Brand name excluded —
                                         // AND'd with brand.id filter → 0 results if included.
}
```

### VestiaireItem
```ts
// As returned by the API (post Zod parse + normalize):
{
  id: string                             // API sends number; coerced to string by schema
  brand: { id: string; name: string }   // same coercion
  name: string
  price: { cents: number; currency: string }
  discount: { cents: number; currency: string }
  colors: { id: string; name: string }[] // id coerced from number
  size: { name: string }
  pictures: { url: string }[]            // API sends string[]; schema normalizes to {url}[]
  link: string
  seller: { id: string; badge: string }
  dutyFree: boolean
  condition: { id: string; name: string }
}
```

### Recommendation
```ts
{
  verdict: 'BUY' | 'CONSIDER' | 'WAIT' | 'INSUFFICIENT_DATA'
  confidence: 'high' | 'medium' | 'low'
  soldStats: { n: number; median: number; p25: number; p75: number }
  activeCount: number
  velocity: number                       // soldCount / max(activeCount, 1)
  reason: string
}
```

### ValueScore (internal, not surfaced)
```ts
savings    = (retailPrice - vestiairePrice) / retailPrice
condition  = { "Never worn": 1.0, "Very good": 0.85, "Good": 0.7, "Fair": 0.5 }
sellerBonus = badge === "Expert" ? 0.1 : isOfficialStore ? 0.15 : 0
dutyPenalty = dutyFree ? 0 : -0.05
score = (savings * 0.6) + (condition * 0.3) + sellerBonus + dutyPenalty
```

---

## Data Flow

```
User submits URL + opts (size?, brandScope)
  │
  ├─▶ POST /api/extract
  │     fetch source HTML (server-side)
  │     JSON-LD parse → hints
  │     Claude Sonnet 4.6 (HTML + hints + Vestiaire vocab examples)
  │     Zod validate → ExtractedFacets
  │
  ├─▶ GET /api/match (server-side — ID resolution only)
  │     resolve facet names → Vestiaire IDs (seed tables + LRU cache)
  │     return { resolvedIds: { brandIds, categoryIds, colorIds, materialIds }, q }
  │
  └─▶ useVestiaireSearch hook (browser-side — direct Vestiaire fetch)
        POST search.vestiairecollective.com with resolved IDs (user IP, not Vercel IP)
        tiered search with relaxation cascade (Phase 3):
          1. strict (brand + category + color + material + q)
          2. drop q                          ← first relaxation: free-text vocab mismatch
          3. expand color via alternates
          4. drop material
          5. drop brand filter (if "All brands" mode)
        pick tier with totalHits ≥ 10
        merge strict items first, top-up from relaxed (dedup by id)
        rank by value score
        return items + strictCount + closeCount + activeCount (paginationStats.totalHits)

Render: top bar (extracted item) + results grid

User clicks result card
  │
  └─▶ GET /api/recommend
        cascade sold cohort tiers until n ≥ 5:
          Tier A: brand + category + color + material
          Tier B: brand + category + color
          Tier C: brand + category
        sold: ["1"], sortBy: "recency", limit: 60
        compute p25 / median / p75 from fetched items
        velocity = soldCount / activeCount (activeCount from match response)
        verdict logic against thresholds.ts constants
        return Recommendation

Render: right panel verdict + sold-comp context + sticky CTA
```

---

## Architectural Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Monorepo, single deploy | Next.js App Router on Vercel | Route handlers = backend. No second deploy target. |
| Vestiaire search in browser | `useVestiaireSearch` hook, not a route handler | Browser fetch originates from the user's IP regardless of deployment environment — localhost, Vercel, anywhere. Cloudflare never sees a server IP. CORS is permissive on the search endpoint — verified from localhost:3000 in a real browser. |
| ID resolution stays server-side | `/api/match` returns IDs only | Seed tables are large and shouldn't be bundled client-side. LRU cache lives in the Node.js process. Resolver fallback uses cookie injection for local dev. |
| Claude as primary extractor | Not a fallback tier | JS-rendered sites, vocabulary precision, confidence output. JSON-LD is a hint, not a tier. |
| No browser MCP | Server-side HTML fetch | Requires always-on browser service → kills single-deploy advantage. JS-rendered = known v1 gap. |
| `/api/match` as GET route handler | Not a Server Action | Cacheable by Next.js. Reusable independently of extract (future chip editing, new searches). Zod-safe. |
| Recommendation lazy on card click | Not eager on page load | Faster initial load. Only pays Claude/Vestiaire cost for cards user actually inspects. |
| Active count from match response | Not a second API call | `paginationStats.totalHits` already provides active count. Eliminates one round-trip per recommendation. |
| Brand "All brands" mode | Drop `brand.id` filter entirely | Replaces static adjacency table. Simpler, more powerful, zero maintenance. |
| No chip row (v1) | Cut entirely | If Claude extracts correctly, users shouldn't need to correct filters manually. |
| `q` extracted by Claude | 2–3 distinctive keywords, not brand name | Mimics Vestiaire site search. AND semantics with `brand.id` — brand name in `q` zeroes results. Drop `q` first in relaxation cascade (vocab mismatch > facet mismatch). Never pass `q` to sold-comp queries. |
| Thresholds externalized | `lib/matcher/thresholds.ts` | Tune empirically against golden fixtures. Not hardcoded. |
| In-process LRU | Not Vercel KV | Zero config, free tier, good enough at this scale. Swap path is ~5 lines. |

---

## Known Risks & Constraints

| Risk | Severity | Mitigation |
|---|---|---|
| Cloudflare blocks Vercel egress IP | ~~High~~ **Resolved** | Vestiaire search moved to browser-side fetch (`useVestiaireSearch`). User IPs are trusted. CORS verified permissive. Resolver fallback (`resolveIdByName`) still runs server-side but only for brands not in seed — use `VESTIAIRE_CF_COOKIES` locally if needed. |
| Sold cohort n < 5 (strict filters) | High | Cascading tier fallback (A → B → C). "Insufficient data" badge when all tiers fail. |
| JS-rendered source sites | Medium | Known v1 gap. Claude handles static HTML. Surface extraction error state gracefully. |
| LRU cache lost on cold Vercel start | Medium | Acceptable — first request re-warms the cache; swap to a shared store (e.g. Vercel KV) if this becomes a problem. |
| `sortBy: price_asc/desc` unverified | Low | Sort client-side from relevance fetch. Avoid unverified sort params. |
| Sale date approximate | Certain | Use `createdAt` as proxy. Disclose in UI: "recently sold, dates approximate." Never claim exact sale date. |
| Size filter shrinks sold comps | High | Size only applied to active results filter. NOT propagated to sold-comp baseline. Document in recommendation card tooltip. |
