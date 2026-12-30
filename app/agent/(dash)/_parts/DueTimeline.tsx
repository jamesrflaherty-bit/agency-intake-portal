import { addDays, daysBetween, prettyDate, type SepticSystem } from "@/lib/septic";

const COL = { overdue: "#b3261e", soon: "#8a5a12", later: "#2f5d3a" };
const WEEKS = 13;

/** Same colours in the chart and beside each row of the list. */
export function dueColor(nextDueDate: string | null, todayIso: string) {
  if (!nextDueDate) return "#858d92";
  const d = daysBetween(todayIso, nextDueDate);
  return d < 0 ? COL.overdue : d <= 30 ? COL.soon : COL.later;
}

/** The next 90 days, one square per system, stacked by week. The list below holds the same facts as text. */
export function DueTimeline({ systems, todayIso }: { systems: SepticSystem[]; todayIso: string }) {
  const dated = systems.filter((s) => s.nextDueDate);
  const overdue = dated.filter((s) => s.nextDueDate! < todayIso);
  const weeks = Array.from({ length: WEEKS }, () => [] as SepticSystem[]);
  for (const s of dated) {
    const d = daysBetween(todayIso, s.nextDueDate!);
    if (d >= 0 && d <= 90) weeks[Math.min(WEEKS - 1, Math.floor(d / 7))].push(s);
  }
  const in30 = dated.filter((s) => s.nextDueDate! >= todayIso && s.nextDueDate! <= addDays(todayIso, 30)).length;
  const later = weeks.flat().length - in30;
  const tallest = Math.max(1, overdue.length, ...weeks.map((w) => w.length));
  const Stack = ({ list }: { list: SepticSystem[] }) => (
    <div className="flex h-full flex-col-reverse overflow-hidden items-stretch gap-[2px]">
      {list.map((s) => (
        <div key={s.id} title={`${s.firstName} ${s.lastName}, ${prettyDate(s.nextDueDate!)}`} className="max-h-6 min-h-[3px] flex-1 rounded-[3px]" style={{ background: dueColor(s.nextDueDate, todayIso) }} />
      ))}
    </div>
  );
  return (
    <div>
      <div aria-hidden="true">
        <div className="grid gap-1" style={{ gridTemplateColumns: `1.6fr repeat(${WEEKS}, 1fr)`, height: Math.min(200, Math.max(64, tallest * 26)) }}>
          <div className="mr-2 h-full"><Stack list={overdue} /></div>
          {weeks.map((w, i) => <Stack key={i} list={w} />)}
        </div>
        <div className="grid gap-1 text-base" style={{ gridTemplateColumns: `1.6fr repeat(${WEEKS}, 1fr)` }}>
          <span className="mr-2 border-t-2 border-ink pt-1">Late</span>
          <span className="col-span-4 border-t-2 border-ink pt-1">Today</span>
          <span className="col-span-5 border-t-2 border-ink pt-1">30 days</span>
          <span className="col-span-4 border-t-2 border-ink pt-1">60 days</span>
        </div>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-lg">
        {[
          { c: COL.overdue, n: overdue.length, t: "overdue" },
          { c: COL.soon, n: in30, t: "due in the next 30 days" },
          { c: COL.later, n: later, t: "due in 31 to 90 days" },
        ].map((x) => (
          <li key={x.t} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-4 rounded-[3px]" style={{ background: x.c }} />
            <span><strong className="tabular-nums">{x.n}</strong> {x.t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
