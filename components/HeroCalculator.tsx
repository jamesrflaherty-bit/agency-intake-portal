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
  title: string;
  body: string;
  disclaimer: string;
  defaults: { incomeYears: number; educationPerChild: number; finalExpenses: number };
};

/** The home page opens on a working calculator: four numbers in, one picture out. */
export function HeroCalculator({ title, body, disclaimer, defaults }: Props) {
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
    <section className="wrap pb-14 pt-8 sm:pb-20 sm:pt-14">
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[1fr_1fr] lg:items-end">
        <div>
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">{title}</h1>
          <p className="mt-5 max-w-prose text-lg leading-relaxed text-soft">{body}</p>
        </div>
        <fieldset>
          <legend className="mb-3 text-lg font-bold">
            {touched ? "Your family" : "An example family. Change the numbers to yours."}
          </legend>
          <div className="grid grid-cols-2 items-end gap-4">
            <MoneyField label="Yearly income" value={v.annualIncome} onChange={set("annualIncome")} />
            <MoneyField label="Mortgage left" value={v.mortgageBalance} onChange={set("mortgageBalance")} />
            <NumberField label="Children" min={0} max={12} value={v.children} onChange={set("children")} />
            <MoneyField label="Life insurance now" value={v.existingCoverage} onChange={set("existingCoverage")} />
          </div>
        </fieldset>
      </div>

      <div className="mt-9 sm:mt-10">
        <LifeBars result={r} tall haveLabel="Life insurance now" />
      </div>
      <p className="sr-only" aria-live="polite">{r.gap > 0 ? `Still to cover: ${usd(r.gap)}` : "Covered, on these numbers"}</p>
      {r.gap <= 0 && <p className="mt-6 text-2xl font-extrabold tracking-tight">Covered, on these numbers.</p>}
      <button type="button" onClick={openFull} className="btn-primary mt-8 w-full px-7 text-lg sm:w-auto">
        Finish with the full calculator
      </button>
      <p role="note" className="mt-6 max-w-3xl text-base leading-relaxed text-soft">
        <strong className="text-ink">Illustrative only, not a quote.</strong> Assumes {defaults.incomeYears} years of income, {usd(defaults.educationPerChild)} per
        child for school and {usd(defaults.finalExpenses)} for final expenses. You can change these in the full calculator. {disclaimer}
      </p>
    </section>
  );
}
