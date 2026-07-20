"use client";

import type { VestiaireItem } from "@/lib/vestiaire/types";
import { buildImageUrl, centsToDollars, calcSavingsPct } from "@/lib/vestiaire/format";

interface ResultCardProps {
  item: VestiaireItem;
  retailPrice?: number;
  isSelected: boolean;
  onSelect: () => void;
}

export function ResultCard({
  item,
  retailPrice,
  isSelected,
  onSelect,
}: ResultCardProps) {
  const imgUrl = buildImageUrl(item.pictures?.[0]?.url);
  const priceDollars = centsToDollars(item.price?.cents);
  const savingsPct = calcSavingsPct(retailPrice, priceDollars);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      aria-label={`${item.name}${priceDollars != null ? `, $${priceDollars.toFixed(0)}` : ""}`}
      className={[
        "group flex flex-col gap-2 p-3 text-left w-full cursor-pointer",
        "transition-colors duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1A1A1A]",
        isSelected
          ? "bg-[#F0F0EE] ring-2 ring-inset ring-[#1A1A1A]"
          : "bg-white hover:bg-[#FAFAF8]",
      ].join(" ")}
    >
      {/* Image */}
      <div className="aspect-square bg-[#F5F5F3] overflow-hidden">
        {imgUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imgUrl}
            alt={item.name}
            loading="lazy"
            width={250}
            height={250}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="4"
                y="7"
                width="16"
                height="13"
                stroke="#C4C4C0"
                strokeWidth="1.25"
              />
              <path
                d="M9 7V6a3 3 0 016 0v1"
                stroke="#C4C4C0"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            </svg>
          </div>
        )}
      </div>

      {/* Details */}
      <div className="flex flex-col gap-0.5">
        <p className="text-[12px] font-medium text-[#1A1A1A] line-clamp-2 leading-snug">
          {item.name}
        </p>
        {item.brand?.name && (
          <p className="text-[11px] text-[#999] truncate">{item.brand.name}</p>
        )}
        <div className="flex items-baseline justify-between mt-1">
          {priceDollars != null && (
            <span className="text-[13px] font-semibold text-[#1A1A1A] tabular-nums">
              ${priceDollars.toFixed(0)}
            </span>
          )}
          <div className="flex items-baseline gap-1.5">
            {savingsPct != null && savingsPct > 0 && (
              <span className="text-[11px] font-medium text-[#2A7A4B]">
                -{savingsPct.toFixed(0)}%
              </span>
            )}
            {item.size?.name && (
              <span className="text-[11px] text-[#999]">{item.size.name}</span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
