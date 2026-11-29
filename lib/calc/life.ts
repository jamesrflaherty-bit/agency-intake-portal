/**
 * Life insurance need, DIME method:
 *   Debt (non-mortgage) + Income x years + Mortgage + Education + final expenses
 *   minus existing life coverage and savings the family could use.
 * Also returns a simple income-replacement figure for comparison.
 * Illustrative only.
 */
export type LifeInputs = {
  annualIncome: number;
  incomeYears: number;
  mortgageBalance: number;
  otherDebts: number;
  children: number;
  educationPerChild: number;
  finalExpenses: number;
  existingCoverage: number;
  savings: number;
};

export type LifeResult = {
  breakdown: { debt: number; income: number; mortgage: number; education: number; finalExpenses: number };
  totalNeed: number;
  offsets: number;
  /** DIME need minus existing coverage and savings, never below 0. */
  gap: number;
  /** Income x years + final expenses - existing coverage, for comparison. */
  incomeReplacementGap: number;
};

const nn = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export function calculateLifeNeed(input: LifeInputs): LifeResult {
  const debt = nn(input.otherDebts);
  const income = nn(input.annualIncome) * nn(Math.round(input.incomeYears));
  const mortgage = nn(input.mortgageBalance);
  const education = nn(Math.round(input.children)) * nn(input.educationPerChild);
  const finalExpenses = nn(input.finalExpenses);
  const totalNeed = debt + income + mortgage + education + finalExpenses;
  const offsets = nn(input.existingCoverage) + nn(input.savings);
  const gap = Math.max(0, totalNeed - offsets);
  const incomeReplacementGap = Math.max(0, income + finalExpenses - nn(input.existingCoverage));
  return {
    breakdown: { debt, income, mortgage, education, finalExpenses },
    totalNeed: round(totalNeed),
    offsets: round(offsets),
    gap: roundUpTo(gap, 5000),
    incomeReplacementGap: roundUpTo(incomeReplacementGap, 5000),
  };
}

function round(n: number) {
  return Math.round(n);
}

/** Coverage is sold in round amounts; round the gap up so we never understate it. */
export function roundUpTo(n: number, step: number) {
  return n <= 0 ? 0 : Math.ceil(n / step) * step;
}
