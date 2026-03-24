// ── Default Expense Assumptions (% of property price, annual) ────────

export interface ExpenseAssumptions {
  propertyTaxRate: number;   // default 1.2%
  insuranceRate: number;     // default 0.5%
  maintenanceRate: number;   // default 1.0%
  vacancyRate: number;       // default 8.0% of gross rent
  managementRate: number;    // default 0% (self-managed)
  hoaAnnual: number;         // default 0 — actual HOA fees when known
}

export const DEFAULT_EXPENSES: ExpenseAssumptions = {
  propertyTaxRate: 0.012,
  insuranceRate: 0.005,
  maintenanceRate: 0.01,
  vacancyRate: 0.08,
  managementRate: 0,
  hoaAnnual: 0,
};

// ── Loan Assumptions ────────────────────────────────────────────────

export interface LoanAssumptions {
  downPaymentPercent: number; // default 20%
  interestRate: number;       // default 7.0%
  termYears: number;          // default 30
}

export const DEFAULT_LOAN: LoanAssumptions = {
  downPaymentPercent: 0.2,
  interestRate: 0.07,
  termYears: 30,
};

// ── Computed Results ────────────────────────────────────────────────

export interface ROIResult {
  // Revenue
  grossAnnualRent: number;
  effectiveGrossIncome: number; // after vacancy

  // Expenses
  annualPropertyTax: number;
  annualInsurance: number;
  annualMaintenance: number;
  annualVacancyLoss: number;
  annualManagement: number;
  annualHoa: number;
  totalAnnualExpenses: number;

  // Income
  netOperatingIncome: number; // NOI
  annualDebtService: number;
  annualCashflow: number;
  monthlyCashflow: number;

  // Key metrics
  capRate: number;       // NOI / price
  cashOnCash: number;    // annual cashflow / total cash invested
  grm: number;           // price / gross annual rent
  netYield: number;      // NOI / price (same as cap rate, explicit)
  debtServiceCoverage: number; // NOI / annual debt service
}

// ── Helpers ─────────────────────────────────────────────────────────

function monthlyMortgagePayment(
  principal: number,
  annualRate: number,
  years: number
): number {
  if (principal <= 0) return 0;
  const r = annualRate / 12;
  const n = years * 12;
  if (r === 0) return principal / n;
  return principal * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
}

// ── Core Calculations ───────────────────────────────────────────────

/**
 * Cap Rate = NOI / Purchase Price
 */
export function calcCapRate(
  price: number,
  monthlyRent: number,
  expenses: ExpenseAssumptions = DEFAULT_EXPENSES
): number {
  if (price <= 0) return 0;
  const noi = calcNOI(price, monthlyRent, expenses);
  return noi / price;
}

/**
 * Cash-on-Cash Return = Annual Pre-Tax Cashflow / Total Cash Invested
 */
export function calcCashOnCash(
  price: number,
  monthlyRent: number,
  expenses: ExpenseAssumptions = DEFAULT_EXPENSES,
  loan: LoanAssumptions = DEFAULT_LOAN
): number {
  const cashInvested = price * loan.downPaymentPercent;
  if (cashInvested <= 0) return 0;

  const noi = calcNOI(price, monthlyRent, expenses);
  const loanAmount = price * (1 - loan.downPaymentPercent);
  const annualDebt = monthlyMortgagePayment(loanAmount, loan.interestRate, loan.termYears) * 12;
  const annualCashflow = noi - annualDebt;

  return annualCashflow / cashInvested;
}

/**
 * Gross Rent Multiplier = Purchase Price / Gross Annual Rent
 * Lower is better — indicates fewer years of rent to recoup price.
 */
export function calcGRM(price: number, monthlyRent: number): number {
  const grossAnnual = monthlyRent * 12;
  if (grossAnnual <= 0) return Infinity;
  return price / grossAnnual;
}

/**
 * Net Operating Income = Effective Gross Income − Operating Expenses
 */
export function calcNOI(
  price: number,
  monthlyRent: number,
  expenses: ExpenseAssumptions = DEFAULT_EXPENSES
): number {
  const grossAnnual = monthlyRent * 12;
  const vacancyLoss = grossAnnual * expenses.vacancyRate;
  const egi = grossAnnual - vacancyLoss;

  const opex =
    price * expenses.propertyTaxRate +
    price * expenses.insuranceRate +
    price * expenses.maintenanceRate +
    egi * expenses.managementRate +
    (expenses.hoaAnnual ?? 0);

  return egi - opex;
}

/**
 * Full ROI breakdown for a property.
 */
export function analyzeROI(
  price: number,
  monthlyRent: number,
  expenses: ExpenseAssumptions = DEFAULT_EXPENSES,
  loan: LoanAssumptions = DEFAULT_LOAN
): ROIResult {
  const grossAnnualRent = monthlyRent * 12;
  const annualVacancyLoss = grossAnnualRent * expenses.vacancyRate;
  const effectiveGrossIncome = grossAnnualRent - annualVacancyLoss;

  const annualPropertyTax = price * expenses.propertyTaxRate;
  const annualInsurance = price * expenses.insuranceRate;
  const annualMaintenance = price * expenses.maintenanceRate;
  const annualManagement = effectiveGrossIncome * expenses.managementRate;
  const annualHoa = expenses.hoaAnnual ?? 0;
  const totalAnnualExpenses =
    annualPropertyTax + annualInsurance + annualMaintenance + annualManagement + annualHoa;

  const netOperatingIncome = effectiveGrossIncome - totalAnnualExpenses;

  const loanAmount = price * (1 - loan.downPaymentPercent);
  const monthlyPayment = monthlyMortgagePayment(loanAmount, loan.interestRate, loan.termYears);
  const annualDebtService = monthlyPayment * 12;

  const annualCashflow = netOperatingIncome - annualDebtService;
  const cashInvested = price * loan.downPaymentPercent;

  return {
    grossAnnualRent,
    effectiveGrossIncome,

    annualPropertyTax,
    annualInsurance,
    annualMaintenance,
    annualVacancyLoss,
    annualManagement,
    annualHoa,
    totalAnnualExpenses,

    netOperatingIncome,
    annualDebtService,
    annualCashflow,
    monthlyCashflow: annualCashflow / 12,

    capRate: price > 0 ? netOperatingIncome / price : 0,
    cashOnCash: cashInvested > 0 ? annualCashflow / cashInvested : 0,
    grm: grossAnnualRent > 0 ? price / grossAnnualRent : Infinity,
    netYield: price > 0 ? netOperatingIncome / price : 0,
    debtServiceCoverage: annualDebtService > 0 ? netOperatingIncome / annualDebtService : Infinity,
  };
}
