# trouvaille — Product & Design Notes

## Problem
Shopping resale is time-consuming and opaque. You find an item at retail, then manually search resale sites with no way to know whether a listing is actually a good deal versus the market.

## Solution
Paste a retail product URL → ranked Vestiaire matches + a data-driven "should I buy now?" recommendation grounded in real sold-comp pricing.

## Example
"I love this $1,470 Dries Van Noten blazer on SSENSE. Show me what's on Vestiaire — and tell me if the deal is actually good."

---

## Core flow

1. Paste retail URL (SSENSE / Farfetch / brand .com) + optional size + optional brand scope
2. Claude extracts: brand, category, color, material, retail price, gender + distinctive keywords (`q`)
3. Vestiaire results matched + ranked by value (savings % vs retail)
4. Results grid: image, name, designer, size, price, savings %
5. Click card → detail panel: full details + "Should I buy?" verdict
6. Click CTA → Vestiaire listing opens in new tab

---

## Features

### Search input
- URL paste field (primary)
- Optional: size multi-select
- Optional: brand scope toggle ("Only [Brand]" / "All brands")
- Params fixed at search time — new search to change

### Extraction
- Claude reads fetched HTML, outputs structured facets
- Fields: brand, category, color (+ alternates), material, retailPrice, gender, `q`
- `q`: 2–3 distinctive descriptive keywords from product copy (e.g. "double breasted", "pinstripe"). Terms not already covered by a structured facet. Brand name never included — AND semantics with the `brand.id` filter would zero results.
- JSON-LD parsed first as a hint; Claude validates and enriches
- If Claude returns < 3 fields, surface an extraction error state

### Results grid
- Ranked server-side by value score (not surfaced to the user)
- Section divider: strict matches above / close matches below
- Card fields: image · name · designer · size · Vestiaire price · savings % vs retail

### Detail panel
- Opens on card click; results list narrows, stays scrollable
- Top: larger image, name, designer, condition, size, seller badge
- Middle: "Should I buy?" — verdict (BUY / CONSIDER / WAIT / INSUFFICIENT DATA), confidence label, sold-comp context sentence. Loads async with a skeleton.
- Bottom (sticky): "View on Vestiaire →" CTA

### Buy-now recommendation
- Sold-comp baseline: recent sold items in the same cohort via Vestiaire's `sold:["1"]` filter
- Cohort cascade (pick the strictest tier with n ≥ 5):
  - Tier A: brand + category + color (+ alternates) + material
  - Tier B: brand + category + color (+ alternates)
  - Tier C: brand + category
  - Below n = 5: "Insufficient data" badge
- Verdict: price position vs the sold distribution (p25 / median / p75) + velocity (sold/active ratio)
- Confidence: high (n ≥ 30) · medium (n ≥ 10) · low (n < 10)
- Active count sourced from the match response — no extra API call

---

## Out of scope (for now)
- Auth, accounts, saved searches, price alerts
- Post-search filter editing (chip row)
- Multi-marketplace fanout (TheRealReal, Grailed, Depop)
- Image / screenshot upload
- Visual similarity via embeddings
- Checkout / price negotiation
- Similar-brands adjacency table

---

## What good looks like
- Pasting a retail URL returns strict + close matches within a few seconds
- Brand, category, and color are extracted correctly from the source page
- The buy-now recommendation surfaces cohort context (sample size and confidence)
- An "Insufficient data" badge appears instead of a weak verdict when comps are thin
- Click-through to the Vestiaire listing works

---

## Known risks & mitigations

| Risk | Likelihood | Mitigation |
|---|---|---|
| Cloudflare blocks datacenter (Vercel) egress IPs | Medium | Vestiaire search runs browser-side (real user IP). Realistic headers, throttle, and cache on the server-side resolver path. |
| Extractor fails on JS-rendered sites | Medium | Known gap. Claude handles static HTML well; surface an extraction error state otherwise. |
| Sold cohort too small for a recommendation | High | Cascading tier fallback; "Insufficient data" badge when all tiers are thin. |
| Vestiaire changes its API | Low | Pinned to the `/v1/` endpoint; matching is defensive about missing fields. |
| Rate limiting under load | Low | In-process cache + 1 req/s throttle with jitter. |
| Sale date is approximate (`createdAt` proxy) | Certain | Disclosed in the UI: "recently sold, dates approximate." |
