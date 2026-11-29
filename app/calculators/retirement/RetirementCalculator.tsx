"use client";

import { useMemo, useState } from "react";
import { calculateRetirementGap } from "@/lib/calc/retirement";
import { usd } from "@/lib/format";
import { MoneyField, NumberField, ResultRow } from "@/components/fields";
import { ResultsLeadForm } from "@/components/ResultsLeadForm";

type Props = {
  assumptions: { expectedReturn: number; inflation: number; lifeExpectancy: number };
  smsConsentText: string;
  agencyName: string;
};

type Inputs = {
  currentAge: number;
  retirementAge: number;
  currentSavings: number;
  monthlyContribution: number;
  desiredMonthlyIncome: number;
  socialSecurityMonthly: number;
  pensionMonthly: number;
};

export function RetirementCalculator({ assumptions, smsConsentText, agencyName }: Props) {
  const [v, setV] = useState<Inputs>({
    currentAge: 45,
    retirementAge: 65,
    currentSavings: 0,
    monthlyContribution: 0,
    desiredMonthlyIncome: 0,
    socialSecurityMonthly: 0,
    pensionMonthly: 0,
  });
  const set = <K extends keyof Inputs>(k: K) => (n: number) => setV((p) => ({ ...p, [k]: n }));
  const r = useMemo(() => calculateRetirementGap({ ...v, ...assumptions }), [v, assumptions]);
  const started = v.desiredMonthlyIncome > 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="card space-y-6">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-lg font-bold text-slate-900">Timeline</legend>
          <NumberField label="Your age today" min={18} max={100} value={v.currentAge} onChange={set("currentAge")} />
          <NumberField label="Age you want to retire" min={40} max={85} value={v.retirementAge} onChange={set("retirementAge")} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-lg font-bold text-slate-900">Savings</legend>
          <MoneyField label="Retirement savings today" hint="401(k), IRA, brokerage, etc." value={v.currentSavings} onChange={set("currentSavings")} />
          <MoneyField label="You add each month" hint="Include any employer match" value={v.monthlyContribution} onChange={set("monthlyContribution")} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-lg font-bold text-slate-900">Income in retirement (per month, today&apos;s dollars)</legend>
          <div className="sm:col-span-2">
            <MoneyField label="Monthly income you'd like" hint="Many people aim for 70–80% of their current take-home pay" value={v.desiredMonthlyIncome} onChange={set("desiredMonthlyIncome")} />
          </div>
          <MoneyField label="Expected Social Security" hint="See your estimate at ssa.gov/myaccount" value={v.socialSecurityMonthly} onChange={set("socialSecurityMonthly")} />
          <MoneyField label="Pension or other guaranteed income" value={v.pensionMonthly} onChange={set("pensionMonthly")} />
        </fieldset>
        <p className="text-xs text-slate-500">
          Assumes {(assumptions.expectedReturn * 100).toFixed(1)}% average yearly return, {(assumptions.inflation * 100).toFixed(1)}% inflation,
          and income lasting to age {assumptions.lifeExpectancy}. Ignores taxes and fees. Every figure is in today&apos;s dollars.
        </p>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <div className="card" aria-live="polite">
          {!started ? (
            <p className="text-slate-600">Enter the monthly income you&apos;d like in retirement to see your result.</p>
          ) : r.onTrack ? (
            <>
              <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Estimated monthly gap</p>
              <p className="mt-1 text-4xl font-bold text-green-700">On track</p>
              <p className="mt-2 text-sm text-slate-600">Your projected income covers your goal under these assumptions.</p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Estimated monthly gap</p>
              <p className="mt-1 text-4xl font-bold tabular-nums text-brand">{usd(r.monthlyGap)}<span className="text-lg font-semibold text-slate-500">/mo</span></p>
            </>
          )}
          {started && (
            <dl className="mt-4 text-sm">
              <ResultRow label="Income you want" value={`${usd(v.desiredMonthlyIncome)}/mo`} />
              <ResultRow label="Social Security + pension" value={`${usd(r.monthlyGuaranteed)}/mo`} />
              <ResultRow label="From your savings" value={`${usd(r.monthlyFromSavings)}/mo`} />
              <ResultRow label={`Savings at ${v.retirementAge}`} value={usd(r.projectedSavings)} strong />
              {!r.onTrack && (
                <>
                  <ResultRow label="Extra savings needed at retirement" value={usd(r.additionalSavingsNeeded)} />
                  {r.additionalMonthlyContribution > 0 && (
                    <ResultRow label="Or save this much more each month" value={`${usd(r.additionalMonthlyContribution)}/mo`} />
                  )}
                </>
              )}
            </dl>
          )}
        </div>
        {started && (
          <ResultsLeadForm calculator="retirement" inputs={v} smsConsentText={smsConsentText} agencyName={agencyName} />
        )}
      </aside>
    </div>
  );
}
