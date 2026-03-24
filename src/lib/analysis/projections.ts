import { analyzeROI, DEFAULT_EXPENSES, DEFAULT_LOAN } from "./roi";
import type { ExpenseAssumptions, LoanAssumptions } from "./roi";

// ── Growth Assumptions ──────────────────────────────────────────────

export interface GrowthAssumptions {
  annualRentGrowth: number;          // default 3%
  annualPropertyAppreciation: number; // default 4%
}

export const DEFAULT_GROWTH: GrowthAssumptions = {
  annualRentGrowth: 0.03,
  annualPropertyAppreciation: 0.04,
};

// ── Projection Types ────────────────────────────────────────────────

export interface YearProjection {
  year: number;
  propertyValue: number;
  monthlyRent: number;
  grossAnnualRent: number;
  netOperatingIncome: number;
  annualDebtService: number;
  annualCashflow: number;
  monthlyCashflow: number;
  cumulativeCashflow: number;
  equity: number;            // property value − remaining loan balance
  totalReturn: number;       // cumulative cashflow + equity gain
  capRate: number;
  cashOnCash: number;
}

export interface ProjectionSummary {
  year1: YearProjection;
  year5: YearProjection;
  year10: YearProjection;
  yearly: YearProjection[];  // all years 1-10
}

// ── Helpers ─────────────────────────────────────────────────────────

/**
 * Remaining loan balance after `monthsPaid` payments on a fixed-rate mortgage.
 */
function remainingBalance(
  principal: number,
  annualRate: number,
  termYears: number,
  monthsPaid: number
): number {
  if (principal <= 0) return 0;
  const r = annualRate / 12;
  const n = termYears * 12;
  if (r === 0) return principal - (principal / n) * monthsPaid;
  const factor = Math.pow(1 + r, n);
  const monthlyPayment = principal * (r * factor) / (factor - 1);
  const paidFactor = Math.pow(1 + r, monthsPaid);
  return principal * paidFactor - monthlyPayment * ((paidFactor - 1) / r);
}

// ── Public API ──────────────────────────────────────────────────────

/**
 * Generate 1-, 5-, and 10-year income projections for a property.
 *
 * Assumes 3% annual rent growth and 4% property appreciation by default.
 */
export function generateProjections(
  purchasePrice: number,
  initialMonthlyRent: number,
  expenses: ExpenseAssumptions = DEFAULT_EXPENSES,
  loan: LoanAssumptions = DEFAULT_LOAN,
  growth: GrowthAssumptions = DEFAULT_GROWTH
): ProjectionSummary {
  const downPayment = purchasePrice * loan.downPaymentPercent;
  const loanAmount = purchasePrice - downPayment;

  let cumulativeCashflow = 0;
  const yearly: YearProjection[] = [];

  for (let year = 1; year <= 10; year++) {
    // Apply compound growth
    const propertyValue = purchasePrice * Math.pow(1 + growth.annualPropertyAppreciation, year);
    const monthlyRent = initialMonthlyRent * Math.pow(1 + growth.annualRentGrowth, year);

    // Run ROI analysis with current-year rent against original purchase price
    // (expenses tied to price are fixed; debt service is fixed)
    const roi = analyzeROI(purchasePrice, monthlyRent, expenses, loan);

    cumulativeCashflow += roi.annualCashflow;

    // Equity = current value − remaining mortgage balance
    const monthsPaid = year * 12;
    const loanBalance = remainingBalance(loanAmount, loan.interestRate, loan.termYears, monthsPaid);
    const equity = propertyValue - Math.max(loanBalance, 0);

    // Total return = cumulative cashflow + equity gained beyond down payment
    const totalReturn = cumulativeCashflow + (equity - downPayment);

    yearly.push({
      year,
      propertyValue: Math.round(propertyValue),
      monthlyRent: Math.round(monthlyRent * 100) / 100,
      grossAnnualRent: Math.round(monthlyRent * 12),
      netOperatingIncome: Math.round(roi.netOperatingIncome),
      annualDebtService: Math.round(roi.annualDebtService),
      annualCashflow: Math.round(roi.annualCashflow),
      monthlyCashflow: Math.round(roi.monthlyCashflow),
      cumulativeCashflow: Math.round(cumulativeCashflow),
      equity: Math.round(equity),
      totalReturn: Math.round(totalReturn),
      capRate: roi.capRate,
      cashOnCash: downPayment > 0 ? roi.annualCashflow / downPayment : 0,
    });
  }

  return {
    year1: yearly[0],
    year5: yearly[4],
    year10: yearly[9],
    yearly,
  };
}
