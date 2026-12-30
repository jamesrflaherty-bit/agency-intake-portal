import Link from "@/app/agent/AppLink";
import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { crmMonth, levelResults } from "@/lib/crm";
import { checkScores, RATING_LABELS, RATINGS } from "@/lib/lead-score";
import { RatingBars } from "../_parts/Rating";
import { usd } from "@/lib/format";
import { SOURCE_LABELS, stageTotals, type LeadSource } from "@/lib/leads";
import { monthlyNumbers, ownerEmail } from "@/lib/notify/owner";
import { Pipeline } from "@/components/Pipeline";

export const metadata = { title: "Report" };

function monthKey(d: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).format(d).slice(0, 7);
}

function monthLabel(key: string) {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireAgent();
  const cfg = getConfig();
  const sp = await searchParams;
  const current = monthKey(new Date(), cfg.agency.timezone);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? "") ? sp.month! : current;
  const [n, totals, crm, levels] = await Promise.all([monthlyNumbers(month, cfg), stageTotals(), cfg.features.crm ? crmMonth(month, cfg.agency.timezone) : null, cfg.features.crm ? levelResults() : []]);
  const [y, m] = month.split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const most = Math.max(1, ...n.bySource.map((s) => s.n));
  const value = cfg.features.estimator && n.estimatedPipeline > 0;

  const facts: { k: string; v: string; note?: string }[] = crm ? [
    { k: "Sent by a partner", v: String(crm.referred) },
    { k: "Calls to partners", v: String(crm.calls) },
    { k: "Visits to partners", v: String(crm.visits), note: crm.written ? `And ${crm.written} ${crm.written === 1 ? "email or letter" : "emails and letters"}` : undefined },
  ] : [
    { k: `Marked "${cfg.labels.won}"`, v: String(n.won), note: n.wonValue ? `Worth ${usd(n.wonValue)}` : undefined },
    { k: "Follow-ups sent", v: String(n.messagesSent), note: "Emails and texts you didn't have to write" },
    ...(cfg.features.septic
      ? [
          { k: "Systems due in 60 days", v: String(n.septicDueNext60), note: "As of today" },
          { k: "Health department reports late", v: String(n.reportsOverdue), note: "As of today" },
        ]
      : []),
  ];

  return (
    <div className="space-y-16 sm:space-y-24">
      <section>
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <p className="text-lg text-soft">{monthLabel(month)}{month === current && " so far"}</p>
          <nav aria-label="Month" className="flex flex-wrap gap-2">
            <Link className="btn-secondary btn-sm" href={`/agent/report?month=${prev}`}>{monthLabel(prev)}</Link>
            {month < current && <Link className="btn-secondary btn-sm" href={`/agent/report?month=${next}`}>{monthLabel(next)}</Link>}
          </nav>
        </div>
        <h1 className="title-1 mt-4 max-w-4xl">
          {crm
            ? crm.added === 0 ? "Nobody new this month" : `${crm.added} new ${crm.added === 1 ? "person" : "people"}`
            : n.newLeads === 0
            ? "No new leads this month"
            : `${n.newLeads} new ${n.newLeads === 1 ? "lead" : "leads"}${value ? `, worth about ${usd(n.estimatedPipeline)}` : ""}`}
        </h1>
        <p className="mt-4 max-w-prose text-lg text-soft">
          {crm
            ? "People you added one at a time. Your imported client list isn't counted."
            : n.newLeads === 0
            ? "Share your link on your website, your Google listing and your invoices to bring people in."
            : value
              ? "Brought in by your online tools. The value is the midpoint of the price ranges homeowners saw, not booked work."
              : "Brought in by your online tools."}
        </p>
      </section>

      {!crm && n.bySource.length > 0 && (
        <section>
          <h2 className="title-2">Where they came from</h2>
          <table className="mt-6 w-full max-w-3xl">
            <thead className="sr-only"><tr><th scope="col">Source</th><th scope="col">Leads</th></tr></thead>
            <tbody>
              {n.bySource.map((s) => (
                <tr key={s.source} className="max-sm:grid max-sm:py-1">
                  <th scope="row" className="py-1.5 pr-4 text-left font-normal sm:w-56">{SOURCE_LABELS[s.source as LeadSource] ?? s.source}</th>
                  <td className="py-1.5">
                    <div className="flex items-center gap-3">
                      <div aria-hidden="true" className="h-2 rounded-r-[3px] bg-[#2a516f]" style={{ width: `${(s.n / most) * 85}%` }} />
                      <span className="font-strong">{s.n}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {crm && (
        <section>
          <h2 className="title-2">From call to client</h2>
          <p className="mt-3 max-w-prose text-lg text-soft">Insurance agents have long used 10-3-1: call ten people, meet three, and one becomes a client. Here&apos;s your month next to it.</p>
          <ol className="mt-7 divide-y divide-line border-y border-line">
            {([["People you called", crm.called, 10], ["Talked to", crm.talked, null], ["Meetings set", crm.meetings, 3], ["New clients", crm.won, 1]] as const).map(([k, v, rule]) => (
              <li key={k} className="grid grid-cols-[1fr_4rem] items-center gap-x-6 gap-y-2 py-4 sm:grid-cols-[13rem_1fr_4rem]">
                <span><span className="block text-lg">{k}</span>{rule !== null && rule < 10 && <span className="block text-base text-soft">The rule says {rule} in 10</span>}</span>
                <span aria-hidden="true" className="h-2.5 max-sm:order-3 max-sm:col-span-2"><span className="block h-full rounded-r-[3px] bg-brand" style={{ width: `${(v / Math.max(1, crm.called, crm.won)) * 100}%` }} /></span>
                <span className="figure text-right text-4xl">{v}</span>
              </li>
            ))}
          </ol>
          {crm.called === 0 && <p className="mt-4 text-base text-soft">Tap how each call went on someone&apos;s page and this fills in.</p>}
        </section>
      )}

      {crm && (
        <section>
          <h2 className="title-2">Are the scores right?</h2>
          <p className="mt-3 max-w-prose text-lg text-soft">{checkScores(levels)}</p>
          {levels.length > 0 && (
            <table className="mt-7 w-full max-w-3xl border-y border-line text-left text-base">
              <thead className="border-b border-line text-soft"><tr>{["Level on the first call", "Called", "Became clients"].map((h) => <th key={h} scope="col" className="py-3 pr-4 align-bottom font-normal">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {RATINGS.map((r) => {
                  const x = levels.find((l) => l.rating === r) ?? { called: 0, won: 0 };
                  return (
                    <tr key={r}>
                      <th scope="row" className="py-3 pr-4 font-normal"><span className="flex items-center gap-2.5"><RatingBars rating={r} />{RATING_LABELS[r]}</span></th>
                      <td className="py-3 pr-4">{x.called}</td>
                      <td className="py-3 pr-4">{x.won}{x.called >= 5 && <span className="ml-2 text-soft">{Math.round((x.won / x.called) * 100)}%</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="mt-4 max-w-prose text-base text-soft">Counts everyone you&apos;ve called since this started, not only this month. People who were already clients aren&apos;t counted.</p>
        </section>
      )}

      <section>
        <h2 className="title-2">{crm ? "Partners and referrals" : "What happened next"}</h2>
        <dl className={`mt-7 grid gap-x-10 gap-y-6 sm:grid-cols-2 ${crm ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
          {facts.map((t) => (
            <div key={t.k} className="border-t border-line pt-4">
              <dt>{t.k}</dt>
              <dd className="mt-1 text-5xl figure">{t.v}</dd>
              {t.note && <dd className="text-base text-soft">{t.note}</dd>}
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className="title-2">{crm ? "Everyone in your book today" : "Everyone in your pipeline today"}</h2>
        <div className="mt-7"><Pipeline totals={totals} showValue={cfg.features.estimator} /></div>
      </section>

      {!crm && <p className="text-base text-soft">
        {cfg.ownerReport.monthly ? `This report is emailed to ${ownerEmail(cfg)} on the 1st of each month.` : "The monthly email is off."}
      </p>}
    </div>
  );
}
