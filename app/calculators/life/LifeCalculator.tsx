"use client";

import { useMemo, useState } from "react";
import { calculateLifeNeed, type LifeInputs } from "@/lib/calc/life";
import { usd } from "@/lib/format";
import { MoneyField, NumberField, ResultRow } from "@/components/fields";
import { ResultsLeadForm } from "@/components/ResultsLeadForm";

type Props = {
  defaults: { incomeYears: number; educationPerChild: number; finalExpenses: number };
  smsConsentText: string;
  agencyName: string;
};

export function LifeCalculator({ defaults, smsConsentText, agencyName }: Props) {
  const [v, setV] = useState<LifeInputs>({
    annualIncome: 0,
    incomeYears: defaults.incomeYears,
    mortgageBalance: 0,
    otherDebts: 0,
    children: 0,
    educationPerChild: defaults.educationPerChild,
    finalExpenses: defaults.finalExpenses,
    existingCoverage: 0,
    savings: 0,
  });
  const set = <K extends keyof LifeInputs>(k: K) => (n: number) => setV((p) => ({ ...p, [k]: n }));
  const r = useMemo(() => calculateLifeNeed(v), [v]);
  const started = v.annualIncome > 0 || v.mortgageBalance > 0 || v.otherDebts > 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="card space-y-6">
        <fieldset className="space-y-4">
          <legend className="mb-2 text-lg font-bold text-slate-900">D: Debts</legend>
          <MoneyField label="Debts other than your mortgage" hint="Car loans, credit cards, student loans" value={v.otherDebts} onChange={set("otherDebts")} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-lg font-bold text-slate-900">I: Income</legend>
          <MoneyField label="Your yearly income" value={v.annualIncome} onChange={set("annualIncome")} />
          <NumberField label="Years your family would need it" min={1} max={40} suffix="years" value={v.incomeYears} onChange={set("incomeYears")} hint="Often until your youngest finishes school" />
        </fieldset>
        <fieldset className="space-y-4">
          <legend className="mb-2 text-lg font-bold text-slate-900">M: Mortgage</legend>
          <MoneyField label="Mortgage balance remaining" value={v.mortgageBalance} onChange={set("mortgageBalance")} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-lg font-bold text-slate-900">E: Education</legend>
          <NumberField label="Children to put through school" min={0} max={12} value={v.children} onChange={set("children")} />
          <MoneyField label="Estimated cost per child" value={v.educationPerChild} onChange={set("educationPerChild")} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-lg font-bold text-slate-900">What you already have</legend>
          <MoneyField label="Existing life insurance" hint="Including coverage through work" value={v.existingCoverage} onChange={set("existingCoverage")} />
          <MoneyField label="Savings your family could use" value={v.savings} onChange={set("savings")} />
          <MoneyField label="Final expenses" hint="Funeral and end-of-life costs" value={v.finalExpenses} onChange={set("finalExpenses")} />
        </fieldset>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <div className="card" aria-live="polite">
          <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Estimated coverage gap</p>
          <p className="mt-1 text-4xl font-bold tabular-nums text-brand">{usd(r.gap)}</p>
          <dl className="mt-4 text-sm">
            <ResultRow label="Debts" value={usd(r.breakdown.debt)} />
            <ResultRow label="Income replacement" value={usd(r.breakdown.income)} />
            <ResultRow label="Mortgage" value={usd(r.breakdown.mortgage)} />
            <ResultRow label="Education" value={usd(r.breakdown.education)} />
            <ResultRow label="Final expenses" value={usd(r.breakdown.finalExpenses)} />
            <ResultRow label="Total need" value={usd(r.totalNeed)} strong />
            <ResultRow label="Minus coverage & savings" value={`−${usd(r.offsets)}`} />
          </dl>
          <p className="mt-3 text-xs text-slate-500">
            For comparison, a simple income-replacement estimate is {usd(r.incomeReplacementGap)}.
          </p>
        </div>
        {started && (
          <ResultsLeadForm
            calculator="life"
            inputs={v as unknown as Record<string, number>}
            smsConsentText={smsConsentText}
            agencyName={agencyName}
          />
        )}
      </aside>
    </div>
  );
}
