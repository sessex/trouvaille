# trouvaille

**Drop the link. Find the deal.**

Paste a retail product URL (SSENSE, Farfetch, a brand's own site) and _trouvaille_ surfaces the best matching listings on [Vestiaire Collective](https://www.vestiairecollective.com/) — ranked by value and paired with a data-grounded "should I buy now?" verdict based on what similar items have actually **sold** for.

> _trouvaille_ (French) — "a lucky find."

🔗 **Live:** [trouv.vercel.app](https://trouv.vercel.app/)

---

## How it works

1. **Paste a retail URL.** The page is fetched server-side and Claude extracts structured facets — brand, category, color, material, retail price, gender — plus 2–3 distinctive keywords.
2. **Match on Vestiaire.** Those facets resolve to Vestiaire's internal filter IDs and drive a search against its (undocumented) product-search API. A tiered relaxation cascade widens the query until enough results come back.
3. **Rank by value.** Listings are scored on savings vs. retail, item condition, and seller signals — strict matches first, close matches below.
4. **Should you buy?** Click a result and _trouvaille_ pulls **sold** comparables for the same brand + category, then returns a **BUY / CONSIDER / WAIT** verdict with a confidence level scaled to the sample size.

## Features

- **URL-driven extraction** — one paste, one gesture. No manual filtering.
- **Reverse-engineered Vestiaire search** — no scraping, no auth; talks directly to the product-search API.
- **Sold-comp recommendations** — the verdict is grounded in real secondary-market sale prices, not retail.
- **Relaxation cascade** — automatically loosens constraints (drop keywords → expand color → drop material → widen brand) until results appear.
- **Responsive UI** — results grid on desktop, mobile bottom-sheet detail view.

## Tech stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Zod · `@anthropic-ai/sdk` · in-process LRU cache · deployed on Vercel.

## Getting started

Requires [pnpm](https://pnpm.io/) and an [Anthropic API key](https://console.anthropic.com/).

```bash
pnpm install
cp .env.example .env      # then add your ANTHROPIC_API_KEY
pnpm dev                  # http://localhost:3000
```

Other commands:

```bash
pnpm build   # production build (also type-checks)
pnpm lint    # ESLint
```

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | yes | Claude extraction of product facets from source HTML |
| `NEXT_PUBLIC_SHOW_RECOMMENDATION` | no | Set to `false` to hide the "Should you buy?" section (default `true`) |

## Architecture

A deeper write-up lives in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). The short version:

- **Three internal API routes** — `/api/extract` (Claude facet extraction), `/api/match` (facet-name → Vestiaire-ID resolution), `/api/recommend` (sold-comp verdict).
- **The Vestiaire search runs in the browser.** Vestiaire's WAF blocks datacenter IPs, so the actual product search is fired from the client (a real user IP); ID resolution and caching stay server-side. This is the production design, not a workaround.
- **No database.** Stateless, with three module-scope LRU caches (extraction, ID resolution, search results).

## Notes & limitations

- Recommendations depend on there being enough recent sold comps in the same cohort; below ~5 comps no verdict is shown rather than a bad one.
- Vestiaire's search API is undocumented and unversioned in practice — shape changes could break matching.
- Prices from Vestiaire are in cents; matching is heuristic and won't always find the exact item.

Built as a personal project exploring AI-assisted product extraction and reverse-engineered marketplace search.
