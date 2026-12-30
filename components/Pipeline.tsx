import Link from "next/link";
import { LEAD_STATUSES, statusLabel, type LeadStatus, type StageTotals } from "@/lib/leads";
import { usd } from "@/lib/format";
import { STAGE_COLORS } from "./StatusBadge";

/** Every lead by stage, widths by count. With `hrefFor`, each stage also filters the list below it. */
export function Pipeline({
  totals,
  showValue,
  hrefFor,
  active,
}: {
  totals: StageTotals;
  showValue: boolean;
  hrefFor?: (s?: LeadStatus) => string;
  active?: LeadStatus;
}) {
  const all = LEAD_STATUSES.reduce((a, s) => a + totals[s].n, 0);
  return (
    <div>
      <div aria-hidden="true" className="flex h-9 gap-[2px] overflow-hidden rounded-[4px]">
        {LEAD_STATUSES.filter((s) => totals[s].n > 0).map((s) => (
          <div
            key={s}
            title={`${statusLabel(s)}: ${totals[s].n}`}
            className={`min-w-1.5 ${active && active !== s ? "opacity-35" : ""}`}
            style={{ flexGrow: totals[s].n, flexBasis: 0, background: STAGE_COLORS[s] }}
          />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-3 lg:grid-cols-6">
        {LEAD_STATUSES.map((s) => {
          const body = (
            <>
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="size-3 shrink-0 rounded-[3px]" style={{ background: STAGE_COLORS[s] }} />
                <span className="text-base">{statusLabel(s)}</span>
              </span>
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-2xl font-extrabold tabular-nums leading-tight">{totals[s].n}</span>
                {showValue && totals[s].value > 0 && <span className="text-base tabular-nums text-soft">{usd(totals[s].value)}</span>}
              </span>
            </>
          );
          return (
            <li key={s}>
              {hrefFor ? (
                <Link
                  href={active === s ? hrefFor() : hrefFor(s)}
                  aria-current={active === s ? "true" : undefined}
                  className={`block h-full rounded-box px-3 py-2 ${active === s ? "bg-white ring-2 ring-ink" : "hover:bg-tint"}`}
                >
                  {body}
                </Link>
              ) : (
                <div className="py-2">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {showValue && all > 0 && <p className="mt-2 text-base text-soft">Dollars are the midpoint of each estimate, or the sold price once you&apos;ve entered it.</p>}
    </div>
  );
}
