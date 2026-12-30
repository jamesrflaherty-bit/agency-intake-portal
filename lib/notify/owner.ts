import type { ClientConfig } from "@/config/schema";
import { getConfig } from "@/config";
import { one, query } from "@/lib/db";
import { OFFICE_SOURCES, SOURCE_LABELS, type LeadSource } from "@/lib/leads";
import { usd } from "@/lib/format";
import { appUrl } from "./nurture";
import { queueOwner } from "./owner-queue";

/** Where owner-facing email goes. */
export function ownerEmail(cfg: ClientConfig) {
  return cfg.ownerReport.email ?? cfg.messaging.agentAlertEmail;
}

/** "2027-01" for the month before `now`, in the business's timezone. */
export function previousMonth(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(now);
  const y = Number(parts.find((p) => p.type === "year")!.value);
  const m = Number(parts.find((p) => p.type === "month")!.value);
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  return `${py}-${String(pm).padStart(2, "0")}`;
}

export type MonthlyNumbers = {
  month: string;
  newLeads: number;
  bySource: { source: string; n: number }[];
  estimatedPipeline: number;
  won: number;
  wonValue: number;
  messagesSent: number;
  septicDueNext60: number;
  reportsOverdue: number;
};

export async function monthlyNumbers(month: string, cfg = getConfig()): Promise<MonthlyNumbers> {
  const tz = cfg.agency.timezone;
  const inMonth = (col: string) => `to_char(${col} at time zone $1, 'YYYY-MM') = $2`;
  const bySource = await query<{ source: string; n: string | number }>(
    `select source, count(*) as n from leads where ${inMonth("created_at")} and source <> all($3) group by source order by count(*) desc`,
    [tz, month, OFFICE_SOURCES],
  );
  const pipe = await one<{ v: string | number | null }>(
    `select coalesce(sum(estimate_value_cents), 0) as v from leads where ${inMonth("created_at")} and source <> all($3)`,
    [tz, month, OFFICE_SOURCES],
  );
  const won = await one<{ n: string | number; v: string | number | null }>(
    `select count(*) as n, coalesce(sum(coalesce(value_cents, estimate_cents)), 0) as v
     from wins where ${inMonth("won_at")}`,
    [tz, month],
  );
  const sent = await one<{ n: string | number }>(
    `select count(*) as n from messages where status = 'sent' and sent_at is not null and ${inMonth("sent_at")}`,
    [tz, month],
  );
  let septicDueNext60 = 0;
  let reportsOverdue = 0;
  if (cfg.features.septic) {
    septicDueNext60 = Number(
      (await one<{ n: string | number }>("select count(*) as n from septic_systems where next_due_date <= current_date + 60"))?.n ?? 0,
    );
    reportsOverdue = Number(
      (await one<{ n: string | number }>(
        "select count(*) as n from septic_reports where due_date < current_date and filed_at is null",
      ))?.n ?? 0,
    );
  }
  const rows = bySource.map((r) => ({ source: r.source, n: Number(r.n) }));
  return {
    month,
    newLeads: rows.reduce((s, r) => s + r.n, 0),
    bySource: rows,
    estimatedPipeline: Number(pipe?.v ?? 0) / 100,
    won: Number(won?.n ?? 0),
    wonValue: Number(won?.v ?? 0) / 100,
    messagesSent: Number(sent?.n ?? 0),
    septicDueNext60,
    reportsOverdue,
  };
}

export function monthlyReportText(n: MonthlyNumbers, cfg: ClientConfig) {
  const [y, m] = n.month.split("-").map(Number);
  const label = new Date(Date.UTC(y, m - 1, 15)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const lines = [
    `Here's what your online tools brought in during ${label}.`,
    ``,
    `New leads: ${n.newLeads}`,
    ...n.bySource.map((s) => `  · ${SOURCE_LABELS[s.source as LeadSource] ?? s.source}: ${s.n}`),
  ];
  if (cfg.features.estimator) lines.push(``, `Estimated value of those requests: ${usd(n.estimatedPipeline)} (midpoint of the ranges homeowners saw)`);
  lines.push(``, `Marked "${cfg.labels.won}": ${n.won}${n.wonValue ? ` (${usd(n.wonValue)})` : ""}`);
  lines.push(`Automatic follow-ups sent: ${n.messagesSent}`);
  if (cfg.features.septic) {
    lines.push(``, `Systems due for service in the next 60 days: ${n.septicDueNext60}`);
    lines.push(`Inspection reports past their health-department deadline: ${n.reportsOverdue}`);
  }
  lines.push(``, `Open your dashboard: ${appUrl()}/agent`);
  return { subject: `${cfg.agency.name}: ${label} lead report`, text: lines.join("\n") };
}

/** Called by the daily cron. Queues last month's report once, if there was anything to report on by then. */
export async function queueMonthlyReport(now = new Date(), cfg = getConfig()) {
  if (!cfg.ownerReport.monthly) return false;
  const month = previousMonth(now, cfg.agency.timezone);
  const any = await one("select 1 from leads where to_char(created_at at time zone $1, 'YYYY-MM') <= $2 limit 1", [cfg.agency.timezone, month]);
  if (!any) return false;
  const { subject, text } = monthlyReportText(await monthlyNumbers(month, cfg), cfg);
  return queueOwner(`monthly:${month}`, { email: { to: ownerEmail(cfg), subject, text } });
}
