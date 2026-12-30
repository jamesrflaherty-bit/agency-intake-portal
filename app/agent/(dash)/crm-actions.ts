"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { audit } from "@/lib/leads";
import { looksSensitive } from "@/lib/ssn-guard";
import { openDay, PARTNER_STAGES, planImport, planPartners, POLICY_KINDS, TOUCHES } from "@/lib/crm-rules";
import { addFollowUp, addPartners, addPolicy, deletePolicy, finishFollowUp, importClients, logCall, logTouch, moveFollowUp, setDoNotCall, setPartnerDoNotCall, setPolicyHandled, setRating, setReferredBy } from "@/lib/crm";
import { RATINGS, RESULTS } from "@/lib/lead-score";
import { addDays, today } from "@/lib/septic-dates";

const id = z.uuid();
const date = z.union([z.literal(""), z.iso.date()]);
const text = (max: number) => z.string().trim().max(max);
const str = (f: FormData, k: string) => String(f.get(k) ?? "");

/** Signed in, and this business uses the CRM. */
async function crmAgent() {
  const agent = await requireAgent();
  if (!getConfig().features.crm) notFound();
  return agent;
}
const refresh = () => revalidatePath("/agent", "layout");

export async function addPolicyAction(f: FormData) {
  const agent = await crmAgent();
  const leadId = id.parse(f.get("leadId"));
  const fail = (m: string): never => redirect(`/agent/leads/${leadId}?policyError=${encodeURIComponent(m)}#policies`);
  const amountRaw = str(f, "amount").replace(/[$,\s]/g, "");
  const p = z
    .object({ kind: z.enum(POLICY_KINDS), carrier: text(120), amount: z.union([z.literal(""), z.coerce.number().min(0).max(100_000_000)]), issueDate: date, keyDate: date })
    .safeParse({ kind: f.get("kind"), carrier: str(f, "carrier"), amount: amountRaw, issueDate: str(f, "issueDate"), keyDate: str(f, "keyDate") });
  if (!p.success) return fail("Check the amount and dates.");
  if (looksSensitive(p.data.carrier)) return fail("Leave out Social Security, card and policy numbers.");
  await addPolicy(leadId, { ...p.data, amount: p.data.amount === "" ? null : p.data.amount });
  await audit(agent.id, "added_policy", leadId);
  refresh();
  redirect(`/agent/leads/${leadId}#policies`);
}

export async function handledPolicyAction(f: FormData) {
  const agent = await crmAgent();
  const leadId = await setPolicyHandled(id.parse(f.get("policyId")), f.get("on") !== "0");
  if (leadId) await audit(agent.id, "policy_handled", leadId);
  refresh();
}

export async function deletePolicyAction(f: FormData) {
  const agent = await crmAgent();
  const leadId = await deletePolicy(id.parse(f.get("policyId")));
  if (leadId) await audit(agent.id, "deleted_policy", leadId);
  refresh();
}

export async function addFollowUpAction(f: FormData) {
  const agent = await crmAgent();
  const leadId = id.parse(f.get("leadId"));
  const p = z.object({ due: z.iso.date(), title: text(200) }).safeParse({ due: f.get("due"), title: str(f, "title") });
  if (!p.success || looksSensitive(p.data.title)) redirect(`/agent/leads/${leadId}?followError=${encodeURIComponent("Pick a date, and leave out any Social Security or card number.")}#follow-ups`);
  await addFollowUp({ leadId }, p.data.due, p.data.title || "Follow up");
  await audit(agent.id, "added_follow_up", leadId);
  refresh();
}

export async function followUpAction(f: FormData) {
  await crmAgent();
  const fid = id.parse(f.get("followUpId"));
  if (f.get("do") === "week") await moveFollowUp(fid, openDay(addDays(today(new Date(), getConfig().agency.timezone), 7), getConfig().openDays));
  else await finishFollowUp(fid);
  refresh();
}

/** One tap after a call: it's written down, and the next step is set. */
export async function logCallAction(f: FormData) {
  const agent = await crmAgent();
  const leadId = id.parse(f.get("leadId"));
  const fail = (m: string): never => redirect(`/agent/leads/${leadId}?callError=${encodeURIComponent(m)}#calls`);
  const { agency, openDays } = getConfig(), now = new Date(), todayIso = today(now, agency.timezone);
  const p = z.object({ result: z.enum(RESULTS), body: text(2000), on: date }).safeParse({ result: f.get("result"), body: str(f, "body"), on: str(f, "on") });
  if (!p.success) return fail("Check the date and the note.");
  if (looksSensitive(p.data.body)) return fail("Leave out Social Security and card numbers.");
  if (p.data.result === "meeting" && !p.data.on) return fail("Pick the date of the meeting, then tap Set a meeting.");
  if (p.data.on && p.data.on < todayIso) return fail("That date has passed. Pick today or later.");
  await logCall(leadId, agent.id, p.data, now, todayIso, openDays);
  await audit(agent.id, `call:${p.data.result}`, leadId);
  refresh();
  redirect(`/agent/leads/${leadId}?logged=1#calls`);
}

export async function rateAction(f: FormData) {
  const agent = await crmAgent();
  const leadId = id.parse(f.get("leadId"));
  await setRating(leadId, RATINGS.find((r) => r === f.get("rating")) ?? null);
  await audit(agent.id, "rated_lead", leadId);
  refresh();
}

export async function doNotCallAction(f: FormData) {
  const agent = await crmAgent();
  const on = f.get("on") === "1";
  if (f.get("partnerId")) await setPartnerDoNotCall(id.parse(f.get("partnerId")), on);
  else {
    const leadId = id.parse(f.get("leadId"));
    await setDoNotCall(leadId, on);
    await audit(agent.id, on ? "do_not_call_on" : "do_not_call_off", leadId);
  }
  refresh();
}

export async function referredByAction(f: FormData) {
  const agent = await crmAgent();
  const leadId = id.parse(f.get("leadId"));
  await setReferredBy(leadId, f.get("partnerId") ? id.parse(f.get("partnerId")) : null);
  await audit(agent.id, "set_referred_by", leadId);
  refresh();
}

export async function logTouchAction(f: FormData) {
  const agent = await crmAgent();
  const partnerId = id.parse(f.get("partnerId"));
  const p = z
    .object({ how: z.enum(TOUCHES), stage: z.enum(PARTNER_STAGES), body: text(2000), contact: text(120), next: date })
    .parse({ how: f.get("how"), stage: f.get("stage"), body: str(f, "body"), contact: str(f, "contact"), next: str(f, "next") });
  if (looksSensitive(p.body)) redirect(`/agent/partners?error=${encodeURIComponent("Notes can't contain Social Security or card numbers.")}`);
  await logTouch(partnerId, agent.id, p);
  await audit(agent.id, "partner_touch");
  refresh();
}

export async function addPartnersAction(f: FormData) {
  const agent = await crmAgent();
  const file = f.get("file");
  const list = file instanceof File && file.size ? await file.text() : "";
  const cells = (k: string) => `"${str(f, k).replace(/"/g, '""')}"`;
  const rows = planPartners(list || `name,type,city,phone,website,why\n${["name", "kind", "city", "phone", "website", "why"].map(cells).join(",")}`);
  if (!rows.length) redirect(`/agent/partners?error=${encodeURIComponent(list ? "That file needs a Name column in the first row." : "Enter the business name.")}`);
  const n = await addPartners(rows.slice(0, 2000));
  await audit(agent.id, `added_partners:${n}`);
  refresh();
  redirect(`/agent/partners?added=${n}&skipped=${rows.length - n}`);
}

export type ImportSum = { added: number; matched: number; policies: number };
/** One part of a client list. The page sends a long list in parts, so none takes long. */
export async function importClientsAction(part: string): Promise<ImportSum | null> {
  const agent = await crmAgent();
  const list = z.string().max(200_000).safeParse(part);
  const plan = list.success ? planImport(list.data) : null;
  if (!plan?.rows.length || plan.rows.length > 200) return null;
  const sum = await importClients(plan.rows);
  await audit(agent.id, `imported_clients:${sum.added}`);
  return sum;
}
