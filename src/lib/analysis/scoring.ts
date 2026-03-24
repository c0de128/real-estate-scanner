import { calcCapRate, calcCashOnCash, calcGRM, DEFAULT_EXPENSES, DEFAULT_LOAN } from "./roi";
import type { ExpenseAssumptions, LoanAssumptions } from "./roi";

// ── Scoring Weights ─────────────────────────────────────────────────

const WEIGHT_CAP_RATE = 0.35;
const WEIGHT_CASH_ON_CASH = 0.30;
const WEIGHT_GRM = 0.20;
const WEIGHT_PRICE_PER_SQFT = 0.15;

// ── Benchmark Ranges ────────────────────────────────────────────────
// Each metric is scored 0–100 by mapping it into a realistic range.

// Cap Rate: 2% (poor) → 10% (excellent)
const CAP_RATE_MIN = 0.02;
const CAP_RATE_MAX = 0.10;

// Cash-on-Cash: −5% (poor) → 15% (excellent)
const COC_MIN = -0.05;
const COC_MAX = 0.15;

// GRM: 20 (poor / expensive) → 8 (excellent / cheap)  — lower is better
const GRM_MIN = 8;   // best
const GRM_MAX = 20;  // worst

// Price per sqft: $400 (poor / expensive) → $50 (excellent / cheap) — lower is better
const PPSQFT_MIN = 50;   // best
const PPSQFT_MAX = 400;  // worst

// ── Helpers ─────────────────────────────────────────────────────────

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Linear map of `value` within [low, high] → [0, 100]. */
function scoreAscending(value: number, low: number, high: number): number {
  const normalized = (value - low) / (high - low);
  return clamp(normalized * 100, 0, 100);
}

/** Inverted linear map (lower value = higher score). */
function scoreDescending(value: number, best: number, worst: number): number {
  const normalized = (worst - value) / (worst - best);
  return clamp(normalized * 100, 0, 100);
}

// ── Score Breakdown ─────────────────────────────────────────────────

export interface ScoreBreakdown {
  investmentScore: number; // 0-100 composite
  capRateScore: number;    // 0-100
  cashOnCashScore: number; // 0-100
  grmScore: number;        // 0-100
  pricePerSqftScore: number; // 0-100
  capRate: number;
  cashOnCash: number;
  grm: number;
  pricePerSqft: number | null;
}

// ── Public API ──────────────────────────────────────────────────────

/**
 * Score a property from 0-100 based on its investment metrics.
 *
 * Weights: Cap Rate 35% · Cash-on-Cash 30% · GRM 20% · Price/Sqft 15%
 */
export function scoreProperty(
  price: number,
  estimatedMonthlyRent: number | null,
  expenses: ExpenseAssumptions = DEFAULT_EXPENSES,
  loan: LoanAssumptions = DEFAULT_LOAN,
  sqft: number | null = null
): ScoreBreakdown {
  // Without rent data we can't compute meaningful metrics
  if (estimatedMonthlyRent === null || estimatedMonthlyRent <= 0 || price <= 0) {
    return {
      investmentScore: 0,
      capRateScore: 0,
      cashOnCashScore: 0,
      grmScore: 0,
      pricePerSqftScore: 0,
      capRate: 0,
      cashOnCash: 0,
      grm: Infinity,
      pricePerSqft: null,
    };
  }

  const capRate = calcCapRate(price, estimatedMonthlyRent, expenses);
  const cashOnCash = calcCashOnCash(price, estimatedMonthlyRent, expenses, loan);
  const grm = calcGRM(price, estimatedMonthlyRent);

  const capRateScore = scoreAscending(capRate, CAP_RATE_MIN, CAP_RATE_MAX);
  const cashOnCashScore = scoreAscending(cashOnCash, COC_MIN, COC_MAX);
  const grmScore = scoreDescending(grm, GRM_MIN, GRM_MAX);

  // Price per sqft — use actual sqft or skip this factor
  const pricePerSqft = sqft && sqft > 0 ? price / sqft : null;
  let pricePerSqftScore = 50; // neutral default when sqft is unknown
  if (pricePerSqft !== null) {
    pricePerSqftScore = scoreDescending(pricePerSqft, PPSQFT_MIN, PPSQFT_MAX);
  }

  const investmentScore = Math.round(
    capRateScore * WEIGHT_CAP_RATE +
    cashOnCashScore * WEIGHT_CASH_ON_CASH +
    grmScore * WEIGHT_GRM +
    pricePerSqftScore * WEIGHT_PRICE_PER_SQFT
  );

  return {
    investmentScore: clamp(investmentScore, 0, 100),
    capRateScore: Math.round(capRateScore),
    cashOnCashScore: Math.round(cashOnCashScore),
    grmScore: Math.round(grmScore),
    pricePerSqftScore: Math.round(pricePerSqftScore),
    capRate,
    cashOnCash,
    grm,
    pricePerSqft,
  };
}
