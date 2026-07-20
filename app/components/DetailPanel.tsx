"use client";

import { useEffect } from "react";
import type { VestiaireItem } from "@/lib/vestiaire/types";
import { buildImageUrl, centsToDollars, calcSavingsPct, VESTIAIRE_BASE } from "@/lib/vestiaire/format";
import { useRecommendation } from "@/hooks/useRecommendation";
import type { Verdict } from "@/hooks/useRecommendation";

interface DetailPanelProps {
  item: VestiaireItem;
  retailPrice?: number;
  onClose: () => void;
  soldItems: VestiaireItem[];
}

function conditionColor(name?: string): string {
  if (!name) return "#999";
  const n = name.toLowerCase();
  if (n.includes("never worn") || n.includes("new with")) return "#2A7A4B";
  if (n.includes("very good")) return "#5C9E72";
  if (n.includes("good")) return "#8A7D3A";
  if (n.includes("fair")) return "#B07040";
  return "#737373";
}

function isPowerSeller(badge?: string): boolean {
  return !!badge && badge.toLowerCase().includes("power");
}

const VERDICT_STYLES: Record<Verdict, { text: string; label: string }> = {
  BUY:      { text: "#1F6B40", label: "Buy it"     },
  CONSIDER: { text: "#7A6E20", label: "Fair price" },
  WAIT:     { text: "#9E3820", label: "Overpriced" },
};

function VerdictBanner({
  currentPriceCents,
  soldItems,
}: {
  currentPriceCents: number | undefined;
  soldItems: VestiaireItem[];
}) {
  const { result } = useRecommendation({ currentPriceCents, soldItems });

  if (!result) return null;

  const style = VERDICT_STYLES[result.verdict];
  const currentDollars = currentPriceCents ? currentPriceCents / 100 : null;
  const pctVsMedian =
    currentDollars && result.median
      ? ((currentDollars - result.median) / result.median) * 100
      : null;

  return (
    <div className="mx-6 border border-[#E8E8E4] p-4">
      <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#737373] mb-3">
        Should you buy?
      </p>

      <div className="flex items-baseline justify-between mb-2.5">
        <span
          className="text-[22px] font-semibold tracking-[-0.02em] leading-none"
          style={{ color: style.text }}
        >
          {style.label}
        </span>
        <span className="text-[11px] text-[#999]">
          {result.soldCount} sales
        </span>
      </div>

      <p className="text-[12px] text-[#1A1A1A] mb-1">
        Median sold price{" "}
        <span className="font-medium">${result.median.toFixed(0)}</span>
      </p>
      <p className="text-[12px] text-[#999] mb-3">
        Most sold for ${result.p25.toFixed(0)}–${result.p75.toFixed(0)}
      </p>

      {pctVsMedian !== null && (
        <p className="text-[11px] font-medium" style={{ color: style.text }}>
          {pctVsMedian > 0
            ? `Asking ${pctVsMedian.toFixed(0)}% above median`
            : pctVsMedian < -1
            ? `Asking ${Math.abs(pctVsMedian).toFixed(0)}% below median`
            : "Near median sold price"}
        </p>
      )}
    </div>
  );
}

export function DetailPanel({ item, retailPrice, onClose, soldItems }: DetailPanelProps) {
  const imgUrl = buildImageUrl(item.pictures?.[0]?.url);
  const priceDollars = centsToDollars(item.price?.cents);
  const savingsPct = calcSavingsPct(retailPrice, priceDollars);
  const href = `${VESTIAIRE_BASE}${item.link}`;
  const powerSeller = isPowerSeller(item.seller?.badge);
  const condColor = conditionColor(item.condition?.name);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <div className="flex flex-col h-full">
      {/* ── Scrollable content ─────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto min-h-0">

        {/* Header: label + close */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4">
          <p className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#737373]">
            Item details
          </p>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center justify-center w-9 h-9 -mr-1.5 rounded-full hover:bg-[#F0F0EE] transition-colors duration-150 cursor-pointer"
            aria-label="Close detail panel"
          >
            <svg width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden="true">
              <path d="M1 1l11 11M12 1L1 12" stroke="#1A1A1A" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* ── Verdict banner — primary signal ───────────────────────────── */}
        <VerdictBanner currentPriceCents={item.price?.cents} soldItems={soldItems} />

        {/* Image — square */}
        <div className="aspect-square bg-[#F5F5F3] overflow-hidden">
          {imgUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imgUrl}
              alt={item.name}
              width={500}
              height={500}
              loading="eager"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="4" y="7" width="16" height="13" stroke="#C4C4C0" strokeWidth="1.25" />
                <path d="M9 7V6a3 3 0 016 0v1" stroke="#C4C4C0" strokeWidth="1.25" strokeLinecap="round" />
              </svg>
            </div>
          )}
        </div>

        {/* Item info */}
        <div className="px-6 pt-5 pb-5">
          {/* Brand eyebrow */}
          {item.brand?.name && (
            <p className="text-[11px] font-medium tracking-[0.15em] uppercase text-[#737373] mb-1.5">
              {item.brand.name}
            </p>
          )}

          {/* Name */}
          <p className="text-[15px] font-medium text-[#1A1A1A] leading-snug mb-4">
            {item.name}
          </p>

          {/* Price + savings */}
          <div className="flex items-baseline gap-3 mb-5">
            {priceDollars != null && (
              <span className="text-[24px] font-semibold text-[#1A1A1A] tabular-nums leading-none">
                ${priceDollars.toFixed(0)}
              </span>
            )}
            {savingsPct != null && savingsPct > 0 && (
              <span className="text-[13px] font-medium text-[#2A7A4B]">
                {savingsPct.toFixed(0)}% below retail
              </span>
            )}
          </div>

          {/* Metadata — chips layout */}
          <div className="flex flex-wrap gap-2">
            {item.condition?.name && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium bg-[#F5F5F3] border border-[#E8E8E4]"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: condColor }}
                />
                {item.condition.name}
              </span>
            )}
            {item.size?.name && (
              <span className="inline-flex items-center px-2.5 py-1.5 text-[11px] font-medium bg-[#F5F5F3] border border-[#E8E8E4] text-[#1A1A1A]">
                Size {item.size.name}
              </span>
            )}
            {item.colors && item.colors.length > 0 && (
              <span className="inline-flex items-center px-2.5 py-1.5 text-[11px] font-medium bg-[#F5F5F3] border border-[#E8E8E4] text-[#1A1A1A]">
                {item.colors.map((c) => c.name).join(", ")}
              </span>
            )}
            {item.materialLvl0?.name && (
              <span className="inline-flex items-center px-2.5 py-1.5 text-[11px] font-medium bg-[#F5F5F3] border border-[#E8E8E4] text-[#1A1A1A]">
                {item.materialLvl0.name}
              </span>
            )}
            {item.seller?.badge && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium bg-[#F5F5F3] border border-[#E8E8E4] text-[#1A1A1A]">
                {powerSeller && (
                  <svg width="10" height="10" viewBox="0 0 12 12" fill="#1A1A1A" aria-hidden="true">
                    <path d="M6 .5l1.6 3.3 3.6.5-2.6 2.5.6 3.6L6 8.7l-3.2 1.7.6-3.6L.8 4.3l3.6-.5z" />
                  </svg>
                )}
                {powerSeller ? "Power seller" : item.seller.badge}
              </span>
            )}
          </div>

          {/* Disclosure */}
          <p className="mt-5 text-[10px] text-[#C4C4C0] tracking-[0.06em]">
            Pricing based on sold listings — sale dates not available
          </p>
        </div>
      </div>

      {/* ── Sticky CTA ─────────────────────────────────────────────────── */}
      <div className="shrink-0 px-6 py-4 border-t border-[#E8E8E4] bg-white">
        <a
          href={href}
          target="_blank"
          rel="noreferrer noopener"
          className="flex items-center justify-center gap-2 w-full py-3 px-4 bg-[#1A1A1A] text-white text-[11px] font-medium tracking-[0.14em] uppercase hover:bg-[#2E2E2E] active:bg-[#111] transition-colors duration-150"
        >
          View on Vestiaire
          <svg width="12" height="10" viewBox="0 0 12 10" fill="none" aria-hidden="true">
            <path d="M1 5h10M7 1l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </div>
    </div>
  );
}
