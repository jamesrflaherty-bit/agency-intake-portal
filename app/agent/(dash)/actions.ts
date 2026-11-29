"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAgent } from "@/lib/auth";
import { addNote, audit, LEAD_STATUSES, setOptOut, updateLead, upsertLead } from "@/lib/leads";
import { phoneSchema } from "@/lib/intake-schema";
import { looksLikeSsn } from "@/lib/ssn-guard";

const id = z.uuid();
const date = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);

export async function updateStatusAction(formData: FormData) {
  const agent = await requireAgent();
  const leadId = id.parse(formData.get("leadId"));
  const status = z.enum(LEAD_STATUSES).parse(formData.get("status"));
  await updateLead(leadId, { status });
  await audit(agent.id, `status:${status}`, leadId);
  revalidatePath(`/agent/leads/${leadId}`);
}

export async function updateDatesAction(formData: FormData) {
  const agent = await requireAgent();
  const leadId = id.parse(formData.get("leadId"));
  await updateLead(leadId, {
    reviewDate: date.parse(formData.get("reviewDate") ?? "") || null,
    policyAnniversary: date.parse(formData.get("policyAnniversary") ?? "") || null,
  });
  await audit(agent.id, "updated_dates", leadId);
  revalidatePath(`/agent/leads/${leadId}`);
}

export async function addNoteAction(formData: FormData) {
  const agent = await requireAgent();
  const leadId = id.parse(formData.get("leadId"));
  const body = z.string().trim().min(1).max(4000).parse(formData.get("body"));
  if (looksLikeSsn(body)) redirect(`/agent/leads/${leadId}?error=${encodeURIComponent("Notes can't contain Social Security numbers.")}`);
  await addNote(leadId, agent.id, body);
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
  email: z.email(),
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
  // Agent-entered contacts never get SMS: there's no recorded consent.
  const { id: leadId } = await upsertLead({ source: "manual", firstName: d.firstName, lastName: d.lastName || undefined, email: d.email, phone: d.phone || undefined });
  await updateLead(leadId, { status: d.status, reviewDate: d.reviewDate || null, policyAnniversary: d.policyAnniversary || null });
  await audit(agent.id, "added_lead", leadId);
  redirect(`/agent/leads/${leadId}`);
}
