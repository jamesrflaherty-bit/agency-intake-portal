import { query, transaction } from "@/lib/db";
import { blindIndex, decOrNull, encOrNull, encrypt, randomToken } from "@/lib/crypto";
import { getLead, listLeads, updateLead, upsertLead, type Lead, type LeadSource, type LeadStatus } from "@/lib/leads";
import { byRating, isQuiet, MAX_TRIES, nextStep, scoreLead, type LevelResult, type Rating, type Result, type Score, type ScorePolicy } from "@/lib/lead-score";
import { addDays } from "@/lib/septic-dates";
import { ASKED_DAYS, clientGap, GAPS, openDay, POLICY_LABELS, worthACall, type Gap, type ImportRow, type PartnerRow, type PartnerStage, type PolicyKind, type Touch } from "@/lib/crm-rules";

const iso = (v: Date | string | null) => (!v ? null : typeof v === "string" ? v.slice(0, 10) : v.toISOString().slice(0, 10));
const digits = (p: string) => p.replace(/\D/g, "").slice(-10);

// ---------- people ----------

export type ContactInput = { firstName: string; lastName?: string; email?: string; phone?: string; address?: string; source: LeadSource; status: LeadStatus; partnerId?: string | null };

/** Add someone by hand. Email is optional here: plenty of clients only ever give a phone number. */
export async function addContact(c: ContactInput, known?: Lead[]): Promise<{ id: string; isNew: boolean }> {
  let out: { id: string; isNew: boolean };
  // Same phone and first name is the same person. A couple can share a phone, so the phone alone isn't enough.
  const same = !c.phone ? undefined : (known ?? (await listLeads())).find((l) => digits(l.phone) === digits(c.phone!) && l.firstName.toLowerCase() === c.firstName.toLowerCase() && (!c.email || !l.email || l.email.toLowerCase() === c.email.toLowerCase()));
  if (same) {
    await query(
      `update leads set updated_at = now(), last_name_enc = coalesce(last_name_enc, $2), address_enc = coalesce(address_enc, $3) where id = $1`,
      [same.id, encOrNull(c.lastName), encOrNull(c.address)],
    );
    if (c.email && !same.email)
      await query(
        "update leads set email_enc = $2, email_index = $3 where id = $1 and email_enc is null and not exists (select 1 from leads where email_index = $3)",
        [same.id, encrypt(c.email.trim()), blindIndex(c.email)],
      );
    out = { id: same.id, isNew: false };
  } else if (c.email) {
    out = await upsertLead({ source: c.source, firstName: c.firstName, lastName: c.lastName || undefined, email: c.email, phone: c.phone || undefined, address: c.address || undefined, trusted: true });
  } else {
    const rows = await query<{ id: string }>(
      `insert into leads (source, first_name_enc, last_name_enc, phone_enc, address_enc, unsubscribe_token) values ($1,$2,$3,$4,$5,$6) returning id`,
      [c.source, encrypt(c.firstName), encOrNull(c.lastName), encOrNull(c.phone), encOrNull(c.address), randomToken(24)],
    );
    out = { id: rows[0].id, isNew: true };
  }
  // Someone already in the book keeps their status.
  if (out.isNew) await updateLead(out.id, { status: c.status }, { countWin: false });
  if (c.partnerId) await query("update leads set partner_id = $2 where id = $1", [out.id, c.partnerId]);
  return out;
}

export async function setDoNotCall(leadId: string, on: boolean) {
  await query("update leads set do_not_call = $2, updated_at = now() where id = $1", [leadId, on]);
}

export async function setReferredBy(leadId: string, partnerId: string | null) {
  await query("update leads set partner_id = $2, updated_at = now() where id = $1", [leadId, partnerId]);
}

/** Save a checked client list. Running the same list again adds nothing twice. */
export async function importClients(rows: ImportRow[]) {
  const known = await listLeads();
  const sum = { added: 0, matched: 0, policies: 0 };
  for (const r of rows) {
    const { id, isNew } = await addContact({ ...r, source: "import", status: "client" }, known);
    if (isNew) {
      sum.added++;
      known.push({ id, firstName: r.firstName, lastName: r.lastName, email: r.email, phone: r.phone } as Lead);
    } else sum.matched++;
    if (r.reviewDate) await updateLead(id, { reviewDate: r.reviewDate }, { countWin: false });
    if (r.kind || r.carrier || r.amount || r.keyDate) {
      const p = { kind: r.kind ?? ("other" as const), carrier: r.carrier, amount: r.amount, issueDate: r.issueDate, keyDate: r.keyDate };
      const had = (await policiesFor(id)).some((x) => x.kind === p.kind && x.carrier.toLowerCase() === p.carrier.toLowerCase() && (x.amount ?? null) === p.amount && (x.keyDate ?? "") === p.keyDate);
      if (!had) { await addPolicy(id, p); sum.policies++; }
    }
  }
  return sum;
}

// ---------- policies ----------

export type Policy = { id: string; leadId: string; kind: PolicyKind; carrier: string; amount: number | null; issueDate: string | null; keyDate: string | null; handled: boolean };
type PolicyRow = { id: string; lead_id: string; kind: PolicyKind; carrier_enc: string | null; amount_cents: number | string | null; issue_date: Date | string | null; key_date: Date | string | null; handled_at: Date | null };
const toPolicy = (r: PolicyRow): Policy => ({
  id: r.id, leadId: r.lead_id, kind: r.kind, carrier: decOrNull(r.carrier_enc) ?? "", amount: r.amount_cents == null ? null : Number(r.amount_cents) / 100,
  issueDate: iso(r.issue_date), keyDate: iso(r.key_date), handled: !!r.handled_at,
});

export async function addPolicy(leadId: string, p: { kind: PolicyKind; carrier: string; amount: number | null; issueDate: string; keyDate: string }) {
  await query("insert into policies (lead_id, kind, carrier_enc, amount_cents, issue_date, key_date) values ($1,$2,$3,$4,$5,$6)", [
    leadId, p.kind, encOrNull(p.carrier), p.amount == null ? null : Math.round(p.amount * 100), p.issueDate || null, p.keyDate || null,
  ]);
}
export async function policiesFor(leadId: string) {
  return (await query<PolicyRow>("select * from policies where lead_id = $1 order by key_date nulls last, created_at", [leadId])).map(toPolicy);
}
/** Everyone's policies in one read, for ratings and the "what they have" column. Company names stay encrypted. */
export async function policyFacts(): Promise<Map<string, ScorePolicy[]>> {
  const out = new Map<string, ScorePolicy[]>();
  type R = { lead_id: string; kind: PolicyKind; amount_cents: number | string | null; key_date: Date | string | null; done: boolean };
  for (const r of await query<R>("select lead_id, kind, amount_cents, key_date, handled_at is not null as done from policies order by created_at")) {
    const p = { kind: r.kind, amount: r.amount_cents == null ? null : Number(r.amount_cents) / 100, keyDate: iso(r.key_date), handled: r.done };
    out.set(r.lead_id, [...(out.get(r.lead_id) ?? []), p]);
  }
  return out;
}
/** What someone already has, in a few words: "Fixed annuity, Term life". */
export const heldProducts = (p: ScorePolicy[] = []) => [...new Set(p.map((x) => POLICY_LABELS[x.kind]))].join(", ");
export async function setPolicyHandled(id: string, on: boolean) {
  const r = await query<{ lead_id: string }>("update policies set handled_at = case when $2::boolean then now() else null end where id = $1 returning lead_id", [id, on]);
  return r[0]?.lead_id ?? null;
}
export async function deletePolicy(id: string) {
  return (await query<{ lead_id: string }>("delete from policies where id = $1 returning lead_id", [id]))[0]?.lead_id ?? null;
}

export type Opportunity = { policy: Policy & { keyDate: string }; lead: Lead };
/** Clients to call because a guarantee or a term is ending, soonest first; and what comes after that. */
export async function comingUp(todayIso: string, known?: Lead[]): Promise<{ now: Opportunity[]; later: Opportunity[] }> {
  const rows = (await query<PolicyRow>("select * from policies where key_date is not null and handled_at is null order by key_date")).map(toPolicy);
  if (!rows.length) return { now: [], later: [] };
  const people = new Map((known ?? (await listLeads())).map((l) => [l.id, l]));
  const all = rows.flatMap((p) => { const lead = people.get(p.leadId); return lead && lead.status !== "closed_lost" ? [{ policy: p as Opportunity["policy"], lead }] : []; });
  return { now: all.filter((o) => worthACall(o.policy, todayIso)), later: all.filter((o) => !worthACall(o.policy, todayIso)) };
}

// ---------- ratings and calls ----------

/** Calls in a row that nobody answered, for everyone who has any. */
export async function openTries(leadId?: string): Promise<Map<string, number>> {
  const rows = await query<{ lead_id: string; n: number | string }>(
    `select t.lead_id, count(*) as n from lead_touches t
     where t.result in ('no_answer', 'message') and ($1::uuid is null or t.lead_id = $1::uuid)
       and not exists (select 1 from lead_touches r where r.lead_id = t.lead_id and r.at > t.at and r.result not in ('no_answer', 'message'))
     group by t.lead_id`,
    [leadId ?? null],
  );
  return new Map(rows.map((r) => [r.lead_id, Number(r.n)]));
}

/** Everyone's score. `leads` is already loaded by the page. */
export function scoreAll(leads: Lead[], policies: Map<string, ScorePolicy[]>, tries: Map<string, number>, now: Date, todayIso: string): Map<string, Score | null> {
  return new Map(leads.map((l) => [l.id, scoreLead(l, policies.get(l.id) ?? [], tries.get(l.id) ?? 0, now, todayIso)]));
}

export async function setRating(leadId: string, rating: Rating | null) {
  await query("update leads set rating = $2, updated_at = now() where id = $1", [leadId, rating]);
}

export type LeadTouch = { id: string; at: Date; result: Result; body: string };
export async function touchesFor(leadId: string): Promise<LeadTouch[]> {
  const rows = await query<{ id: string; at: Date; result: Result; body_enc: string | null }>("select id, at, result, body_enc from lead_touches where lead_id = $1 order by at desc limit 200", [leadId]);
  return rows.map((r) => ({ id: r.id, at: new Date(r.at), result: r.result, body: decOrNull(r.body_enc) ?? "" }));
}

/**
 * Write down a call, move the person along, and set the next step, all or nothing.
 * `on` is a date the agent picked; without one the app picks an open day.
 */
export async function logCall(leadId: string, agentId: string, c: { result: Result; body: string; on: string }, now: Date, todayIso: string, openDays: number[]): Promise<void> {
  const lead = await getLead(leadId);
  if (!lead) return;
  const [before, policies] = await Promise.all([openTries(leadId), policiesFor(leadId)]);
  const tries = c.result === "no_answer" || c.result === "message" ? (before.get(leadId) ?? 0) + 1 : 0;
  const client = lead.status === "client", meeting = c.result === "meeting";
  const status: LeadStatus =
    c.result === "not_interested" ? (client ? "client" : "closed_lost")
    : meeting && !client && lead.status !== "quoted" ? "booked"
    : lead.status === "new" || (c.result === "talked" && lead.status === "closed_lost") ? "contacted" : lead.status;
  const rating = scoreLead({ ...lead, status }, policies, tries, now, todayIso)?.rating ?? "normal";
  // What the score said before this call, so the report can check it against who became a client.
  const level = client ? null : (scoreLead(lead, policies, before.get(leadId) ?? 0, now, todayIso)?.auto ?? null);
  const step = c.result === "meeting" ? null : nextStep(c.result, tries, rating, client);
  const next = meeting ? { due: c.on, title: "Meeting" }
    : c.on ? { due: c.on, title: step && tries >= MAX_TRIES ? step.title : "Call back" }
    : step && { due: openDay(addDays(todayIso, step.days), openDays), title: step.title };
  await transaction(async (tx) => {
    await tx.query("insert into lead_touches (lead_id, agent_id, result, body_enc, rating) values ($1,$2,$3,$4,$5)", [leadId, agentId, c.result, encOrNull(c.body), level]);
    // Reminders that asked for this call have done their job. A meeting, or one set by hand for later, stays.
    await tx.query("update follow_ups set done_at = now() where lead_id = $1 and done_at is null and (auto or due_date <= $2)", [leadId, todayIso]);
    if (next) await tx.query("insert into follow_ups (lead_id, due_date, title_enc, auto) values ($1,$2,$3,$4)", [leadId, next.due, encrypt(next.title), !meeting]);
  });
  if (status !== lead.status) await updateLead(leadId, { status });
}

// ---------- keeping in touch with clients ----------

export type QuietClient = { lead: Lead; score: Score; last: Date | null };
/**
 * Clients who haven't heard from the agent in longer than their level calls for, best first.
 * Anyone with a reminder set, or a date already on the calling list, is being looked after.
 */
export async function quietClients(leads: Lead[], policies: Map<string, ScorePolicy[]>, scores: Map<string, Score | null>, now: Date, todayIso: string): Promise<QuietClient[]> {
  type R = { id: string; last: Date | string | null };
  // Someone brought in with a list has no history here. Anyone else was at least in touch the day they were added.
  const rows = await query<R>(
    `select l.id, greatest(t.at, f.at, l.won_at, case when l.source <> 'import' then l.created_at end) as last
     from leads l
       left join (select lead_id, max(at) as at from lead_touches group by lead_id) t on t.lead_id = l.id
       left join (select lead_id, max(done_at) as at, bool_or(done_at is null) as open from follow_ups where lead_id is not null group by lead_id) f on f.lead_id = l.id
     where l.status = 'client' and not coalesce(f.open, false)`,
  );
  const last = new Map(rows.map((r) => [r.id, r.last ? new Date(r.last) : null]));
  return leads
    .flatMap((lead) => {
      const score = scores.get(lead.id), at = last.get(lead.id);
      if (!score || at === undefined || (policies.get(lead.id) ?? []).some((p) => worthACall(p, todayIso)) || !isQuiet(score.rating, at, now)) return [];
      return [{ lead, score, last: at }];
    })
    // Within a level and score, whoever has waited longest.
    .sort((a, b) => byRating({ score: a.score, at: -(a.last?.getTime() ?? 0) }, { score: b.score, at: -(b.last?.getTime() ?? 0) }));
}

const REFERRAL_DAYS = 14;
/** Two weeks after someone becomes a client, a reminder to ask who else they know. Once per person. */
export async function remindToAskForReferrals(leadId: string, todayIso: string, openDays: number[]) {
  await query(
    `insert into follow_ups (lead_id, due_date, title_enc, why)
     select $1::uuid, $2::date, $3, 'referral' where not exists (select 1 from follow_ups where lead_id = $1::uuid and why = 'referral')`,
    [leadId, openDay(addDays(todayIso, REFERRAL_DAYS), openDays), encrypt("Ask who else they know")],
  );
}
/** Marking them a client was a mistake, so the reminder goes too. */
export async function dropReferralReminder(leadId: string) {
  await query("delete from follow_ups where lead_id = $1 and why = 'referral' and done_at is null", [leadId]);
}

/** Everyone called before they were a client, by the level they had on the first call, and how many became one. */
export async function levelResults(): Promise<LevelResult[]> {
  const rows = await query<{ rating: Rating; called: number | string; won: number | string }>(
    `select t.rating, count(*) as called, count(*) filter (where exists (select 1 from wins w where w.lead_id = t.lead_id and w.won_at >= t.at)) as won
     from (select distinct on (lead_id) lead_id, rating, at from lead_touches where rating is not null order by lead_id, at) t group by t.rating`,
  );
  return rows.map((r) => ({ rating: r.rating, called: Number(r.called), won: Number(r.won) }));
}

// ---------- follow-ups ----------

export type FollowUp = { id: string; leadId: string | null; partnerId: string | null; due: string; title: string; who: string; phone: string; why: string | null };

export async function addFollowUp(on: { leadId?: string; partnerId?: string }, due: string, title: string) {
  await query("insert into follow_ups (lead_id, partner_id, due_date, title_enc) values ($1,$2,$3,$4)", [on.leadId ?? null, on.partnerId ?? null, due, encrypt(title)]);
}
export async function finishFollowUp(id: string) {
  await query("update follow_ups set done_at = now() where id = $1 and done_at is null", [id]);
}
export async function moveFollowUp(id: string, due: string) {
  await query("update follow_ups set due_date = $2 where id = $1 and done_at is null", [id, due]);
}
type FollowRow = { id: string; lead_id: string | null; partner_id: string | null; due_date: Date | string; title_enc: string; why: string | null; lf: string | null; ll: string | null; lp: string | null; ldnc: boolean | null; pn: string | null; pp: string | null; pdnc: boolean | null };
export async function openFollowUps(on: { leadId?: string } = {}): Promise<FollowUp[]> {
  const rows = await query<FollowRow>(
    `select f.id, f.lead_id, f.partner_id, f.due_date, f.title_enc, f.why, l.first_name_enc as lf, l.last_name_enc as ll, l.phone_enc as lp, l.do_not_call as ldnc,
       p.name as pn, p.phone as pp, p.do_not_call as pdnc
     from follow_ups f left join leads l on l.id = f.lead_id left join partners p on p.id = f.partner_id
     where f.done_at is null and ($1::uuid is null or f.lead_id = $1::uuid) order by f.due_date, f.created_at`,
    [on.leadId ?? null],
  );
  return rows.map((r) => ({
    id: r.id, leadId: r.lead_id, partnerId: r.partner_id, why: r.why, due: iso(r.due_date)!, title: decOrNull(r.title_enc) ?? "",
    who: r.pn ?? `${decOrNull(r.lf) ?? ""} ${decOrNull(r.ll) ?? ""}`.trim(), phone: r.ldnc || r.pdnc ? "" : (r.pp ?? decOrNull(r.lp) ?? ""),
  }));
}

// ---------- referral partners ----------

export type Partner = PartnerRow & { id: string; contact: string; stage: PartnerStage; doNotCall: boolean; lastTouch: Date | null; referrals: number; touches: { at: Date; how: Touch; body: string }[] };
const nameKey = (n: string) => n.toLowerCase().replace(/&/g, "and").replace(/\b(llc|inc|ltd|co|cpas?|pc|lpa)\b/g, "").replace(/[^a-z0-9]/g, "") || n.toLowerCase();

export async function addPartners(rows: PartnerRow[]): Promise<number> {
  let n = 0;
  for (const p of rows) {
    const r = await query("insert into partners (name, name_key, kind, city, phone, website, why) values ($1,$2,$3,$4,$5,$6,$7) on conflict (name_key) do nothing returning id", [p.name, nameKey(p.name), p.kind, p.city, p.phone, p.website, p.why]);
    n += r.length;
  }
  return n;
}
export async function listPartners(): Promise<Partner[]> {
  type R = PartnerRow & { id: string; contact_enc: string | null; stage: PartnerStage; do_not_call: boolean; last_touch_at: Date | null; n: number | string };
  const rows = await query<R>("select p.*, (select count(*) from leads l where l.partner_id = p.id) as n from partners p order by p.last_touch_at nulls first, p.created_at");
  const t = await query<{ partner_id: string; at: Date; how: Touch; body_enc: string | null }>("select partner_id, at, how, body_enc from partner_touches order by at desc limit 3000");
  return rows.map((r) => ({
    id: r.id, name: r.name, kind: r.kind, city: r.city, phone: r.phone, website: r.website, why: r.why, contact: decOrNull(r.contact_enc) ?? "", stage: r.stage, doNotCall: r.do_not_call,
    lastTouch: r.last_touch_at ? new Date(r.last_touch_at) : null, referrals: Number(r.n),
    touches: t.filter((x) => x.partner_id === r.id).map((x) => ({ at: new Date(x.at), how: x.how, body: decOrNull(x.body_enc) ?? "" })),
  }));
}
/** Write down a call or visit, move them along, and set the next one, all in one go. */
export async function logTouch(partnerId: string, agentId: string, t: { how: Touch; body: string; stage: PartnerStage; contact: string; next: string }) {
  await transaction(async (tx) => {
    await tx.query("insert into partner_touches (partner_id, agent_id, how, body_enc) values ($1,$2,$3,$4)", [partnerId, agentId, t.how, encOrNull(t.body)]);
    await tx.query("update partners set stage = $2, contact_enc = $3, last_touch_at = now() where id = $1", [partnerId, t.stage, encOrNull(t.contact)]);
    // The old reminder has done its job.
    await tx.query("update follow_ups set done_at = now() where partner_id = $1 and done_at is null", [partnerId]);
    if (t.next && t.stage !== "not_now") await tx.query("insert into follow_ups (partner_id, due_date, title_enc) values ($1,$2,$3)", [partnerId, t.next, encrypt("Follow up")]);
  });
}
export async function setPartnerDoNotCall(id: string, on: boolean) {
  await query("update partners set do_not_call = $2 where id = $1", [id, on]);
}

// ---------- finding leads ----------

/** Clients with something missing, grouped by what to ask them. Anyone with a reminder set, or asked in the last six months, is left out. */
export async function clientGaps(): Promise<Record<Gap, Lead[]>> {
  const out = Object.fromEntries(GAPS.map((g) => [g, [] as Lead[]])) as Record<Gap, Lead[]>;
  const [people, policies, asked] = await Promise.all([
    listLeads({ status: "client" }),
    query<{ lead_id: string; kind: PolicyKind }>("select lead_id, kind from policies"),
    query<{ lead_id: string }>("select distinct lead_id from follow_ups where lead_id is not null and (done_at is null or done_at > now() - make_interval(days => $1))", [ASKED_DAYS]),
  ]);
  const kinds = new Map<string, PolicyKind[]>(), skip = new Set(asked.map((a) => a.lead_id));
  for (const p of policies) kinds.set(p.lead_id, [...(kinds.get(p.lead_id) ?? []), p.kind]);
  for (const l of people) {
    const g = skip.has(l.id) ? null : clientGap(kinds.get(l.id) ?? []);
    if (g) out[g].push(l);
  }
  return out;
}

// ---------- the month ----------

export type CrmMonth = { added: number; referred: number; calls: number; visits: number; written: number; won: number; called: number; talked: number; meetings: number };
/** What got done in one month. A client list brought in all at once doesn't count as new people. */
export async function crmMonth(month: string, tz: string): Promise<CrmMonth> {
  const within = (col: string) => `to_char(${col} at time zone $1, 'YYYY-MM') = $2`;
  const [[p], touches, [won], [c]] = await Promise.all([
    query<{ added: string | number; referred: string | number }>(`select count(*) as added, count(*) filter (where partner_id is not null) as referred from leads where source <> 'import' and ${within("created_at")}`, [tz, month]),
    query<{ how: Touch; n: string | number }>(`select how, count(*) as n from partner_touches where ${within("at")} group by how`, [tz, month]),
    query<{ n: string | number }>(`select count(*) as n from wins where ${within("won_at")}`, [tz, month]),
    query<{ called: string | number; talked: string | number; meetings: string | number }>(
      `select count(distinct lead_id) as called, count(distinct lead_id) filter (where result in ('talked', 'meeting', 'not_interested')) as talked,
         count(distinct lead_id) filter (where result = 'meeting') as meetings from lead_touches where ${within("at")}`, [tz, month]),
  ]);
  const t = (...how: Touch[]) => touches.filter((x) => how.includes(x.how)).reduce((a, x) => a + Number(x.n), 0);
  return { added: Number(p.added), referred: Number(p.referred), calls: t("call"), visits: t("visit"), written: t("email", "letter"), won: Number(won.n), called: Number(c.called), talked: Number(c.talked), meetings: Number(c.meetings) };
}
