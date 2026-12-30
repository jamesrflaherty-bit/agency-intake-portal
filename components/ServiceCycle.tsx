import { prettyInterval, SYSTEM_LABELS, SYSTEM_TYPES, type SystemType } from "@/lib/septic-dates";

/** The legal cycle of a home septic system, in the order it happens. All numbers come from config. */
export function ServiceCycle({ reportDays, remindDays, intervals }: { reportDays: number; remindDays: number; intervals: Record<SystemType, number> }) {
  const named = SYSTEM_TYPES.filter((t) => t !== "other" && t !== "not_sure");
  const steps = [
    { when: "Day 1", t: "Your system is serviced", d: "We pump or inspect the tank and write up what we found." },
    { when: `Within ${reportDays} days`, t: "The report reaches the health department", d: "We send it in, so you don't have to." },
    { when: `${remindDays} days before it's due`, t: "We remind you", d: "By email, and by text if you'd like. Then the cycle starts again." },
  ];
  return (
    <div className="mt-8 grid gap-12 lg:grid-cols-[1.5fr_1fr]">
      <ol className="ml-3">
        {steps.map((s) => (
          <li key={s.t} className="group relative pb-9 pl-9 last:pb-0">
            {/* The line runs from the first dot to the last. */}
            <span aria-hidden="true" className="absolute left-0 top-4 h-full w-1.5 bg-[#84583a] group-last:hidden" />
            <span aria-hidden="true" className="absolute -left-[9px] top-1 size-6 rounded-full border-[5px] border-page bg-[#2f5d3a]" />
            <p className="text-lg font-semibold text-soft">{s.when}</p>
            <h3 className="text-2xl font-bold leading-snug">{s.t}</h3>
            <p className="mt-1 max-w-prose text-lg leading-relaxed text-soft">{s.d}</p>
          </li>
        ))}
      </ol>
      <div>
        <h3 className="text-xl font-bold">How often is it due?</h3>
        <dl className="mt-3 text-lg">
          {named.map((t) => (
            <div key={t} className="flex justify-between gap-4 border-b border-line py-3">
              <dt>{SYSTEM_LABELS[t]}</dt>
              <dd className="shrink-0 font-bold">Every {prettyInterval(intervals[t])}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-base text-soft">These are typical. Your county operation permit sets the real schedule.</p>
      </div>
    </div>
  );
}
