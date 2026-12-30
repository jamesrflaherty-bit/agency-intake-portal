"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { calculateLifeNeed } from "@/lib/calc/life";
import { usd } from "@/lib/format";
import { LIFE_PREFILL_KEY } from "@/lib/calc/prefill";
import { MoneyField, NumberField } from "./fields";
import { LifeBars } from "./LifeBars";

const EXAMPLE = { annualIncome: 65000, mortgageBalance: 180000, children: 2, existingCoverage: 130000 };

type Props = {
  disclaimer: string;
  defaults: { incomeYears: number; educationPerChild: number; finalExpenses: number };
};

/** A working calculator on the home page: four numbers in, one answer out. */
export function HeroCalculator({ disclaimer, defaults }: Props) {
  const router = useRouter();
  const [v, setV] = useState(EXAMPLE);
  const [touched, setTouched] = useState(false);
  const set = (k: keyof typeof EXAMPLE) => (n: number) => {
    setTouched(true);
    setV((p) => ({ ...p, [k]: n }));
  };
  const r = useMemo(() => calculateLifeNeed({ ...v, ...defaults, otherDebts: 0, savings: 0 }), [v, defaults]);

  function openFull() {
    // Kept in this tab only. Income doesn't belong in a web address.
    try {
      sessionStorage.setItem(LIFE_PREFILL_KEY, JSON.stringify(v));
    } catch {}
    router.push("/calculators/life");
  }

  return (
    <section className="wrap pt-14 sm:pt-24">
      <fieldset>
        <legend className="title-2">{touched ? "Your family" : "An example family. Change the numbers to yours."}</legend>
        <div className="mt-8 grid grid-cols-2 items-end gap-4 sm:gap-6 lg:grid-cols-4">
          <MoneyField label="Yearly income" value={v.annualIncome} onChange={set("annualIncome")} />
          <MoneyField label="Mortgage left" value={v.mortgageBalance} onChange={set("mortgageBalance")} />
          <NumberField label="Children" min={0} max={12} value={v.children} onChange={set("children")} />
          <MoneyField label="Life insurance now" value={v.existingCoverage} onChange={set("existingCoverage")} />
        </div>
      </fieldset>

      <div className="mt-12 grid gap-x-16 gap-y-10 sm:mt-16 lg:grid-cols-[1fr_1.6fr] lg:items-end">
        <div>
          <p className="text-lg text-soft">{r.gap > 0 ? "Still to cover" : "On these numbers"}</p>
          <p className="mt-1 text-6xl font-[480] leading-none tracking-[-0.055em] sm:text-8xl">{r.gap > 0 ? usd(r.gap) : "Covered"}</p>
        </div>
        <LifeBars result={r} haveLabel="Life insurance now" />
      </div>
      <p className="sr-only" aria-live="polite">{r.gap > 0 ? `Still to cover: ${usd(r.gap)}` : "Covered, on these numbers"}</p>
      <button type="button" onClick={openFull} className="btn-primary mt-10 w-full px-6 sm:w-auto">
        Finish with the full calculator
      </button>
      <p role="note" className="mt-6 max-w-3xl text-base leading-relaxed text-soft">
        <strong className="text-ink">Illustrative only, not a quote.</strong> Assumes {defaults.incomeYears} years of income, {usd(defaults.educationPerChild)} per
        child for school and {usd(defaults.finalExpenses)} for final expenses. You can change these in the full calculator. {disclaimer}
      </p>
    </section>
  );
}
