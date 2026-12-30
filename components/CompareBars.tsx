import { usd } from "@/lib/format";

export type Segment = { key: string; label: string; value: number; color: string };

/**
 * Bars drawn to one scale, so a need and what covers it can be compared by eye. The hatched part is
 * what's missing. The numbers are always in the list below, so the drawing itself is hidden from screen readers.
 */
export function CompareBars({ rows, unit = "" }: { rows: { label: string; segments: Segment[]; missing?: number }[]; /** e.g. "a month" */ unit?: string }) {
  const sum = (s: Segment[]) => s.reduce((a, x) => a + x.value, 0);
  const scale = Math.max(1, ...rows.map((r) => sum(r.segments) + (r.missing ?? 0)));
  const part = "h-full min-w-1 rounded-[3px] transition-[flex-grow] duration-300";
  return (
    <div aria-hidden="true" className="space-y-5">
      {rows.map((r) => {
        const left = scale - sum(r.segments) - (r.missing ?? 0);
        return (
          <div key={r.label}>
            <p className="mb-2 text-base">{r.label}</p>
            <div className="flex h-7 w-full gap-[2px]">
              {r.segments.filter((s) => s.value > 0).map((s) => (
                <div key={s.key} title={`${s.label}: ${usd(s.value)}${unit && ` ${unit}`}`} className={part} style={{ flexGrow: s.value, flexBasis: 0, background: s.color }} />
              ))}
              {!!r.missing && r.missing > 0 && (
                <div className={`hatch ${part}`} style={{ flexGrow: r.missing, flexBasis: 0 }} title={`Missing: ${usd(r.missing)}${unit && ` ${unit}`}`} />
              )}
              {left > 0 && <div className={`${part} bg-tint`} style={{ flexGrow: left, flexBasis: 0 }} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Swatch, name and amount for each part of a bar. */
export function BarKey({ items, unit = "" }: { items: (Segment & { hatched?: boolean })[]; unit?: string }) {
  return (
    <dl className="flex flex-wrap gap-x-9 gap-y-4 text-base">
      {items.map((s) => (
        <div key={s.key}>
          <dt className="flex items-center gap-2 text-soft">
            <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-[2px] ${s.hatched ? "hatch" : ""}`} style={s.hatched ? undefined : { background: s.color }} />
            {s.label}
          </dt>
          <dd className="pl-[1.125rem] font-strong">{usd(s.value)}{unit}</dd>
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
