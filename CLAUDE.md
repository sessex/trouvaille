# CLAUDE.md

Guidance for AI coding agents (and humans) working in this repo.

> **Next.js version note:** this project runs Next.js 16 (App Router), which has breaking changes from earlier majors. When in doubt, check the installed docs under `node_modules/next/dist/docs/` rather than relying on memory.

## Project

**trouvaille** — paste a retail product URL (SSENSE, Farfetch, brand sites) → get ranked Vestiaire Collective matches + a "should I buy now?" recommendation grounded in sold-comp pricing.

Uses **pnpm** as the package manager.

## Commands

```bash
pnpm dev        # start Next.js dev server
pnpm build      # production build (also type-checks)
pnpm lint       # ESLint
```

No test runner is configured yet.

## Architecture

**Stack:** Next.js 16 App Router · TypeScript · Tailwind CSS v4 · Zod · `@anthropic-ai/sdk` · `lru-cache`

### API routes (all server-side)

| Route | Method | Purpose |
|---|---|---|
| `/api/extract` | POST | Fetch source HTML → Claude Sonnet 4.6 extracts structured facets |
| `/api/match` | GET | Resolve facet names → Vestiaire IDs → search → rank → return items |
| `/api/recommend` | GET | Sold-comp query → Buy/Consider/Wait verdict |

The client auto-chains extract → match on URL submit. Recommendation lazy-loads on card click only.

### `lib/` modules

- **`lib/vestiaire/client.ts`** — `searchVestiaire()`: POSTs to `https://search.vestiairecollective.com/v1/product/search`. No auth required (`x-usecase: plpStandard`). Includes a 1 req/s throttle with jitter and in-process LRU cache.
- **`lib/vestiaire/resolvers.ts`** — Maps free-text facet names (as output by Claude) to Vestiaire numeric IDs. Resolution order: LRU cache → seed tables → live Vestiaire facets API fallback. Includes alias tables for colors, materials, and categories to handle Claude's varied output vocabulary.
- **`lib/vestiaire/seed-ids.ts`** — Hardcoded known IDs (brands: Toteme, DVN, etc.; colors; materials; categories with women/men scoping).
- **`lib/vestiaire/types.ts`** — Zod schemas and TypeScript types: `VestiaireItem`, `VestiaireSearchParams`, `ExtractedFacets`.
- **`lib/cache.ts`** — Three module-scope LRU caches: `extractorCache` (24h TTL), `resolverCache` (no TTL, IDs are permanent), `searchCache` (1h TTL).

### Key Vestiaire API facts

- Prices are always **cents** — divide by 100 before display.
- Sold items: add `"stock": ["1"]` to filters, `sortBy: "recency"`.
- Category IDs are gender-scoped (`parentID`: women = `2`, men = `12`). Same category name → different IDs across genders.
- `brand.id` filter + `q` free-text are AND'd — never include brand name in `q` (returns 0 results).
- Valid `sortBy` values: `"relevance"`, `"recency"`. Price-sort params are unverified.
- Image URLs: `https://images.vestiairecollective.com/images/resized/w=500,q=75,f=auto` + `item.pictures[i].url`
- Product URLs: `https://us.vestiairecollective.com` + `item.link`

### Extraction pipeline

Claude Sonnet 4.6 is the **primary extractor** (not a fallback). The server fetches source HTML; JSON-LD parse runs first as a hint, then Claude extracts `{ brand, category, color, material, retailPrice, gender, q }`. The `q` field is 2–3 distinctive keywords (e.g. "double-breasted", "pinstripe") — never the brand name, never terms already captured by structured facets.

### Matching + relaxation

Tiered relaxation cascade: strict (brand + category + color + material + `q`) → drop `q` → expand color alternates → drop material → drop brand (only in "All brands" mode). First tier with `totalHits ≥ 10` wins. Strict items appear first in merged results, deduped by ID. `activeCount` comes from `paginationStats.totalHits` — no extra API call.

### Path alias

`@/` resolves to the repo root (configured in `tsconfig.json`). Use it for all internal imports.
