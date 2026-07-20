/**
 * Value score ranking for Vestiaire items.
 *
 * score = savings_pct × 0.6 + condition_multiplier × 0.3 + seller_badge_bonus - duty_penalty
 */

import type { VestiaireItem } from "@/lib/vestiaire/types";
import {
  SAVINGS_WEIGHT,
  CONDITION_WEIGHT,
  CONDITION_MULTIPLIERS,
  DEFAULT_CONDITION_MULTIPLIER,
  POWER_SELLER_BONUS,
  DUTY_PENALTY,
} from "./thresholds";

export function computeValueScore(
  item: VestiaireItem,
  retailPrice?: number
): number {
  const priceCents = item.price?.cents ?? 0;
  const currency = item.price?.currency ?? "USD";

  // Savings component (0–1, clamped at 0)
  let savingsPct = 0;
  if (retailPrice && retailPrice > 0 && priceCents > 0) {
    const retailCents = retailPrice * 100;
    savingsPct = Math.max(0, (retailCents - priceCents) / retailCents);
  }

  // Condition component
  const conditionName = (item.condition?.name ?? "").toLowerCase().trim();
  const conditionMultiplier =
    CONDITION_MULTIPLIERS[conditionName] ?? DEFAULT_CONDITION_MULTIPLIER;

  // Seller badge bonus
  const badge = (item.seller?.badge ?? "").toLowerCase();
  const sellerBonus = badge.includes("power") ? POWER_SELLER_BONUS : 0;

  // Duty penalty for non-USD listings
  const dutyPenalty = currency !== "USD" ? DUTY_PENALTY : 0;

  return (
    savingsPct * SAVINGS_WEIGHT +
    conditionMultiplier * CONDITION_WEIGHT +
    sellerBonus -
    dutyPenalty
  );
}

export function sortByScore(
  items: VestiaireItem[],
  retailPrice?: number,
  targetBrandName?: string
): VestiaireItem[] {
  return [...items].sort((a, b) => {
    // Brand match is the primary sort key — same-brand items always surface first
    if (targetBrandName) {
      const norm = targetBrandName.toLowerCase();
      const aMatch = a.brand?.name.toLowerCase() === norm ? 1 : 0;
      const bMatch = b.brand?.name.toLowerCase() === norm ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
    }
    // Value score as secondary key
    return computeValueScore(b, retailPrice) - computeValueScore(a, retailPrice);
  });
}
