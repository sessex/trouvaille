/**
 * Externalized constants for the match pipeline.
 * All scoring thresholds, multipliers, and bonuses live here.
 */

// ─── Relaxation ───────────────────────────────────────────────────────────────

/** Minimum totalHits for a tier to "win" the relaxation cascade. */
export const MIN_HITS_TO_WIN = 10;

// ─── Value score weights ──────────────────────────────────────────────────────

export const SAVINGS_WEIGHT = 0.6;
export const CONDITION_WEIGHT = 0.3;

// ─── Condition multipliers ────────────────────────────────────────────────────

/** Keyed by lowercase condition name as returned by Vestiaire. */
export const CONDITION_MULTIPLIERS: Record<string, number> = {
  "never worn, with tag": 1.0,
  "never worn": 1.0,
  "very good condition": 1.0,
  "very good": 1.0,
  "good condition": 0.7,
  "good": 0.7,
  "fair condition": 0.4,
  "fair": 0.4,
  "poor condition": 0.2,
  "poor": 0.2,
};

/** Fallback when condition name isn't in the table. */
export const DEFAULT_CONDITION_MULTIPLIER = 0.5;

// ─── Seller badge bonus ───────────────────────────────────────────────────────

/** Added for Power Seller / trusted seller badges (badge string contains "power"). */
export const POWER_SELLER_BONUS = 0.1;

// ─── Duty penalty ─────────────────────────────────────────────────────────────

/** Subtracted for non-USD listings (approximate import duty risk). */
export const DUTY_PENALTY = 0.05;

// ─── Recommendation verdict thresholds ───────────────────────────────────────

/** Minimum sold comps (Tier A strict) required to produce a verdict. */
export const RECOMMEND_MIN_COMPS = 5;

/** Item is ≥20% below sold median → BUY. */
export const BUY_THRESHOLD_PCT = 0.20;

/** Item is ≥10% above sold median → WAIT. Between WAIT and BUY → CONSIDER. */
export const WAIT_THRESHOLD_PCT = 0.10;

/** Confidence: high when n ≥ 30 comps. */
export const HIGH_CONFIDENCE_N = 30;

/** Confidence: medium when n ≥ 10 comps, low below that. */
export const MEDIUM_CONFIDENCE_N = 10;
