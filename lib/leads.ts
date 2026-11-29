import { query, one, transaction } from "@/lib/db";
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
export type LeadSource = "life_calculator" | "retirement_calculator" | "intake" | "manual";
export const SOURCE_LABELS: Record<LeadSource, string> = {
  life_calculator: "Life calculator",
  retirement_calculator: "Retirement calculator",
  intake: "Intake form",
  manual: "Added by agent",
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
  email_opt_out: boolean;
  sms_opt_out: boolean;
  interests: string[];
  calc_enc: string | null;
  intake_enc: string | null;
  intake_submitted_at: Date | null;
  review_date: Date | string | null;
  policy_anniversary: Date | string | null;
  unsubscribe_token: string;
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
  emailOptOut: boolean;
  smsOptOut: boolean;
  interests: string[];
  calc: CalcSnapshot[];
  intake: Record<string, unknown> | null;
  intakeSubmittedAt: Date | null;
  reviewDate: string | null;
  policyAnniversary: string | null;
  unsubscribeToken: string;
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
    emailOptOut: r.email_opt_out,
    smsOptOut: r.sms_opt_out,
    interests: r.interests ?? [],
    calc: decryptJson<CalcSnapshot[]>(r.calc_enc) ?? [],
    intake: decryptJson<Record<string, unknown>>(r.intake_enc),
    intakeSubmittedAt: r.intake_submitted_at ? new Date(r.intake_submitted_at) : null,
    reviewDate: toIsoDate(r.review_date),
    policyAnniversary: toIsoDate(r.policy_anniversary),
    unsubscribeToken: r.unsubscribe_token,
  };
}

export type UpsertLeadInput = {
  source: LeadSource;
  firstName: string;
  lastName?: string;
  email: string;
  phone?: string;
  smsConsent?: boolean;
  interests?: string[];
  calc?: CalcSnapshot;
  intake?: Record<string, unknown>;
};

/**
 * Leads are de-duplicated by email (via a keyed hash, since the email itself is encrypted).
 * A calculator lead who later fills in the intake form becomes one record, not two.
 */
export async function upsertLead(input: UpsertLeadInput): Promise<{ id: string; isNew: boolean }> {
  const emailIndex = blindIndex(input.email);
  return transaction(async (tx) => {
    const existing = (await tx.query<LeadRow>("select * from leads where email_index = $1 for update", [emailIndex]))[0];
    if (!existing) {
      const rows = await tx.query<{ id: string }>(
        `insert into leads (source, first_name_enc, last_name_enc, email_enc, email_index, phone_enc,
           sms_consent, sms_consent_at, interests, calc_enc, intake_enc, intake_submitted_at, unsubscribe_token)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
        [
          input.source,
          encrypt(input.firstName),
          encOrNull(input.lastName),
          encrypt(input.email.trim()),
          emailIndex,
          encOrNull(input.phone),
          !!input.smsConsent,
          input.smsConsent ? new Date() : null,
          input.interests ?? [],
          input.calc ? encryptJson([input.calc]) : null,
          input.intake ? encryptJson(input.intake) : null,
          input.intake ? new Date() : null,
          randomToken(24),
        ],
      );
      return { id: rows[0].id, isNew: true };
    }

    const prev = hydrate(existing);
    const calc = input.calc ? [...prev.calc, input.calc].slice(-10) : prev.calc;
    const interests = Array.from(new Set([...prev.interests, ...(input.interests ?? [])]));
    // Fresh consent only ever turns SMS on; withdrawing it goes through opt-out.
    const smsConsent = prev.smsConsent || !!input.smsConsent;
    await tx.query(
      `update leads set
         updated_at = now(),
         source = case when $2 = 'intake' then 'intake' else source end,
         status = case when status = 'closed_lost' then 'new' else status end,
         first_name_enc = $3,
         last_name_enc = coalesce($4, last_name_enc),
         phone_enc = coalesce($5, phone_enc),
         sms_consent = $6,
         sms_consent_at = case when $6 and not sms_consent then now() else sms_consent_at end,
         sms_opt_out = case when $7 then false else sms_opt_out end,
         interests = $8,
         calc_enc = $9,
         intake_enc = coalesce($10, intake_enc),
         intake_submitted_at = case when $10 is not null then now() else intake_submitted_at end
       where id = $1`,
      [
        existing.id,
        input.source,
        encrypt(input.firstName),
        encOrNull(input.lastName),
        encOrNull(input.phone),
        smsConsent,
        !!input.smsConsent,
        interests,
        calc.length ? encryptJson(calc) : null,
        input.intake ? encryptJson(input.intake) : null,
      ],
    );
    return { id: existing.id, isNew: false };
  });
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
    ? await query<LeadRow>("select * from leads where status = $1 order by created_at desc limit 2000", [opts.status])
    : await query<LeadRow>("select * from leads order by created_at desc limit 2000");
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

export async function updateLead(
  id: string,
  patch: { status?: LeadStatus; reviewDate?: string | null; policyAnniversary?: string | null },
) {
  await query(
    `update leads set updated_at = now(),
       status = coalesce($2, status),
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
    ],
  );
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

export async function addNote(leadId: string, agentId: string, body: string) {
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
