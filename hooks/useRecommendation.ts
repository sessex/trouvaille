"use client";

import {
  RECOMMEND_MIN_COMPS,
  BUY_THRESHOLD_PCT,
  WAIT_THRESHOLD_PCT,
  HIGH_CONFIDENCE_N,
  MEDIUM_CONFIDENCE_N,
} from "@/lib/matcher/thresholds";
import type { VestiaireItem } from "@/lib/vestiaire/types";

export type Verdict = "BUY" | "CONSIDER" | "WAIT";
export type Confidence = "high" | "medium" | "low";

export interface RecommendationResult {
  verdict: Verdict;
  confidence: Confidence;
  soldCount: number;
  median: number;
  p25: number;
  p75: number;
}

export interface RecommendationState {
  result: RecommendationResult | null;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function computeVerdict(
  sortedPrices: number[],
  currentPriceCents: number
): RecommendationResult {
  const p25 = percentile(sortedPrices, 25);
  const median = percentile(sortedPrices, 50);
  const p75 = percentile(sortedPrices, 75);
  const soldCount = sortedPrices.length;
  const currentPrice = currentPriceCents / 100;

  let verdict: Verdict;
  if (currentPrice <= median * (1 - BUY_THRESHOLD_PCT)) {
    verdict = "BUY";
  } else if (currentPrice >= median * (1 + WAIT_THRESHOLD_PCT)) {
    verdict = "WAIT";
  } else {
    verdict = "CONSIDER";
  }

  const confidence: Confidence =
    soldCount >= HIGH_CONFIDENCE_N
      ? "high"
      : soldCount >= MEDIUM_CONFIDENCE_N
      ? "medium"
      : "low";

  return { verdict, confidence, soldCount, median, p25, p75 };
}

interface UseRecommendationArgs {
  currentPriceCents: number | undefined;
  soldItems: VestiaireItem[];
}

// Feature toggle — set NEXT_PUBLIC_SHOW_RECOMMENDATION=false to hide entirely
const ENABLED = process.env.NEXT_PUBLIC_SHOW_RECOMMENDATION !== "false";

export function useRecommendation({
  currentPriceCents,
  soldItems,
}: UseRecommendationArgs): RecommendationState {
  if (!ENABLED || currentPriceCents == null) {
    return { result: null };
  }

  const sortedPrices = soldItems
    .map((item) => item.price!.cents / 100)
    .sort((a, b) => a - b);

  if (sortedPrices.length < RECOMMEND_MIN_COMPS) {
    return { result: null };
  }

  return { result: computeVerdict(sortedPrices, currentPriceCents) };
}
