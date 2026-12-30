import { query, one, transaction } from "@/lib/db";
import { getConfig } from "@/config";
import type { ClientConfig } from "@/config/schema";
import { blindIndex, decOrNull, decrypt, decryptJson, encOrNull, encrypt, encryptJson, randomToken } from "@/lib/crypto";

export const LEAD_STATUSES = ["new", "contacted", "booked", "quoted", "client", "closed_lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  booked: "Call booked",
  quoted: "Quoted",
  client: "Client",
  closed_lost: "Closed / lost",
};
export type LeadSource = "life_calculator" | "retirement_calculator" | "intake" | "manual" | "estimator" | "septic_signup" | "septic_office" | "referral" | "import";
export const SOURCE_LABELS: Record<LeadSource, string> = {
  life_calculator: "Life calculator",
  retirement_calculator: "Retirement calculator",
  intake: "Intake form",
  manual: "Added by hand",
  estimator: "Cost estimator",
  septic_signup: "Reminder sign-up",
  septic_office: "Added by office",
  referral: "Referral",
  import: "Client list",
};

/** Status names with the trade's own wording from config.labels ("Won" instead of "Client"). */
export function statusLabel(s: LeadStatus, cfg: ClientConfig = getConfig()): string {
  if (s === "client") return cfg.labels.won;
  if (s === "quoted") return cfg.labels.quoted;
  if (s === "booked") return cfg.labels.booked;
  return STATUS_LABELS[s];
}

/** Sources typed in by staff, not brought in by the online tools. */
export const OFFICE_SOURCES: LeadSource[] = ["manual", "septic_office", "import"];

/** What a homeowner saw in the cost estimator. */
export type EstimateSnapshot = {
  kind: "estimate" | "visit";
  ref: string;
  project: string;
  low: number;
  high: number;
  /** Plain-text breakdown as the estimator built it (choices, line items). */
  summary: string;
  zip?: string;
  timeline?: string;
  pageUrl?: string;
  outsideServiceArea?: boolean;
  at: string;
};

type LeadRow = {
  id: string;
  created_at: Date;
  updated_at: Date;
  source: LeadSource;
  status: LeadStatus;
  first_name_enc: string | null;
  last_name_enc: string | null;
  email_enc: string | null;
  phone_enc: string | null;
  sms_consent: boolean;
  sms_consent_at: Date | null;
  email_opt_out: boolean;
  sms_opt_out: boolean;
  interests: string[];
  calc_enc: string | null;
  intake_enc: string | null;
  intake_submitted_at: Date | null;
  review_date: Date | string | null;
  policy_anniversary: Date | string | null;
  unsubscribe_token: string;
  estimate_enc: string | null;
  estimate_value_cents: number | string | null;
  won_at: Date | null;
  job_value_cents: number | string | null;
  address_enc: string | null;
  do_not_call: boolean;
  partner_id: string | null;
  rating: Lead["rating"];
};

export type CalcSnapshot = {
  calculator: "life" | "retirement";
  inputs: Record<string, number>;
  result: Record<string, unknown>;
  at: string;
};

export type Lead = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  source: LeadSource;
  status: LeadStatus;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  smsConsent: boolean;
  smsConsentAt: Date | null;
  emailOptOut: boolean;
  smsOptOut: boolean;
  interests: string[];
  calc: CalcSnapshot[];
  intake: Record<string, unknown> | null;
  intakeSubmittedAt: Date | null;
  reviewDate: string | null;
  policyAnniversary: string | null;
  unsubscribeToken: string;
  estimates: EstimateSnapshot[];
  /** Midpoint of the latest estimate, dollars. */
  estimateValue: number | null;
  wonAt: Date | null;
  /** What the job sold for, dollars (entered by the owner). */
  jobValue: number | null;
  address: string;
  /** They asked not to be called, so no page offers to call them. */
  doNotCall: boolean;
  /** The referral partner who sent them. */
  partnerId: string | null;
  /** The agent's own rating. Null means it's worked out from what's on file. */
  rating: "exceptional" | "great" | "good" | "normal" | null;
};

/** Postgres `date` comes back as a Date (postgres.js) or a string; normalise to YYYY-MM-DD. */
function toIsoDate(v: Date | string | null): string | null {
  if (!v) return null;
  if (typeof v === "string") return v.slice(0, 10);
  return v.toISOString().slice(0, 10);
}

function hydrate(r: LeadRow): Lead {
  return {
    id: r.id,
    createdAt: new Date(r.created_at),
    updatedAt: new Date(r.updated_at),
    source: r.source,
    status: r.status,
    firstName: decOrNull(r.first_name_enc) ?? "",
    lastName: decOrNull(r.last_name_enc) ?? "",
    email: decOrNull(r.email_enc) ?? "",
    phone: decOrNull(r.phone_enc) ?? "",
    smsConsent: r.sms_consent,
    smsConsentAt: r.sms_consent_at ? new Date(r.sms_consent_at) : null,
    emailOptOut: r.email_opt_out,
    smsOptOut: r.sms_opt_out,
    interests: r.interests ?? [],
    calc: decryptJson<CalcSnapshot[]>(r.calc_enc) ?? [],
    intake: decryptJson<Record<string, unknown>>(r.intake_enc),
    intakeSubmittedAt: r.intake_submitted_at ? new Date(r.intake_submitted_at) : null,
    reviewDate: toIsoDate(r.review_date),
    policyAnniversary: toIsoDate(r.policy_anniversary),
    unsubscribeToken: r.unsubscribe_token,
    estimates: decryptJson<EstimateSnapshot[]>(r.estimate_enc) ?? [],
    estimateValue: r.estimate_value_cents == null ? null : Number(r.estimate_value_cents) / 100,
    wonAt: r.won_at ? new Date(r.won_at) : null,
    jobValue: r.job_value_cents == null ? null : Number(r.job_value_cents) / 100,
    address: decOrNull(r.address_enc) ?? "",
    doNotCall: !!r.do_not_call,
    partnerId: r.partner_id ?? null,
    rating: r.rating ?? null,
  };
}

export type UpsertLeadInput = {
  source: LeadSource;
  firstName: string;
  lastName?: string;
  email: string;
  phone?: string;
  /** Exact wording the person ticked to allow texts. Omit when they didn't. Needs a phone. */
  smsConsentText?: string;
  interests?: string[];
  calc?: CalcSnapshot;
  intake?: Record<string, unknown>;
  estimate?: EstimateSnapshot;
  address?: string;
  /**
   * True when someone signed in entered this. Public forms can't prove who is typing, so for an
   * existing lead they only fill in blanks; anything different is saved as a note for the owner.
   */
  trusted?: boolean;
  /** A past customer asking again starts a new project instead of staying "won". */
  reopenWon?: boolean;
};

export type UpsertResult = { id: string; isNew: boolean; reopened: boolean };

const cents = (dollars: number) => Math.round(dollars * 100);
const digitsOf = (p: string) => p.replace(/\D/g, "").slice(-10);
/** Keyed hash of a phone number, for matching without storing it in the clear. */
export const phoneIndex = (phone: string) => blindIndex(`phone:${digitsOf(phone)}`);

/**
 * Leads are de-duplicated by email (via a keyed hash, since the email itself is encrypted).
 * A calculator lead who later fills in the intake form becomes one record, not two.
 */
export async function upsertLead(input: UpsertLeadInput): Promise<UpsertResult> {
  try {
    return await upsertOnce(input);
  } catch (err) {
    // Two first-time submissions for one email at the same moment: the second finds the first's row.
    if ((err as { code?: string }).code === "23505") return upsertOnce(input);
    throw err;
  }
}

async function upsertOnce(input: UpsertLeadInput): Promise<UpsertResult> {
  const emailIndex = blindIndex(input.email);
  const estimateCents = input.estimate?.kind === "estimate" ? cents((input.estimate.low + input.estimate.high) / 2) : null;
  const consentText = input.phone ? input.smsConsentText?.trim() || null : null;

  return transaction(async (tx) => {
    const recordConsent = (leadId: string) =>
      tx.query("insert into sms_consents (lead_id, phone_index, wording_enc, source) values ($1,$2,$3,$4)", [
        leadId,
        phoneIndex(input.phone!),
        encrypt(consentText!),
        input.source,
      ]);

    const existing = (await tx.query<LeadRow>("select * from leads where email_index = $1 for update", [emailIndex]))[0];
    if (!existing) {
      const rows = await tx.query<{ id: string }>(
        `insert into leads (source, first_name_enc, last_name_enc, email_enc, email_index, phone_enc,
           sms_consent, sms_consent_at, interests, calc_enc, intake_enc, intake_submitted_at, unsubscribe_token,
           estimate_enc, estimate_value_cents, address_enc)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`,
        [
          input.source,
          encrypt(input.firstName),
          encOrNull(input.lastName),
          encrypt(input.email.trim()),
          emailIndex,
          encOrNull(input.phone),
          !!consentText,
          consentText ? new Date() : null,
          input.interests ?? [],
          input.calc ? encryptJson([input.calc]) : null,
          input.intake ? encryptJson(input.intake) : null,
          input.intake ? new Date() : null,
          randomToken(24),
          input.estimate ? encryptJson([input.estimate]) : null,
          estimateCents,
          encOrNull(input.address),
        ],
      );
      if (consentText) await recordConsent(rows[0].id);
      return { id: rows[0].id, isNew: true, reopened: false };
    }

    const prev = hydrate(existing);
    const pick = (now: string | undefined, before: string) => (input.trusted ? now || before : before || now) || "";
    const phone = pick(input.phone, prev.phone);
    const samePhone = !!input.phone && digitsOf(input.phone) === digitsOf(phone);
    const phoneChanged = !!prev.phone && digitsOf(prev.phone) !== digitsOf(phone);
    // Consent belongs to a phone number. It counts only for the number we'd actually text,
    // and a public form can't undo a STOP: that has to come from the person's own phone.
    const freshConsent = !!consentText && samePhone && !prev.smsOptOut;
    const smsConsent = freshConsent || (prev.smsConsent && !phoneChanged);
    // A repeat of an estimate we already have (an old tab, a second tap) isn't a new project.
    const known = prev.estimates.some((e) => e.ref === input.estimate?.ref);
    const reopened = prev.status === "closed_lost" || (!!input.reopenWon && prev.status === "client" && !known);

    const calc = input.calc ? [...prev.calc, input.calc].slice(-10) : prev.calc;
    const estimates = input.estimate ? [...prev.estimates, input.estimate].slice(-10) : prev.estimates;
    await tx.query(
      `update leads set
         updated_at = now(),
         source = case when $2 = 'intake' then 'intake' else source end,
         status = case when $3::boolean then 'new' else status end,
         won_at = case when $3::boolean then null else won_at end,
         job_value_cents = case when $3::boolean then null else job_value_cents end,
         current_win_id = case when $3::boolean then null else current_win_id end,
         first_name_enc = $4,
         last_name_enc = $5,
         phone_enc = $6,
         address_enc = $7,
         sms_consent = $8::boolean,
         sms_consent_at = case when $9::boolean then now() when $8::boolean then sms_consent_at else null end,
         interests = $10,
         calc_enc = $11,
         intake_enc = coalesce($12, intake_enc),
         intake_submitted_at = case when $13::boolean then now() else intake_submitted_at end,
         estimate_enc = $14,
         estimate_value_cents = coalesce($15::bigint, estimate_value_cents)
       where id = $1`,
      [
        existing.id,
        input.source,
        reopened,
        encrypt(pick(input.firstName, prev.firstName)),
        encOrNull(pick(input.lastName, prev.lastName)),
        encOrNull(phone),
        encOrNull(pick(input.address, prev.address)),
        smsConsent,
        freshConsent,
        Array.from(new Set([...prev.interests, ...(input.interests ?? [])])),
        calc.length ? encryptJson(calc) : null,
        input.intake ? encryptJson(input.intake) : null,
        !!input.intake,
        estimates.length ? encryptJson(estimates) : null,
        estimateCents,
      ],
    );
    if (freshConsent) await recordConsent(existing.id);
    if (reopened) {
      // Follow-ups about the old project would be confusing now.
      await tx.query("update messages set status = 'skipped', detail = 'new request came in' where lead_id = $1 and status = 'pending'", [existing.id]);
    }

    if (!input.trusted) {
      const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
      const differs = (now: string | undefined, kept: string) => !!now && norm(now) !== norm(kept);
      const parts = [
        differs(input.firstName, prev.firstName) || differs(input.lastName, prev.lastName || input.lastName || "")
          ? `name "${[input.firstName, input.lastName].filter(Boolean).join(" ")}"`
          : "",
        input.phone && !samePhone ? `phone ${input.phone}${consentText ? " (agreed to texts)" : ""}` : "",
        differs(input.address, prev.address || input.address || "") ? `address "${input.address}"` : "",
        consentText && samePhone && prev.smsOptOut ? "agreed to texts again, but this number opted out earlier" : "",
      ].filter(Boolean);
      if (parts.length) {
        const body = `A new request used this email with different details: ${parts.join(", ")}. We kept what was on file. If the new details are right, update them under "Contact details".`;
        const last = (await tx.query<{ body_enc: string }>("select body_enc from notes where lead_id = $1 order by created_at desc limit 1", [existing.id]))[0];
        if (!last || decrypt(last.body_enc) !== body) {
          await tx.query("insert into notes (lead_id, agent_id, body_enc) values ($1, null, $2)", [existing.id, encrypt(body)]);
        }
      }
    }
    return { id: existing.id, isNew: false, reopened };
  });
}

/** Contact details corrected by the owner. A new phone number starts with no text consent. */
export async function updateContact(id: string, c: { firstName: string; lastName: string; phone: string; address: string }) {
  await transaction(async (tx) => {
    const row = (await tx.query<LeadRow>("select * from leads where id = $1 for update", [id]))[0];
    if (!row) return;
    const changed = digitsOf(hydrate(row).phone) !== digitsOf(c.phone);
    await tx.query(
      `update leads set updated_at = now(), first_name_enc = $2, last_name_enc = $3, phone_enc = $4, address_enc = $5,
         sms_consent = case when $6::boolean then false else sms_consent end,
         sms_consent_at = case when $6::boolean then null else sms_consent_at end,
         sms_opt_out = case when $6::boolean then false else sms_opt_out end
       where id = $1`,
      [id, encrypt(c.firstName), encOrNull(c.lastName), encOrNull(c.phone), encOrNull(c.address), changed],
    );
  });
}

export async function listConsents(leadId: string) {
  const rows = await query<{ wording_enc: string; source: LeadSource; created_at: Date }>(
    "select wording_enc, source, created_at from sms_consents where lead_id = $1 order by created_at desc limit 5",
    [leadId],
  );
  return rows.map((r) => ({ wording: decrypt(r.wording_enc), source: r.source, at: new Date(r.created_at) }));
}

export async function getLead(id: string): Promise<Lead | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const r = await one<LeadRow>("select * from leads where id = $1", [id]);
  return r ? hydrate(r) : null;
}

export async function getLeadByUnsubscribeToken(token: string): Promise<Lead | null> {
  const r = await one<LeadRow>("select * from leads where unsubscribe_token = $1", [token]);
  return r ? hydrate(r) : null;
}

export async function listLeads(opts: { status?: LeadStatus; search?: string } = {}): Promise<Lead[]> {
  const rows = opts.status
    ? await query<LeadRow>("select * from leads where status = $1 order by created_at desc limit 20000", [opts.status])
    : await query<LeadRow>("select * from leads order by created_at desc limit 20000");
  let leads = rows.map(hydrate);
  // Names are encrypted, so search happens after decryption. Fine for a small agency's volume.
  const s = opts.search?.trim().toLowerCase();
  if (s) {
    leads = leads.filter((l) =>
      [l.firstName, l.lastName, l.email, l.phone].some((f) => f.toLowerCase().includes(s)),
    );
  }
  return leads;
}

export async function statusCounts(): Promise<Record<string, number>> {
  const rows = await query<{ status: string; n: number | string }>("select status, count(*) as n from leads group by status");
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
}

export type StageTotals = Record<LeadStatus, { n: number; value: number }>;

/** Leads and dollars at each stage. Won jobs count what they sold for when that's known, otherwise the estimate. */
export async function stageTotals(): Promise<StageTotals> {
  const rows = await query<{ status: LeadStatus; n: number | string; v: number | string }>(
    `select status, count(*) as n,
       coalesce(sum(case when status = 'client' then coalesce(job_value_cents, estimate_value_cents) else estimate_value_cents end), 0) as v
     from leads group by status`,
  );
  const out = Object.fromEntries(LEAD_STATUSES.map((s) => [s, { n: 0, value: 0 }])) as StageTotals;
  for (const r of rows) out[r.status] = { n: Number(r.n), value: Number(r.v) / 100 };
  return out;
}

export async function updateLead(
  id: string,
  patch: { status?: LeadStatus; reviewDate?: string | null; policyAnniversary?: string | null; jobValue?: number | null },
  /** `countWin: false` when importing an existing client, so it isn't reported as a job won this month. */
  opts: { countWin?: boolean } = {},
): Promise<{ newlyWon: boolean }> {
  return transaction(async (tx) => {
    const cur = (
      await tx.query<{ status: LeadStatus; current_win_id: string | null; estimate_value_cents: number | string | null; job_value_cents: number | string | null }>(
        "select status, current_win_id, estimate_value_cents, job_value_cents from leads where id = $1 for update",
        [id],
      )
    )[0];
    if (!cur) return { newlyWon: false };
    const jobCents = patch.jobValue === undefined ? cur.job_value_cents : patch.jobValue === null ? null : cents(patch.jobValue);
    const changed = patch.status !== undefined && patch.status !== cur.status;
    const newlyWon = changed && patch.status === "client" && opts.countWin !== false;
    const leftWon = changed && cur.status === "client";

    let winId = cur.current_win_id;
    if (newlyWon) {
      winId = (
        await tx.query<{ id: string }>("insert into wins (lead_id, value_cents, estimate_cents) values ($1, $2, $3) returning id", [id, jobCents, cur.estimate_value_cents])
      )[0].id;
    } else if (winId && patch.jobValue !== undefined) {
      await tx.query("update wins set value_cents = $2 where id = $1", [winId, jobCents]);
    }

    await tx.query(
      `update leads set updated_at = now(),
         status = coalesce($2, status),
         current_win_id = $7::uuid,
         won_at = case when $8::boolean then now() when $9::boolean then null else won_at end,
         job_value_cents = $10::bigint,
         review_date = case when $3::boolean then $4::date else review_date end,
         policy_anniversary = case when $5::boolean then $6::date else policy_anniversary end
       where id = $1`,
      [
        id,
        patch.status ?? null,
        patch.reviewDate !== undefined,
        patch.reviewDate || null,
        patch.policyAnniversary !== undefined,
        patch.policyAnniversary || null,
        leftWon ? null : winId,
        newlyWon,
        leftWon,
        jobCents,
      ],
    );
    if (leftWon && winId) {
      // Undoing a recent "won" was a correction, so it leaves the report too. An older job really happened.
      await tx.query("delete from wins where id = $1 and won_at > now() - interval '30 days'", [winId]);
    }
    return { newlyWon };
  });
}

export async function setOptOut(id: string, channels: { email?: boolean; sms?: boolean }) {
  await query(
    `update leads set updated_at = now(),
       email_opt_out = email_opt_out or $2, sms_opt_out = sms_opt_out or $3
     where id = $1`,
    [id, !!channels.email, !!channels.sms],
  );
  // Cancel anything still queued on those channels.
  const chans = [channels.email && "email", channels.sms && "sms"].filter(Boolean);
  if (chans.length) {
    await query(
      "update messages set status = 'skipped', detail = 'opted out' where lead_id = $1 and status = 'pending' and channel = any($2)",
      [id, chans],
    );
  }
}

export type Note = { id: string; body: string; createdAt: Date; agentName: string | null };

/** `agentId` null = written by the system (e.g. "Homeowner requested an on-site visit"). */
export async function addNote(leadId: string, agentId: string | null, body: string) {
  await query("insert into notes (lead_id, agent_id, body_enc) values ($1, $2, $3)", [leadId, agentId, encrypt(body)]);
  await query("update leads set updated_at = now() where id = $1", [leadId]);
}

export async function listNotes(leadId: string): Promise<Note[]> {
  const rows = await query<{ id: string; body_enc: string; created_at: Date; name: string | null }>(
    `select n.id, n.body_enc, n.created_at, a.name from notes n left join agents a on a.id = n.agent_id
     where n.lead_id = $1 order by n.created_at desc`,
    [leadId],
  );
  return rows.map((r) => ({ id: r.id, body: decrypt(r.body_enc), createdAt: new Date(r.created_at), agentName: r.name }));
}

export async function audit(agentId: string | null, action: string, leadId: string | null = null) {
  await query("insert into audit_log (agent_id, action, lead_id) values ($1, $2, $3)", [agentId, action, leadId]);
}
