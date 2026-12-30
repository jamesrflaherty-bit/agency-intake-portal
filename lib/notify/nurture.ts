import type { ClientConfig } from "@/config/schema";
import { getConfig } from "@/config";
import { query } from "@/lib/db";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { withinLimit } from "@/lib/limits";
import { getLead, phoneIndex, type Lead, type LeadStatus } from "@/lib/leads";
import { dispatchOwner, queueOwner } from "./owner-queue";
import { retryAt, sendEmail, sendSms, type SendResult } from "./providers";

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

export type TemplateVars = Record<string, string>;

/** No phone number gets more than this many automated texts in 24 hours, however many forms are sent in. */
const MAX_TEXTS_PER_DAY = 3;

/** Anyone can type anything into a public form, so only something that reads like a name goes in a greeting. */
export function greetingName(name: string): string {
  const n = name.trim();
  return n.length <= 30 && /^\p{L}[\p{L}'’-]*(?: \p{L}[\p{L}'’-]*){0,2}\.?$/u.test(n) ? n : "there";
}

function varsFor(cfg: ClientConfig, lead: Pick<Lead, "firstName">, extra: TemplateVars = {}): TemplateVars {
  return {
    firstName: greetingName(lead.firstName),
    agencyName: cfg.agency.name,
    agentName: cfg.agent.name,
    bookingUrl: cfg.publicSite ? `${appUrl()}/book` : cfg.booking.url,
    phone: cfg.agency.phone,
    reviewUrl: cfg.reviews?.url ?? "",
    ...extra,
  };
}

type Channel = "email" | "sms";

async function enqueue(leadId: string, channel: Channel, template: string, sendAt: Date, dedupeKey: string, vars?: TemplateVars) {
  await query(
    `insert into messages (lead_id, channel, template, dedupe_key, send_at, vars_enc)
     values ($1, $2, $3, $4, $5, $6) on conflict (dedupe_key) do nothing`,
    [leadId, channel, template, dedupeKey, sendAt, vars ? encryptJson(vars) : null],
  );
}

/**
 * Queue one template on email, plus SMS when the template has an SMS version and the
 * lead consented. `dedupeBase` makes it idempotent, e.g. "<lead>:review_request".
 */
export async function enqueueTemplate(
  leadId: string,
  template: string,
  sendAt: Date,
  dedupeBase: string,
  vars?: TemplateVars,
  cfg = getConfig(),
) {
  const lead = await getLead(leadId);
  const t = cfg.messaging.templates[template];
  if (!lead || !t) return;
  await enqueue(leadId, "email", template, sendAt, `${dedupeBase}:email`, vars);
  if (t.sms && lead.smsConsent) await enqueue(leadId, "sms", template, sendAt, `${dedupeBase}:sms`, vars);
}

/** Ask for a review a few days after a job is marked won. Once per lead. */
export async function enqueueReviewRequest(leadId: string, from = new Date(), cfg = getConfig()) {
  if (!cfg.reviews) return false;
  const at = new Date(from.getTime() + cfg.reviews.delayHours * 3600_000);
  await enqueueTemplate(leadId, cfg.reviews.template, at, `${leadId}:${cfg.reviews.template}`, undefined, cfg);
  return true;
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
  opts: {
    skipImmediateEmail?: boolean;
    vars?: TemplateVars;
    /** Set when a past lead comes back, so they get the sequence again for the new request. */
    cycle?: string;
  } = {},
) {
  const lead = await getLead(leadId);
  if (!lead) return;
  const base = opts.cycle ? `${leadId}:${opts.cycle}` : leadId;
  for (const step of cfg.messaging.newLeadSequence) {
    const t = cfg.messaging.templates[step.template];
    const at = new Date(from.getTime() + step.delayHours * 3600_000);
    if (!(opts.skipImmediateEmail && step.delayHours === 0)) {
      await enqueue(leadId, "email", step.template, at, `${base}:${step.template}:email`, opts.vars);
    }
    if (t.sms && lead.smsConsent) await enqueue(leadId, "sms", step.template, at, `${base}:${step.template}:sms`, opts.vars);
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

type MessageRow = { id: string; lead_id: string; channel: Channel; template: string; vars_enc: string | null; attempts: number };

/**
 * Send everything that's due. Called right after a lead submits and by the daily cron, so two runs
 * can overlap: each message is claimed first, and only the run that claimed it sends it.
 */
export async function dispatchDue(now = new Date(), cfg = getConfig()) {
  await dispatchOwner(now, cfg);
  // A run that died mid-send may or may not have delivered. Don't risk messaging a customer twice.
  await query(
    "update messages set status = 'failed', detail = 'interrupted while sending' where status = 'sending' and claimed_at < now() - interval '15 minutes'",
  );
  const due = await query<{ id: string }>("select id from messages where status = 'pending' and send_at <= $1 order by send_at limit 200", [now]);
  const sequenceTemplates = new Set(cfg.messaging.newLeadSequence.map((s) => s.template));
  const summary = { sent: 0, logged: 0, skipped: 0, failed: 0, deferred: 0 };

  for (const { id } of due) {
    const m = (
      await query<MessageRow>(
        `update messages set status = 'sending', claimed_at = now(), attempts = attempts + 1
         where id = $1 and status = 'pending' returning id, lead_id, channel, template, vars_enc, attempts`,
        [id],
      )
    )[0];
    if (!m) continue; // another run has it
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
    if (m.template === cfg.reviews?.template && lead.status !== "client") {
      await skip("no longer marked won");
      continue;
    }
    if (m.template === cfg.septic?.reminderTemplate && lead.status === "closed_lost") {
      await skip("lead is closed_lost");
      continue;
    }

    const vars = varsFor(cfg, lead, decryptJson<TemplateVars>(m.vars_enc) ?? {});
    const unsub = unsubscribeLinks(lead.unsubscribeToken);
    let result: SendResult;
    if (m.channel === "email") {
      if (lead.emailOptOut || !lead.email) {
        await skip(lead.email ? "email opt-out" : "no email address");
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
        await query("update messages set status = 'pending', attempts = attempts - 1, send_at = $2 where id = $1", [m.id, window]);
        summary.deferred++;
        continue;
      }
      const phone = phoneIndex(lead.phone);
      const recent = await query<{ n: number | string }>(
        "select count(*) as n from messages where phone_index = $1 and status in ('sent', 'logged') and sent_at > now() - interval '24 hours'",
        [phone],
      );
      if (Number(recent[0].n) >= MAX_TEXTS_PER_DAY) {
        await skip("daily text limit for this number");
        continue;
      }
      await query("update messages set phone_index = $2 where id = $1", [m.id, phone]);
      result = await sendSms({ to: lead.phone, body: `${render(t.sms, vars)} Reply STOP to opt out.` });
    }

    const again = retryAt(result, m.attempts, now);
    await query(
      `update messages set status = $2, detail = $3, send_at = coalesce($4::timestamptz, send_at),
         sent_at = case when $5::boolean then now() else null end where id = $1`,
      [m.id, again ? "pending" : result.status, result.detail ?? null, again, result.status !== "failed"],
    );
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

/**
 * Queue a new-lead alert for the owner: email and, if configured, text. dispatchDue sends it.
 * Minimal PII: first name, an optional one-line summary (e.g. "Driveway, $8,450–$10,800"), and a dashboard link.
 * Speed matters: the first business to call back usually wins the job.
 * `event` identifies the request, so sending one form twice makes one alert. Returns false for a repeat.
 */
export async function alertAgent(lead: Pick<Lead, "id" | "firstName" | "source">, cfg: ClientConfig, event: string, summary?: string) {
  const link = `${appUrl()}/agent/leads/${lead.id}`;
  const name = greetingName(lead.firstName) === "there" ? "someone" : lead.firstName;
  const what = summary ? ` (${summary})` : "";
  return queueOwner(`alert:${lead.id}:${event}`, {
    email: {
      to: cfg.messaging.agentAlertEmail,
      subject: `New lead: ${name}${what}`,
      text: `New ${lead.source.replace(/_/g, " ")} lead: ${name}${what}.\n\nOpen it in your dashboard: ${link}`,
    },
    sms: cfg.messaging.agentAlertSms ? `New lead: ${name}${what}. Call them back fast: ${link}` : undefined,
  });
}

/**
 * Daily ceiling on messages set off by public forms. Past it, leads are still saved and shown in the
 * dashboard, but nothing goes out automatically, and the owner is told once.
 */
export async function automaticSendsAllowed(cfg = getConfig(), now = new Date()) {
  const max = cfg.messaging.dailyFormLimit;
  if (await withinLimit("form-sends", max, 86400, now)) return true;
  await queueOwner(`form-limit:${now.toISOString().slice(0, 10)}`, {
    email: {
      to: cfg.messaging.agentAlertEmail,
      subject: "Unusual number of form submissions today",
      text: `More than ${max} forms were sent in today, which usually means spam. New ones are saved in your dashboard, but automatic replies and alerts are paused until tomorrow.\n\n${appUrl()}/agent`,
    },
  });
  return false;
}

export async function listMessages(leadId: string) {
  return query<{ id: string; channel: string; template: string; status: string; send_at: Date; sent_at: Date | null; detail: string | null }>(
    "select id, channel, template, status, send_at, sent_at, detail from messages where lead_id = $1 order by send_at",
    [leadId],
  );
}
