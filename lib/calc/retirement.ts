/**
 * Retirement income gap, in today's dollars.
 * Uses the real (after-inflation) return so every output is in today's money:
 *   1. Grow current savings plus monthly contributions to retirement age.
 *   2. Turn that balance into a level monthly income that lasts to life expectancy.
 *   3. Gap = desired income - Social Security - pension - income from savings.
 *   4. Extra savings needed at retirement = present value of the gap stream.
 * Illustrative only; ignores taxes, fees, sequence-of-returns risk and RMDs.
 */
export type RetirementInputs = {
  currentAge: number;
  retirementAge: number;
  lifeExpectancy: number;
  currentSavings: number;
  monthlyContribution: number;
  /** Desired monthly income in retirement, today's dollars. */
  desiredMonthlyIncome: number;
  /** Expected Social Security, monthly, today's dollars. */
  socialSecurityMonthly: number;
  /** Pension or other guaranteed income, monthly, today's dollars. */
  pensionMonthly: number;
  expectedReturn: number;
  inflation: number;
};

export type RetirementResult = {
  yearsToRetirement: number;
  yearsInRetirement: number;
  projectedSavings: number;
  monthlyFromSavings: number;
  monthlyGuaranteed: number;
  monthlyGap: number;
  /** Lump sum needed at retirement (today's dollars) to close the gap. */
  additionalSavingsNeeded: number;
  /** Extra monthly saving starting now that would close the gap. 0 when already retired. */
  additionalMonthlyContribution: number;
  onTrack: boolean;
};

const nn = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export function realMonthlyRate(nominalAnnual: number, inflationAnnual: number) {
  const realAnnual = (1 + nominalAnnual) / (1 + inflationAnnual) - 1;
  return Math.pow(1 + realAnnual, 1 / 12) - 1;
}

/** Future value of a present sum plus level monthly deposits. */
export function futureValue(pv: number, pmt: number, rate: number, months: number) {
  if (months <= 0) return pv;
  if (Math.abs(rate) < 1e-12) return pv + pmt * months;
  const g = Math.pow(1 + rate, months);
  return pv * g + pmt * ((g - 1) / rate);
}

/** Level monthly payment that draws a balance to zero over `months`. */
export function annuityPayment(balance: number, rate: number, months: number) {
  if (months <= 0) return 0;
  if (Math.abs(rate) < 1e-12) return balance / months;
  return (balance * rate) / (1 - Math.pow(1 + rate, -months));
}

/** Balance needed today to fund `pmt` a month for `months`. */
export function presentValueOfAnnuity(pmt: number, rate: number, months: number) {
  if (months <= 0) return 0;
  if (Math.abs(rate) < 1e-12) return pmt * months;
  return (pmt * (1 - Math.pow(1 + rate, -months))) / rate;
}

export function calculateRetirementGap(input: RetirementInputs): RetirementResult {
  const currentAge = nn(input.currentAge);
  const retirementAge = Math.max(currentAge, nn(input.retirementAge));
  const lifeExpectancy = Math.max(retirementAge + 1, nn(input.lifeExpectancy));
  const r = realMonthlyRate(input.expectedReturn, input.inflation);
  const monthsToRetire = Math.round((retirementAge - currentAge) * 12);
  const monthsInRetirement = Math.round((lifeExpectancy - retirementAge) * 12);

  const projectedSavings = futureValue(nn(input.currentSavings), nn(input.monthlyContribution), r, monthsToRetire);
  const monthlyFromSavings = annuityPayment(projectedSavings, r, monthsInRetirement);
  const monthlyGuaranteed = nn(input.socialSecurityMonthly) + nn(input.pensionMonthly);
  const monthlyGap = Math.max(0, nn(input.desiredMonthlyIncome) - monthlyGuaranteed - monthlyFromSavings);
  const additionalSavingsNeeded = presentValueOfAnnuity(monthlyGap, r, monthsInRetirement);

  let additionalMonthlyContribution = 0;
  if (additionalSavingsNeeded > 0 && monthsToRetire > 0) {
    // Monthly deposit whose future value equals the lump sum needed.
    const factor = Math.abs(r) < 1e-12 ? monthsToRetire : (Math.pow(1 + r, monthsToRetire) - 1) / r;
    additionalMonthlyContribution = additionalSavingsNeeded / factor;
  }

  return {
    yearsToRetirement: retirementAge - currentAge,
    yearsInRetirement: lifeExpectancy - retirementAge,
    projectedSavings: Math.round(projectedSavings),
    monthlyFromSavings: Math.round(monthlyFromSavings),
    monthlyGuaranteed: Math.round(monthlyGuaranteed),
    monthlyGap: Math.round(monthlyGap),
    additionalSavingsNeeded: Math.round(additionalSavingsNeeded),
    additionalMonthlyContribution: Math.round(additionalMonthlyContribution),
    onTrack: monthlyGap < 1,
  };
}
