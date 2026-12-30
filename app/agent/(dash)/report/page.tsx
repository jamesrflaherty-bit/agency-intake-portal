import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { usd } from "@/lib/format";
import { SOURCE_LABELS, type LeadSource } from "@/lib/leads";
import { monthlyNumbers, ownerEmail } from "@/lib/notify/owner";

export const metadata = { title: "Report" };

function monthKey(d: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).format(d).slice(0, 7);
}

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireAgent();
  const cfg = getConfig();
  const sp = await searchParams;
  const current = monthKey(new Date(), cfg.agency.timezone);
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : current;
  const n = await monthlyNumbers(month, cfg);
  const [y, m] = month.split("-").map(Number);
  const label = new Date(Date.UTC(y, m - 1, 15)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;

  const tiles: { k: string; v: string; note?: string }[] = [
    { k: "New leads", v: String(n.newLeads) },
    ...(cfg.features.estimator ? [{ k: "Estimated value", v: usd(n.estimatedPipeline), note: "Midpoint of the ranges homeowners saw" }] : []),
    { k: `Marked "${cfg.labels.won}"`, v: String(n.won), note: n.wonValue ? usd(n.wonValue) : undefined },
    { k: "Follow-ups sent", v: String(n.messagesSent), note: "Emails and texts sent automatically" },
    ...(cfg.features.septic
      ? [
          { k: "Due in 60 days", v: String(n.septicDueNext60), note: "Septic systems (as of today)" },
          { k: "Reports late", v: String(n.reportsOverdue), note: "Past the health-department deadline" },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{label}</h1>
          <p className="text-sm text-slate-600">
            {cfg.ownerReport.monthly ? `This report is emailed to ${ownerEmail(cfg)} on the 1st of each month.` : "Monthly email is off."}
          </p>
        </div>
        <nav className="flex gap-2 text-sm">
          <a className="btn-secondary px-3 py-1.5" href={`/agent/report?month=${prev}`}>← {prev}</a>
          {month < current && <a className="btn-secondary px-3 py-1.5" href={`/agent/report?month=${next}`}>{next} →</a>}
        </nav>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.k} className="card">
            <p className="text-sm text-slate-500">{t.k}</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900">{t.v}</p>
            {t.note && <p className="mt-1 text-xs text-slate-500">{t.note}</p>}
          </div>
        ))}
      </div>
      <section className="card">
        <h2 className="text-lg font-bold text-slate-900">Where leads came from</h2>
        {n.bySource.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No leads this month.</p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <tbody>
              {n.bySource.map((s) => (
                <tr key={s.source} className="border-b border-slate-100 last:border-0">
                  <td className="py-2 text-slate-700">{SOURCE_LABELS[s.source as LeadSource] ?? s.source}</td>
                  <td className="py-2 text-right font-semibold tabular-nums text-slate-900">{s.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
