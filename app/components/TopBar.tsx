"use client";

import type { ExtractedFacets } from "@/lib/vestiaire/types";

interface TopBarProps {
  facets: ExtractedFacets;
  sourceUrl: string;
  onBack: () => void;
  condensed?: boolean;
}

export function TopBar({ facets, sourceUrl, onBack, condensed = false }: TopBarProps) {
  const title = facets.subtitle ?? `${facets.color} ${facets.category}`;

  return (
    <div className="w-full">
      <div className="mx-auto px-6 pt-5 pb-0">

        {/* Back link */}
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.12em] uppercase text-[#999] hover:text-[#1A1A1A] transition-colors duration-150 cursor-pointer mb-4"
          aria-label="Back to search"
        >
          <svg width="12" height="10" viewBox="0 0 12 10" fill="none" aria-hidden="true">
            <path
              d="M11 5H1M5 1L1 5l4 4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Back to search</span>
        </button>

        {/* Brand eyebrow — always visible */}
        <p className="text-[11px] font-medium tracking-[0.15em] uppercase text-[#737373] mb-2">
          {facets.brand}
        </p>

        {/* Title row — always visible, retail price fades in when condensed */}
        <div className="flex items-baseline gap-4" style={{ marginBottom: condensed ? "12px" : "0", transition: "margin-bottom 280ms ease-out" }}>
          <p className="text-[28px] sm:text-[32px] font-medium text-[#1A1A1A] leading-tight tracking-tight">
            {title}
          </p>
          {facets.retailPrice != null && (
            <span
              className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#1A1A1A] tabular-nums shrink-0"
              style={{
                opacity: condensed ? 1 : 0,
                transition: condensed ? "opacity 200ms ease-out 80ms" : "opacity 120ms ease-in",
              }}
              aria-hidden={!condensed}
            >
              Retail: ${facets.retailPrice.toLocaleString()}
            </span>
          )}
        </div>

        {/* ── Collapsible: tags + retail/link row ───────────────────────────
            Single grid-template-rows animation — no simultaneous expand+collapse.
            Collapses when condensed, restores when expanded.
        ─────────────────────────────────────────────────────────────────── */}
        <div
          style={{
            display: "grid",
            gridTemplateRows: condensed ? "0fr" : "1fr",
            transition: "grid-template-rows 280ms ease-out",
            overflow: "hidden",
          }}
          aria-hidden={condensed}
        >
          <div
            style={{
              minHeight: 0,
              opacity: condensed ? 0 : 1,
              transition: condensed
                ? "opacity 150ms ease-in"
                : "opacity 220ms ease-out 80ms",
            }}
          >
            {facets.tags && facets.tags.length > 0 && (
              <p className="text-[11px] font-medium tracking-[0.08em] uppercase text-[#999] mt-1.5">
                {facets.tags.join(" · ")}
              </p>
            )}

            <div className="flex items-baseline mt-3 pb-4">
              {facets.retailPrice != null && (
                <span className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#1A1A1A] tabular-nums">
                  Retail: ${facets.retailPrice.toLocaleString()}
                </span>
              )}
              <a
                href={sourceUrl}
                target="_blank"
                rel="noreferrer noopener"
                tabIndex={condensed ? -1 : 0}
                className="ml-auto text-[11px] font-medium tracking-[0.12em] uppercase text-[#999] hover:text-[#1A1A1A] transition-colors duration-150 underline underline-offset-2"
              >
                View original →
              </a>
            </div>
          </div>
        </div>

        <div className="border-b-2 border-[#1A1A1A]" />
      </div>
    </div>
  );
}
