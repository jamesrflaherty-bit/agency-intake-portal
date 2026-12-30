"use client";

import { useMemo, useState } from "react";
import { calculateRetirementGap } from "@/lib/calc/retirement";
import { usd } from "@/lib/format";
import { BarKey, CompareBars, MONEY_COLORS as C, type Segment } from "@/components/CompareBars";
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
  const sources: Segment[] = [
    { key: "ss", label: "Social Security", value: v.socialSecurityMonthly, color: C.income },
    { key: "pension", label: "Pension", value: v.pensionMonthly, color: C.mortgage },
    { key: "savings", label: "Your savings", value: r.monthlyFromSavings, color: C.education },
  ];
  const missing = r.onTrack ? 0 : r.monthlyGap;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_420px] lg:items-start">
      <div className="card space-y-9">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-xl font-bold text-ink">Timeline</legend>
          <NumberField label="Your age today" min={18} max={100} value={v.currentAge} onChange={set("currentAge")} />
          <NumberField label="Age you want to retire" min={40} max={85} value={v.retirementAge} onChange={set("retirementAge")} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-xl font-bold text-ink">Savings</legend>
          <MoneyField label="Retirement savings today" hint="401(k), IRA, brokerage, etc." value={v.currentSavings} onChange={set("currentSavings")} />
          <MoneyField label="You add each month" hint="Include any employer match" value={v.monthlyContribution} onChange={set("monthlyContribution")} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-xl font-bold text-ink">Monthly income in retirement, in today&apos;s dollars</legend>
          <div className="sm:col-span-2">
            <MoneyField label="Monthly income you'd like" hint="Many people aim for 70–80% of their current take-home pay" value={v.desiredMonthlyIncome} onChange={set("desiredMonthlyIncome")} />
          </div>
          <MoneyField label="Expected Social Security" hint="See your estimate at ssa.gov/myaccount" value={v.socialSecurityMonthly} onChange={set("socialSecurityMonthly")} />
          <MoneyField label="Pension or other guaranteed income" value={v.pensionMonthly} onChange={set("pensionMonthly")} />
        </fieldset>
        <p className="text-base text-soft">
          Assumes {(assumptions.expectedReturn * 100).toFixed(1)}% average yearly return, {(assumptions.inflation * 100).toFixed(1)}% inflation,
          and income lasting to age {assumptions.lifeExpectancy}. Ignores taxes and fees. Every figure is in today&apos;s dollars.
        </p>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <div className="card">
          <div aria-live="polite">
            {!started ? (
              <p className="text-lg">Enter the monthly income you&apos;d like in retirement to see how it compares.</p>
            ) : r.onTrack ? (
              <>
                <p className="text-4xl font-extrabold tracking-tight">On track</p>
                <p className="mt-2 text-lg text-soft">Your projected income covers your goal under these assumptions.</p>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold text-soft">Short each month by</p>
                <p className="text-5xl font-extrabold tabular-nums tracking-tight">{usd(r.monthlyGap)}</p>
              </>
            )}
          </div>
          {started && (
            <>
              <div className="mt-6 space-y-6">
                <CompareBars
                  unit="a month"
                  rows={[
                    { label: "Income you'd like", segments: [{ key: "want", label: "Each month", value: v.desiredMonthlyIncome, color: C.have }] },
                    { label: "Where it would come from", segments: sources, missing },
                  ]}
                />
                <BarKey items={[...sources.filter((x) => x.value > 0), ...(missing > 0 ? [{ key: "gap", label: "Missing", value: missing, color: "", hatched: true }] : [])]} />
              </div>
              <dl className="mt-5 text-base">
                <ResultRow label={`Savings at ${v.retirementAge}`} value={usd(r.projectedSavings)} strong />
                {!r.onTrack && (
                  <>
                    <ResultRow label="Extra savings needed by then" value={usd(r.additionalSavingsNeeded)} />
                    {r.additionalMonthlyContribution > 0 && (
                      <ResultRow label="Or save this much more each month" value={usd(r.additionalMonthlyContribution)} />
                    )}
                  </>
                )}
              </dl>
            </>
          )}
        </div>
        {started && (
          <ResultsLeadForm calculator="retirement" inputs={v} smsConsentText={smsConsentText} agencyName={agencyName} />
        )}
      </aside>
    </div>
  );
}
