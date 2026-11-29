import type { ClientConfig } from "@/config/schema";
import { calculateLifeNeed } from "./life";
import { calculateRetirementGap } from "./retirement";
import { usd } from "@/lib/format";

/**
 * Re-run a calculator on the server from untrusted browser inputs.
 * Only known numeric fields are kept, and assumptions always come from config,
 * so the stored result can't be forged by the browser.
 */
const LIFE_FIELDS = ["annualIncome", "incomeYears", "mortgageBalance", "otherDebts", "children", "educationPerChild", "finalExpenses", "existingCoverage", "savings"] as const;
const RET_FIELDS = ["currentAge", "retirementAge", "currentSavings", "monthlyContribution", "desiredMonthlyIncome", "socialSecurityMonthly", "pensionMonthly"] as const;

function pick<K extends string>(raw: Record<string, unknown>, keys: readonly K[]): Record<K, number> {
  const out = {} as Record<K, number>;
  for (const k of keys) {
    const n = Number(raw[k]);
    out[k] = Number.isFinite(n) ? Math.min(Math.max(n, 0), 1_000_000_000) : 0;
  }
  return out;
}

export function runCalculator(cfg: ClientConfig, calculator: "life" | "retirement", raw: Record<string, unknown>) {
  if (calculator === "life") {
    const inputs = pick(raw, LIFE_FIELDS);
    const result = calculateLifeNeed(inputs);
    const summary = [
      `Estimated coverage gap: ${usd(result.gap)}`,
      ``,
      `Debts: ${usd(result.breakdown.debt)}`,
      `Income replacement (${inputs.incomeYears} years): ${usd(result.breakdown.income)}`,
      `Mortgage: ${usd(result.breakdown.mortgage)}`,
      `Education: ${usd(result.breakdown.education)}`,
      `Final expenses: ${usd(result.breakdown.finalExpenses)}`,
      `Total need: ${usd(result.totalNeed)}`,
      `Minus existing coverage and savings: ${usd(result.offsets)}`,
    ].join("\n");
    return { inputs, result, summary, headline: usd(result.gap) };
  }
  const inputs = pick(raw, RET_FIELDS);
  const a = cfg.calculators.retirement;
  const result = calculateRetirementGap({ ...inputs, expectedReturn: a.expectedReturn, inflation: a.inflation, lifeExpectancy: a.lifeExpectancy });
  const summary = [
    result.onTrack ? `You look on track under these assumptions.` : `Estimated monthly income gap: ${usd(result.monthlyGap)}/mo`,
    ``,
    `Income you want: ${usd(inputs.desiredMonthlyIncome)}/mo`,
    `Social Security + pension: ${usd(result.monthlyGuaranteed)}/mo`,
    `From your savings: ${usd(result.monthlyFromSavings)}/mo`,
    `Projected savings at ${inputs.retirementAge}: ${usd(result.projectedSavings)}`,
    ...(result.onTrack ? [] : [`Extra savings needed at retirement: ${usd(result.additionalSavingsNeeded)}`]),
    ``,
    `Assumes ${(a.expectedReturn * 100).toFixed(1)}% return, ${(a.inflation * 100).toFixed(1)}% inflation, income to age ${a.lifeExpectancy}. Today's dollars.`,
  ].join("\n");
  return { inputs, result, summary, headline: result.onTrack ? "On track" : `${usd(result.monthlyGap)}/mo` };
}
