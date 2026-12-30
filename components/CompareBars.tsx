import { textOn } from "@/lib/color";
import { usd } from "@/lib/format";

export type Segment = { key: string; label: string; value: number; color: string };

/**
 * Bars drawn to one scale, so a need and what covers it can be compared by eye. The hatched part is
 * what's missing. The numbers are always in the list below, so the drawing itself is hidden from screen readers.
 */
export function CompareBars({
  rows,
  unit = "",
  tall,
}: {
  /** `missingLabel` puts the shortfall in large type above the hatched part. */
  rows: { label: string; segments: Segment[]; missing?: number; missingLabel?: string }[];
  /** e.g. "a month" */
  unit?: string;
  tall?: boolean;
}) {
  const sum = (s: Segment[]) => s.reduce((a, x) => a + x.value, 0);
  const scale = Math.max(1, ...rows.map((r) => sum(r.segments) + (r.missing ?? 0)));
  const width = (v: number) => `${(v / scale) * 100}%`;
  return (
    <div aria-hidden="true" className="space-y-4">
      {rows.map((r, i) => (
        <div key={r.label}>
          <div className="mb-1.5 flex items-end justify-between gap-4 text-base font-semibold">
            <p>{r.label}</p>
            {r.missingLabel && !!r.missing && r.missing > 0 && (
              <p className="text-right leading-tight">
                <span className="block sm:inline">{r.missingLabel}</span>
                <strong className="text-3xl font-extrabold tabular-nums tracking-tight sm:ml-3 sm:text-5xl">{usd(r.missing)}</strong>
              </p>
            )}
          </div>
          <div className={`flex w-full overflow-hidden rounded-[4px] bg-tint ${i === 0 ? (tall ? "h-20 sm:h-28" : "h-16") : tall ? "h-12 sm:h-14" : "h-10"}`}>
            {r.segments.map((s) => (
              <div
                key={s.key}
                title={`${s.label}: ${usd(s.value)}${unit && ` ${unit}`}`}
                className="@container h-full shrink-0 border-r-2 border-page transition-[width] duration-300 last:border-r-0"
                style={{ width: width(s.value), background: s.value > 0 ? s.color : "none", color: textOn(s.color), borderRightWidth: s.value > 0 ? undefined : 0 }}
              >
                {i === 0 && (
                  <span className="hidden h-full flex-col justify-end overflow-hidden whitespace-nowrap p-2.5 text-base leading-tight @min-[7.5rem]:flex">
                    <span>{s.label}</span>
                    <strong className="tabular-nums">{usd(s.value)}</strong>
                  </span>
                )}
              </div>
            ))}
            {!!r.missing && r.missing > 0 && <div className="hatch h-full min-w-1 grow" title={`Missing: ${usd(r.missing)}${unit && ` ${unit}`}`} />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Swatch, name and amount for each part of a bar. */
export function BarKey({ items, unit = "" }: { items: (Segment & { hatched?: boolean })[]; unit?: string }) {
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-3 text-base">
      {items.map((s) => (
        <div key={s.key}>
          <dt className="flex items-center gap-2 text-soft">
            <span aria-hidden="true" className={`size-4 shrink-0 rounded-[3px] ${s.hatched ? "hatch" : ""}`} style={s.hatched ? undefined : { background: s.color }} />
            {s.label}
          </dt>
          <dd className="pl-6 font-bold tabular-nums">{usd(s.value)}{unit}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One colour per kind of money, the same on every page. Checked for colour-blind separation in this order. */
export const MONEY_COLORS = {
  income: "#2f6ba3",
  mortgage: "#b04a2c",
  education: "#dfa21f",
  debt: "#0f8a6c",
  finalExpenses: "#a04a9a",
  have: "#33414b",
} as const;
