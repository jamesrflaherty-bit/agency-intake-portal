import { describe, expect, it } from "vitest";
import { calculateLifeNeed, roundUpTo } from "@/lib/calc/life";
import {
  annuityPayment,
  calculateRetirementGap,
  futureValue,
  presentValueOfAnnuity,
  realMonthlyRate,
} from "@/lib/calc/retirement";

describe("calculateLifeNeed (DIME)", () => {
  const base = {
    annualIncome: 70000,
    incomeYears: 10,
    mortgageBalance: 180000,
    otherDebts: 20000,
    children: 2,
    educationPerChild: 60000,
    finalExpenses: 15000,
    existingCoverage: 100000,
    savings: 25000,
  };

  it("adds debt, income, mortgage, education and final expenses", () => {
    const r = calculateLifeNeed(base);
    expect(r.breakdown).toEqual({ debt: 20000, income: 700000, mortgage: 180000, education: 120000, finalExpenses: 15000 });
    expect(r.totalNeed).toBe(1035000);
    expect(r.offsets).toBe(125000);
    expect(r.gap).toBe(910000);
  });

  it("rounds the gap up to the next $5,000", () => {
    const r = calculateLifeNeed({ ...base, savings: 25001 });
    expect(r.gap).toBe(910000); // 909,999 -> 910,000
    expect(roundUpTo(1, 5000)).toBe(5000);
    expect(roundUpTo(0, 5000)).toBe(0);
  });

  it("never returns a negative gap", () => {
    const r = calculateLifeNeed({ ...base, existingCoverage: 5_000_000 });
    expect(r.gap).toBe(0);
    expect(r.incomeReplacementGap).toBe(0);
  });

  it("treats negative, NaN and blank inputs as zero", () => {
    const r = calculateLifeNeed({ ...base, otherDebts: -500, mortgageBalance: Number.NaN, children: -1 });
    expect(r.breakdown.debt).toBe(0);
    expect(r.breakdown.mortgage).toBe(0);
    expect(r.breakdown.education).toBe(0);
  });

  it("computes the income-replacement comparison", () => {
    const r = calculateLifeNeed(base);
    expect(r.incomeReplacementGap).toBe(615000); // 700k + 15k - 100k
  });
});

describe("retirement math helpers", () => {
  it("real rate is ~2% when return is 5% and inflation 3%", () => {
    const monthly = realMonthlyRate(0.05, 0.03);
    expect(Math.pow(1 + monthly, 12) - 1).toBeCloseTo(1.05 / 1.03 - 1, 10);
  });

  it("future value with zero rate is simple addition", () => {
    expect(futureValue(1000, 100, 0, 12)).toBe(2200);
  });

  it("annuity payment and present value are inverses", () => {
    const r = 0.004;
    const pmt = annuityPayment(300000, r, 300);
    expect(presentValueOfAnnuity(pmt, r, 300)).toBeCloseTo(300000, 4);
  });

  it("matches a known future value", () => {
    // $10,000 at 0.5%/mo for 120 months -> 10000 * 1.005^120
    expect(futureValue(10000, 0, 0.005, 120)).toBeCloseTo(18193.97, 1);
  });
});

describe("calculateRetirementGap", () => {
  const base = {
    currentAge: 45,
    retirementAge: 65,
    lifeExpectancy: 90,
    currentSavings: 150000,
    monthlyContribution: 500,
    desiredMonthlyIncome: 6000,
    socialSecurityMonthly: 2400,
    pensionMonthly: 0,
    expectedReturn: 0.05,
    inflation: 0.03,
  };

  it("reports a gap and how to close it", () => {
    const r = calculateRetirementGap(base);
    expect(r.yearsToRetirement).toBe(20);
    expect(r.yearsInRetirement).toBe(25);
    expect(r.monthlyGuaranteed).toBe(2400);
    expect(r.monthlyGap).toBeGreaterThan(0);
    expect(r.onTrack).toBe(false);
    // Saving the extra amount should close the gap.
    const fixed = calculateRetirementGap({ ...base, monthlyContribution: base.monthlyContribution + r.additionalMonthlyContribution });
    expect(fixed.monthlyGap).toBeLessThanOrEqual(1);
  });

  it("is on track when guaranteed income covers the goal", () => {
    const r = calculateRetirementGap({ ...base, socialSecurityMonthly: 4000, pensionMonthly: 2500 });
    expect(r.monthlyGap).toBe(0);
    expect(r.additionalSavingsNeeded).toBe(0);
    expect(r.onTrack).toBe(true);
  });

  it("handles someone already at retirement age", () => {
    const r = calculateRetirementGap({ ...base, currentAge: 67, retirementAge: 65 });
    expect(r.yearsToRetirement).toBe(0);
    expect(r.projectedSavings).toBe(150000);
    expect(r.additionalMonthlyContribution).toBe(0);
    expect(Number.isFinite(r.monthlyFromSavings)).toBe(true);
  });

  it("works with a zero real return", () => {
    const r = calculateRetirementGap({ ...base, expectedReturn: 0.03, inflation: 0.03 });
    // 150k + 500*240 = 270k over 300 months = 900/mo
    expect(r.projectedSavings).toBe(270000);
    expect(r.monthlyFromSavings).toBe(900);
  });
});
