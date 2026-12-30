"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAgent } from "@/lib/auth";
import { addNote, audit, LEAD_STATUSES, setOptOut, updateContact, updateLead, upsertLead } from "@/lib/leads";
import { dispatchDue, enqueueReviewRequest } from "@/lib/notify/nurture";
import { getConfig } from "@/config";
import { addContact, dropReferralReminder, remindToAskForReferrals } from "@/lib/crm";
import { today } from "@/lib/septic-dates";
import { phoneSchema } from "@/lib/intake-schema";
import { looksSensitive } from "@/lib/ssn-guard";

const id = z.uuid();
const date = z.union([z.literal(""), z.iso.date()]);

export async function updateStatusAction(formData: FormData) {
  const agent = await requireAgent();
  const leadId = id.parse(formData.get("leadId"));
  const status = z.enum(LEAD_STATUSES).parse(formData.get("status"));
  const { newlyWon } = await updateLead(leadId, { status });
  await audit(agent.id, `status:${status}`, leadId);
  const cfg = getConfig();
  if (cfg.features.crm) {
    if (newlyWon) await remindToAskForReferrals(leadId, today(new Date(), cfg.agency.timezone), cfg.openDays);
    else if (status !== "client") await dropReferralReminder(leadId);
  }
  // Newly won: queue the review request (sent after config.reviews.delayHours, once per lead).
  if (newlyWon && (await enqueueReviewRequest(leadId))) await dispatchDue(new Date(), cfg);
  revalidatePath(`/agent/leads/${leadId}`);
}

export async function updateDatesAction(formData: FormData) {
  const agent = await requireAgent();
  const leadId = id.parse(formData.get("leadId"));
  const jobValueRaw = String(formData.get("jobValue") ?? "").replace(/[$,\s]/g, "");
  const jobValue = formData.has("jobValue") ? (jobValueRaw ? z.coerce.number().min(0).max(100_000_000).parse(jobValueRaw) : null) : undefined;
  await updateLead(leadId, {
    reviewDate: formData.has("reviewDate") ? date.parse(formData.get("reviewDate") ?? "") || null : undefined,
    policyAnniversary: formData.has("policyAnniversary") ? date.parse(formData.get("policyAnniversary") ?? "") || null : undefined,
    jobValue,
  });
  await audit(agent.id, "updated_dates", leadId);
  revalidatePath(`/agent/leads/${leadId}`);
}

export async function addNoteAction(formData: FormData) {
  const agent = await requireAgent();
  const leadId = id.parse(formData.get("leadId"));
  const body = z.string().trim().min(1).max(4000).parse(formData.get("body"));
  if (looksSensitive(body)) redirect(`/agent/leads/${leadId}?error=${encodeURIComponent("Notes can't contain Social Security or card numbers.")}`);
  await addNote(leadId, agent.id, body);
  revalidatePath(`/agent/leads/${leadId}`);
}

export async function updateContactAction(formData: FormData) {
  const agent = await requireAgent();
  const leadId = id.parse(formData.get("leadId"));
  const parsed = z
    .object({
      firstName: z.string().trim().min(1, "First name is required").max(60),
      lastName: z.string().trim().max(120),
      phone: z.union([z.literal(""), phoneSchema]),
      address: z.string().trim().max(210),
    })
    .safeParse(Object.fromEntries(["firstName", "lastName", "phone", "address"].map((k) => [k, formData.get(k) ?? ""])));
  if (!parsed.success) redirect(`/agent/leads/${leadId}?error=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Invalid")}`);
  await updateContact(leadId, parsed.data);
  await audit(agent.id, "updated_contact", leadId);
  revalidatePath(`/agent/leads/${leadId}`);
}

export async function stopMessagesAction(formData: FormData) {
  const agent = await requireAgent();
  const leadId = id.parse(formData.get("leadId"));
  await setOptOut(leadId, { email: true, sms: true });
  await audit(agent.id, "opted_out_by_agent", leadId);
  revalidatePath(`/agent/leads/${leadId}`);
}

const manualLead = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().max(60).optional().default(""),
  email: z.union([z.literal(""), z.email()]),
  partnerId: z.union([z.literal(""), z.uuid()]).optional().default(""),
  phone: z.union([z.literal(""), phoneSchema]).optional().default(""),
  status: z.enum(LEAD_STATUSES),
  reviewDate: date.optional().default(""),
  policyAnniversary: date.optional().default(""),
});

/** Add an existing client (for review / anniversary reminders) or a phone lead. */
export async function addLeadAction(formData: FormData) {
  const agent = await requireAgent();
  const parsed = manualLead.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect(`/agent?error=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Invalid")}`);
  const d = parsed.data;
  const crm = getConfig().features.crm;
  if (!d.email && !(crm && d.phone)) redirect(`/agent?error=${encodeURIComponent(crm ? "Enter a phone number or an email." : "Enter an email.")}`);
  // Agent-entered contacts never get SMS: there's no recorded consent.
  const { id: leadId } = crm
    ? await addContact({ ...d, source: d.partnerId ? "referral" : "manual" })
    : await upsertLead({ source: "manual", firstName: d.firstName, lastName: d.lastName || undefined, email: d.email, phone: d.phone || undefined, trusted: true });
  await updateLead(leadId, { status: d.status, reviewDate: d.reviewDate || null, policyAnniversary: d.policyAnniversary || null }, { countWin: false });
  await audit(agent.id, "added_lead", leadId);
  redirect(`/agent/leads/${leadId}`);
}
