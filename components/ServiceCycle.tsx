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
    <div className="mt-10 grid gap-14 sm:mt-14 lg:grid-cols-[1.5fr_1fr] lg:gap-20">
      <ol>
        {steps.map((s) => (
          <li key={s.t} className="grid gap-x-8 gap-y-1 border-t border-line py-6 last:border-b sm:grid-cols-[13rem_1fr] sm:py-8">
            <p className="text-soft">{s.when}</p>
            <div>
              <h3 className="title-3">{s.t}</h3>
              <p className="mt-1.5 max-w-prose leading-relaxed text-soft">{s.d}</p>
            </div>
          </li>
        ))}
      </ol>
      <div>
        <h3 className="title-3">How often is it due?</h3>
        <dl className="mt-4">
          {named.map((t) => (
            <div key={t} className="flex justify-between gap-4 border-b border-line py-3">
              <dt>{SYSTEM_LABELS[t]}</dt>
              <dd className="shrink-0 font-strong">Every {prettyInterval(intervals[t])}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-base text-soft">These are typical. Your county operation permit sets the real schedule.</p>
      </div>
    </div>
  );
}
