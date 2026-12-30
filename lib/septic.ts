import type { ClientConfig } from "@/config/schema";
import { getConfig } from "@/config";
import { one, query, transaction } from "@/lib/db";
import { blindIndex, decOrNull, encOrNull } from "@/lib/crypto";
import { addNote, getLead, upsertLead } from "@/lib/leads";
import { appUrl, enqueueTemplate, greetingName } from "@/lib/notify/nurture";
import { ownerEmail } from "@/lib/notify/owner";
import { queueOwner } from "@/lib/notify/owner-queue";
import { formatDate } from "@/lib/format";

/**
 * Ohio household sewage treatment systems (OAC 3701-29-19): every system has an operation
 * permit that sets a service schedule, and the service provider's inspection record must reach
 * the board of health within 60 days. This module tracks both dates per system.
 */
export const SYSTEM_TYPES = ["tank_leach", "aerobic", "mound", "sand_filter", "other", "not_sure"] as const;
export type SystemType = (typeof SYSTEM_TYPES)[number];
export const SYSTEM_LABELS: Record<SystemType, string> = {
  tank_leach: "Septic tank + leach field",
  aerobic: "Aerobic treatment unit",
  mound: "Mound system",
  sand_filter: "Sand filter",
  other: "Other",
  not_sure: "Not sure",
};

export type SepticSystem = {
  id: string;
  leadId: string;
  firstName: string;
  lastName: string;
  phone: string;
  address: string;
  county: string | null;
  systemType: SystemType;
  intervalMonths: number;
  lastServiceDate: string | null;
  /** Null when the service history is unknown. */
  nextDueDate: string | null;
  permitNumber: string;
  /** Inspection reports not yet filed with the health department, soonest deadline first. */
  openReports: OpenReport[];
};

export type OpenReport = { id: string; serviceDate: string; dueDate: string };

const iso = (v: Date | string | null) => (!v ? null : typeof v === "string" ? v.slice(0, 10) : v.toISOString().slice(0, 10));

/** Add whole months to a YYYY-MM-DD date; the 31st clamps to the month's last day. */
export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ny, nm, Math.min(d, last))).toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  const t = new Date(`${isoDate}T00:00:00Z`).getTime() + days * 86400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Today's date (YYYY-MM-DD) in the business's timezone. */
export function today(now: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function dueState(s: Pick<SepticSystem, "nextDueDate">, todayIso: string): "overdue" | "due_soon" | "ok" | "unknown" {
  if (!s.nextDueDate) return "unknown";
  if (s.nextDueDate < todayIso) return "overdue";
  if (s.nextDueDate <= addDays(todayIso, 60)) return "due_soon";
  return "ok";
}

export function prettyDate(isoDate: string) {
  return formatDate(`${isoDate}T12:00:00Z`, "UTC");
}

type Row = {
  id: string;
  lead_id: string;
  address_enc: string | null;
  county: string | null;
  system_type: SystemType;
  interval_months: number;
  last_service_date: Date | string | null;
  next_due_date: Date | string | null;
  permit_number_enc: string | null;
};

async function hydrateAll(rows: Row[]): Promise<SepticSystem[]> {
  if (!rows.length) return [];
  const reports = await query<{ id: string; system_id: string; service_date: Date | string; due_date: Date | string }>(
    "select id, system_id, service_date, due_date from septic_reports where filed_at is null and system_id = any($1::uuid[]) order by due_date",
    [rows.map((r) => r.id)],
  );
  return Promise.all(
    rows.map(async (r) => {
      const lead = await getLead(r.lead_id);
      return {
        id: r.id,
        leadId: r.lead_id,
        firstName: lead?.firstName ?? "",
        lastName: lead?.lastName ?? "",
        phone: lead?.phone ?? "",
        address: decOrNull(r.address_enc) ?? lead?.address ?? "",
        county: r.county,
        systemType: r.system_type,
        intervalMonths: r.interval_months,
        lastServiceDate: iso(r.last_service_date),
        nextDueDate: iso(r.next_due_date),
        permitNumber: decOrNull(r.permit_number_enc) ?? "",
        openReports: reports.filter((x) => x.system_id === r.id).map((x) => ({ id: x.id, serviceDate: iso(x.service_date)!, dueDate: iso(x.due_date)! })),
      };
    }),
  );
}

export type SignupInput = {
  firstName: string;
  lastName?: string;
  email: string;
  phone?: string;
  smsConsentText?: string;
  address: string;
  county: string;
  systemType: SystemType;
  /** YYYY-MM-DD, or empty when they don't know. */
  lastServiceDate?: string;
};

/**
 * Add a system from the public sign-up form or, with `office`, from the systems board.
 * The same address for the same person is one system. A repeat public sign-up never changes the
 * schedule on file (we can't tell who sent it); if it says something different, the owner gets a note.
 */
export async function createSignup(input: SignupInput, now = new Date(), cfg = getConfig(), opts: { office?: boolean } = {}) {
  if (!cfg.septic) throw new Error("Septic is not enabled for this business");
  const interval = cfg.septic.intervalMonths[input.systemType];
  const nextDue = input.lastServiceDate ? addMonths(input.lastServiceDate, interval) : null;
  const dueNow = !nextDue || nextDue <= addDays(today(now, cfg.agency.timezone), cfg.septic.reminderDaysBefore);
  const { id: leadId } = await upsertLead({
    source: opts.office ? "septic_office" : "septic_signup",
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email,
    phone: input.phone,
    smsConsentText: input.smsConsentText,
    address: input.address,
    trusted: opts.office,
  });
  const addressIndex = blindIndex(`address:${input.address.toLowerCase().replace(/[^a-z0-9]/g, "")}`);
  const added = await one<{ id: string }>(
    `insert into septic_systems (lead_id, address_enc, address_index, county, system_type, interval_months, last_service_date, next_due_date, reminded_due_date)
     values ($1,$2,$3,$4,$5,$6,$7::date,$8::date,$9::date) on conflict (lead_id, address_index) do nothing returning id`,
    // When the welcome message already says service is due, that was the reminder for this due date.
    [leadId, encOrNull(input.address), addressIndex, input.county, input.systemType, interval, input.lastServiceDate || null, nextDue, !opts.office && dueNow ? nextDue : null],
  );
  if (added) return { leadId, systemId: added.id, nextDue, dueNow, isDuplicate: false };

  const row = (await one<Row>("select * from septic_systems where lead_id = $1 and address_index = $2", [leadId, addressIndex]))!;
  if (!opts.office && input.lastServiceDate && input.lastServiceDate !== iso(row.last_service_date)) {
    await addNote(leadId, null, `Signed up again for the same address and gave ${prettyDate(input.lastServiceDate)} as the last service date. The schedule on file wasn't changed.`);
  }
  return { leadId, systemId: row.id, nextDue, dueNow, isDuplicate: true };
}

export async function listSystems(): Promise<SepticSystem[]> {
  return hydrateAll(await query<Row>("select * from septic_systems order by next_due_date nulls first, created_at limit 5000"));
}

export async function systemsForLead(leadId: string): Promise<SepticSystem[]> {
  return hydrateAll(await query<Row>("select * from septic_systems where lead_id = $1 order by created_at", [leadId]));
}

export async function getSystem(id: string): Promise<SepticSystem | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (await hydrateAll(await query<Row>("select * from septic_systems where id = $1", [id])))[0] ?? null;
}

/**
 * Record a completed service visit: the next due date moves out by the permit interval, and that
 * visit's health-department report clock starts. Earlier unfiled reports keep their own deadlines.
 */
export async function logService(id: string, serviceDate: string, cfg = getConfig()) {
  const s = await getSystem(id);
  if (!s || !cfg.septic) return null;
  // Logging an older visit after a newer one adds its report but doesn't move the schedule back.
  const latest = s.lastServiceDate && s.lastServiceDate > serviceDate ? s.lastServiceDate : serviceDate;
  const nextDue = latest === serviceDate ? addMonths(serviceDate, s.intervalMonths) : s.nextDueDate;
  const reportDue = addDays(serviceDate, cfg.septic.reportDeadlineDays);
  await transaction(async (tx) => {
    await tx.query("update septic_systems set updated_at = now(), last_service_date = $2::date, next_due_date = $3::date where id = $1", [id, latest, nextDue]);
    await tx.query(
      "insert into septic_reports (system_id, service_date, due_date) values ($1, $2::date, $3::date) on conflict (system_id, service_date) do nothing",
      [id, serviceDate, reportDue],
    );
  });
  return { nextDue, reportDue };
}

/** Returns the lead the report belongs to, or null if there was nothing to file. */
export async function markReportFiled(reportId: string): Promise<string | null> {
  const r = await one<{ lead_id: string }>(
    `update septic_reports r set filed_at = now() from septic_systems s
     where r.id = $1 and r.filed_at is null and s.id = r.system_id returning s.lead_id`,
    [reportId],
  );
  return r?.lead_id ?? null;
}

export async function updateSystem(id: string, patch: { intervalMonths?: number; permitNumber?: string; nextDueDate?: string }) {
  await query(
    `update septic_systems set updated_at = now(),
       interval_months = coalesce($2::integer, interval_months),
       permit_number_enc = case when $3::boolean then $4 else permit_number_enc end,
       next_due_date = coalesce($5::date, next_due_date)
     where id = $1`,
    [id, patch.intervalMonths ?? null, patch.permitNumber !== undefined, encOrNull(patch.permitNumber), patch.nextDueDate || null],
  );
}

export async function deleteSystem(id: string) {
  await query("delete from septic_systems where id = $1", [id]);
}

/**
 * Daily: remind homeowners whose service is coming due or overdue (once per due date), and warn
 * the owner about inspection reports nearing or past their health-department deadline.
 */
export async function scheduleSepticReminders(now = new Date(), cfg: ClientConfig = getConfig()) {
  if (!cfg.features.septic || !cfg.septic) return { reminders: 0, reportAlerts: 0 };
  const sep = cfg.septic;
  const todayIso = today(now, cfg.agency.timezone);
  let reminders = 0;
  const due = await query<Row>(
    `select s.* from septic_systems s join leads l on l.id = s.lead_id
     where s.next_due_date <= $1::date and s.reminded_due_date is distinct from s.next_due_date and l.status <> 'closed_lost'`,
    [addDays(todayIso, sep.reminderDaysBefore)],
  );
  for (const r of due) {
    const nextDue = iso(r.next_due_date)!;
    await enqueueTemplate(r.lead_id, sep.reminderTemplate, now, `${r.id}:${sep.reminderTemplate}:${nextDue}`, { dueDate: prettyDate(nextDue) }, cfg);
    await query("update septic_systems set reminded_due_date = $2::date where id = $1", [r.id, nextDue]);
    reminders++;
  }

  let reportAlerts = 0;
  const reports = await query<{ id: string; lead_id: string; county: string | null; service_date: Date | string; due_date: Date | string }>(
    `select r.id, s.lead_id, s.county, r.service_date, r.due_date from septic_reports r join septic_systems s on s.id = r.system_id
     where r.filed_at is null and r.due_date <= $1::date`,
    [addDays(todayIso, sep.reportAlertDaysBefore)],
  );
  for (const r of reports) {
    const dueIso = iso(r.due_date)!;
    const late = dueIso < todayIso;
    const name = greetingName((await getLead(r.lead_id))?.firstName ?? "");
    const who = name === "there" ? "a customer" : name;
    // First name and county only: the full details stay behind the dashboard login.
    const added = await queueOwner(`septic-report:${r.id}:${late ? "late" : "soon"}`, {
      email: {
        to: ownerEmail(cfg),
        subject: `${late ? "OVERDUE" : "Due soon"}: septic inspection report for ${who}`,
        text: [
          `The inspection report for ${who}${r.county ? ` (${r.county} County)` : ""} ${late ? "was" : "is"} due to the health department on ${prettyDate(dueIso)}.`,
          `Serviced: ${prettyDate(iso(r.service_date)!)}`,
          ``,
          `Once it's filed, mark it filed on the systems board: ${appUrl()}/agent/systems`,
        ].join("\n"),
      },
    });
    if (added) reportAlerts++;
  }
  return { reminders, reportAlerts };
}
