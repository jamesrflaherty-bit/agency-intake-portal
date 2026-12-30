"use client";

import { useEffect, useMemo, useState } from "react";
import { calculateLifeNeed, type LifeInputs } from "@/lib/calc/life";
import { LIFE_PREFILL_KEY, parseLifePrefill } from "@/lib/calc/prefill";
import { usd } from "@/lib/format";
import { LifeBars } from "@/components/LifeBars";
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
  // Carry over what was typed on the home page, if anything.
  useEffect(() => {
    try {
      setV((p) => ({ ...p, ...parseLifePrefill(sessionStorage.getItem(LIFE_PREFILL_KEY)) }));
    } catch {}
  }, []);
  const r = useMemo(() => calculateLifeNeed(v), [v]);
  const started = v.annualIncome > 0 || v.mortgageBalance > 0 || v.otherDebts > 0;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_420px] lg:items-start">
      <div className="card space-y-9">
        <fieldset className="space-y-4">
          <legend className="mb-3 text-xl font-bold text-ink">Debts</legend>
          <MoneyField label="Debts other than your mortgage" hint="Car loans, credit cards, student loans" value={v.otherDebts} onChange={set("otherDebts")} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-xl font-bold text-ink">Income</legend>
          <MoneyField label="Your yearly income" value={v.annualIncome} onChange={set("annualIncome")} />
          <NumberField label="Years your family would need it" min={1} max={40} suffix="years" value={v.incomeYears} onChange={set("incomeYears")} hint="Often until your youngest finishes school" />
        </fieldset>
        <fieldset className="space-y-4">
          <legend className="mb-3 text-xl font-bold text-ink">Mortgage</legend>
          <MoneyField label="Mortgage balance remaining" value={v.mortgageBalance} onChange={set("mortgageBalance")} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-xl font-bold text-ink">School</legend>
          <NumberField label="Children to put through school" min={0} max={12} value={v.children} onChange={set("children")} />
          <MoneyField label="Estimated cost per child" value={v.educationPerChild} onChange={set("educationPerChild")} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-xl font-bold text-ink">What you already have</legend>
          <MoneyField label="Existing life insurance" hint="Including coverage through work" value={v.existingCoverage} onChange={set("existingCoverage")} />
          <MoneyField label="Savings your family could use" value={v.savings} onChange={set("savings")} />
          <MoneyField label="Final expenses" hint="Funeral and end-of-life costs" value={v.finalExpenses} onChange={set("finalExpenses")} />
        </fieldset>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <div className="card">
          <div aria-live="polite">
            <p className="text-lg font-semibold text-soft">Still to cover</p>
            <p className="text-5xl font-extrabold tabular-nums tracking-tight">{usd(r.gap)}</p>
          </div>
          <div className="mt-6">
            <LifeBars result={r} haveLabel="Insurance and savings you have" />
          </div>
          <dl className="mt-5 text-base">
            <ResultRow label="Total need" value={usd(r.totalNeed)} strong />
            <ResultRow label="Insurance and savings" value={`−${usd(r.offsets)}`} />
          </dl>
          <p className="mt-3 text-base text-soft">
            For comparison, counting only lost income gives {usd(r.incomeReplacementGap)}.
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
