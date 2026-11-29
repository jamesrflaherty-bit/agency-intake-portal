import type { ClientConfig } from "@/config/schema";
import { getConfig } from "@/config";
import { query } from "@/lib/db";
import { getLead, type Lead, type LeadStatus } from "@/lib/leads";
import { sendEmail, sendSms } from "./providers";

/** Once a lead reaches one of these, the new-lead follow-up sequence stops. */
const SEQUENCE_STOP: LeadStatus[] = ["booked", "quoted", "client", "closed_lost"];

export function appUrl() {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export function render(template: string, vars: Record<string, string>) {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => vars[k] ?? "");
}

export function unsubscribeLinks(token: string) {
  const t = encodeURIComponent(token);
  return { page: `${appUrl()}/unsubscribe?t=${t}`, oneClick: `${appUrl()}/api/unsubscribe?t=${t}` };
}

function varsFor(cfg: ClientConfig, lead: Pick<Lead, "firstName">) {
  return {
    firstName: lead.firstName || "there",
    agencyName: cfg.agency.name,
    agentName: cfg.agent.name,
    bookingUrl: `${appUrl()}/book`,
    phone: cfg.agency.phone,
  };
}

type Channel = "email" | "sms";

async function enqueue(leadId: string, channel: Channel, template: string, sendAt: Date, dedupeKey: string) {
  await query(
    `insert into messages (lead_id, channel, template, dedupe_key, send_at)
     values ($1, $2, $3, $4, $5) on conflict (dedupe_key) do nothing`,
    [leadId, channel, template, dedupeKey, sendAt],
  );
}

/**
 * Queue the configured follow-up sequence for a new lead. Safe to call twice.
 * `skipImmediateEmail`: calculator leads already get a results email, so skip
 * the zero-delay email step for them rather than sending two at once.
 */
export async function enqueueNewLeadSequence(
  leadId: string,
  from = new Date(),
  cfg = getConfig(),
  opts: { skipImmediateEmail?: boolean } = {},
) {
  const lead = await getLead(leadId);
  if (!lead) return;
  for (const step of cfg.messaging.newLeadSequence) {
    const t = cfg.messaging.templates[step.template];
    const at = new Date(from.getTime() + step.delayHours * 3600_000);
    if (!(opts.skipImmediateEmail && step.delayHours === 0)) {
      await enqueue(leadId, "email", step.template, at, `${leadId}:${step.template}:email`);
    }
    if (t.sms && lead.smsConsent) await enqueue(leadId, "sms", step.template, at, `${leadId}:${step.template}:sms`);
  }
}

/** Next calendar occurrence (on or after `today`) of a date's month/day. */
export function nextOccurrence(isoDate: string, today: Date): Date {
  const [, m, d] = isoDate.split("-").map(Number);
  const y = today.getUTCFullYear();
  const startOfToday = Date.UTC(y, today.getUTCMonth(), today.getUTCDate());
  const make = (year: number) => {
    // Feb 29 falls back to Feb 28 in non-leap years.
    const day = Math.min(d, new Date(Date.UTC(year, m, 0)).getUTCDate());
    return new Date(Date.UTC(year, m - 1, day));
  };
  const thisYear = make(y);
  return thisYear.getTime() >= startOfToday ? thisYear : make(y + 1);
}

/** Queue annual-review and policy-anniversary reminders that are now inside their window. */
export async function scheduleAnniversaryReminders(now = new Date(), cfg = getConfig()) {
  const jobs = [
    { rule: cfg.messaging.annualReview, column: "review_date" },
    { rule: cfg.messaging.policyAnniversary, column: "policy_anniversary" },
  ] as const;
  let queued = 0;
  for (const { rule, column } of jobs) {
    if (!rule) continue;
    const rows = await query<{ id: string; d: Date | string; sms_consent: boolean }>(
      `select id, ${column} as d, sms_consent from leads
       where status = 'client' and ${column} is not null and not (email_opt_out and sms_opt_out)`,
    );
    const t = cfg.messaging.templates[rule.template];
    for (const r of rows) {
      const iso = typeof r.d === "string" ? r.d.slice(0, 10) : r.d.toISOString().slice(0, 10);
      const occurrence = nextOccurrence(iso, now);
      const windowOpens = new Date(occurrence.getTime() - rule.daysBefore * 86400_000);
      if (now < windowOpens) continue;
      const year = occurrence.getUTCFullYear();
      await enqueue(r.id, "email", rule.template, now, `${r.id}:${rule.template}:${year}:email`);
      if (t.sms && r.sms_consent) await enqueue(r.id, "sms", rule.template, now, `${r.id}:${rule.template}:${year}:sms`);
      queued++;
    }
  }
  return queued;
}

/** Hour of day (0-23) in the agency's timezone. */
export function localHour(date: Date, timeZone: string) {
  const h = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(date);
  return Number(h) % 24;
}

/** Earliest time at or after `date` that falls inside the SMS window. */
export function nextSmsWindow(date: Date, cfg: ClientConfig): Date {
  const { startHour, endHour } = cfg.messaging.smsWindow;
  let t = new Date(date);
  for (let i = 0; i < 48; i++) {
    const h = localHour(t, cfg.agency.timezone);
    if (h >= startHour && h < endHour) return t;
    t = new Date(Math.floor(t.getTime() / 3600_000) * 3600_000 + 3600_000); // top of next hour
  }
  return t;
}

type MessageRow = { id: string; lead_id: string; channel: Channel; template: string; send_at: Date };

/** Send everything that's due. Called right after a lead submits and by the daily cron. */
export async function dispatchDue(now = new Date(), cfg = getConfig()) {
  const due = await query<MessageRow>(
    "select id, lead_id, channel, template, send_at from messages where status = 'pending' and send_at <= $1 order by send_at limit 200",
    [now],
  );
  const sequenceTemplates = new Set(cfg.messaging.newLeadSequence.map((s) => s.template));
  const summary = { sent: 0, logged: 0, skipped: 0, failed: 0, deferred: 0 };

  for (const m of due) {
    const lead = await getLead(m.lead_id);
    const t = cfg.messaging.templates[m.template];
    const skip = async (why: string) => {
      await query("update messages set status = 'skipped', detail = $2 where id = $1", [m.id, why]);
      summary.skipped++;
    };
    if (!lead || !t) {
      await skip(!lead ? "lead deleted" : "template removed from config");
      continue;
    }
    if (sequenceTemplates.has(m.template) && SEQUENCE_STOP.includes(lead.status)) {
      await skip(`lead is ${lead.status}`);
      continue;
    }

    const vars = varsFor(cfg, lead);
    const unsub = unsubscribeLinks(lead.unsubscribeToken);
    let result;
    if (m.channel === "email") {
      if (lead.emailOptOut) {
        await skip("email opt-out");
        continue;
      }
      const text = `${render(t.email, vars)}\n\n---\n${cfg.agency.name} · ${cfg.agency.address ?? ""}\nUnsubscribe: ${unsub.page}`;
      result = await sendEmail({ to: lead.email, subject: render(t.subject, vars), text, replyTo: cfg.agency.email, oneClickUnsubscribeUrl: unsub.oneClick });
    } else {
      if (!t.sms || !lead.smsConsent || lead.smsOptOut || !lead.phone) {
        await skip(!lead.smsConsent ? "no SMS consent" : "SMS opt-out or no phone");
        continue;
      }
      const window = nextSmsWindow(now, cfg);
      if (window.getTime() > now.getTime()) {
        await query("update messages set send_at = $2 where id = $1", [m.id, window]);
        summary.deferred++;
        continue;
      }
      result = await sendSms({ to: lead.phone, body: `${render(t.sms, vars)} Reply STOP to opt out.` });
    }

    await query("update messages set status = $2, detail = $3, sent_at = case when $2 in ('sent','logged') then now() else null end where id = $1", [
      m.id,
      result.status,
      result.detail ?? null,
    ]);
    summary[result.status]++;
  }
  return summary;
}

/** Transactional email with the calculator numbers the person asked for. */
export async function sendCalculatorResults(
  lead: Pick<Lead, "firstName" | "email" | "emailOptOut" | "unsubscribeToken">,
  calculatorName: string,
  summary: string,
  cfg = getConfig(),
) {
  if (lead.emailOptOut) return { status: "skipped" as const };
  const vars = varsFor(cfg, lead);
  const unsub = unsubscribeLinks(lead.unsubscribeToken);
  const text = [
    `Hi ${vars.firstName},`,
    ``,
    `Here are the results from the ${calculatorName} on ${cfg.agency.name}'s website.`,
    ``,
    summary,
    ``,
    `IMPORTANT: ${cfg.copy.calculatorDisclaimer}`,
    ``,
    `Want to talk it through? Book a time: ${vars.bookingUrl} or call ${cfg.agency.phone}.`,
    ``,
    `${cfg.agent.name}`,
    `${cfg.agency.name}`,
    ``,
    `---`,
    `Unsubscribe: ${unsub.page}`,
  ].join("\n");
  return sendEmail({ to: lead.email, subject: `Your ${calculatorName} results`, text, replyTo: cfg.agency.email, oneClickUnsubscribeUrl: unsub.oneClick });
}

/** Tell the agent a new lead arrived. Minimal PII in the alert: first name and a dashboard link. */
export async function alertAgent(lead: Pick<Lead, "id" | "firstName" | "source">, cfg = getConfig()) {
  const link = `${appUrl()}/agent/leads/${lead.id}`;
  const text = `New ${lead.source.replace(/_/g, " ")} lead: ${lead.firstName}.\n\nOpen it in your dashboard: ${link}`;
  await sendEmail({ to: cfg.messaging.agentAlertEmail, subject: `New lead: ${lead.firstName}`, text });
  if (cfg.messaging.agentAlertSms) await sendSms({ to: cfg.messaging.agentAlertSms, body: `New lead: ${lead.firstName}. ${link}` });
}

export async function listMessages(leadId: string) {
  return query<{ id: string; channel: string; template: string; status: string; send_at: Date; sent_at: Date | null; detail: string | null }>(
    "select id, channel, template, status, send_at, sent_at, detail from messages where lead_id = $1 order by send_at",
    [leadId],
  );
}
