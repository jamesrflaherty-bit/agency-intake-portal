"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAgent } from "@/lib/auth";
import { audit } from "@/lib/leads";
import { createSignup, deleteSystem, getSystem, logService, markReportFiled, SYSTEM_TYPES, today, updateSystem } from "@/lib/septic";
import { getConfig } from "@/config";

const isoDate = z.iso.date();
const fail = (msg: string): never => redirect(`/agent/systems?error=${encodeURIComponent(msg)}`);
/** A visit that already happened: a real date, not in the future or before 1950. */
const pastDate = (v: unknown) => {
  const d = isoDate.safeParse(v);
  return d.success && d.data >= "1950-01-01" && d.data <= today(new Date(), getConfig().agency.timezone) ? d.data : null;
};
const id = z.string().uuid();

export async function logServiceAction(formData: FormData) {
  const agent = await requireAgent();
  const systemId = id.parse(formData.get("systemId"));
  const date = pastDate(formData.get("serviceDate")) ?? fail("Enter a service date that isn't in the future.");
  const s = await getSystem(systemId);
  if (!s) return;
  await logService(systemId, date);
  await audit(agent.id, `septic_service:${date}`, s.leadId);
  revalidatePath("/agent/systems");
}

export async function markFiledAction(formData: FormData) {
  const agent = await requireAgent();
  const leadId = await markReportFiled(id.parse(formData.get("reportId")));
  if (leadId) await audit(agent.id, "septic_report_filed", leadId);
  revalidatePath("/agent/systems");
}

export async function updateSystemAction(formData: FormData) {
  const agent = await requireAgent();
  const systemId = id.parse(formData.get("systemId"));
  const s = await getSystem(systemId);
  if (!s) return;
  await updateSystem(systemId, {
    intervalMonths: z.coerce.number().int().min(1).max(120).parse(formData.get("intervalMonths")),
    permitNumber: z.string().trim().max(60).parse(formData.get("permitNumber") ?? ""),
    nextDueDate: z.union([z.literal(""), isoDate]).parse(formData.get("nextDueDate") ?? "") || undefined,
  });
  await audit(agent.id, "septic_updated", s.leadId);
  revalidatePath("/agent/systems");
}

export async function deleteSystemAction(formData: FormData) {
  const agent = await requireAgent();
  const s = await getSystem(id.parse(formData.get("systemId")));
  if (!s) return;
  await deleteSystem(s.id);
  await audit(agent.id, "septic_deleted", s.leadId);
  revalidatePath("/agent/systems");
}

/** Add an existing customer and their system from the office. No welcome message is sent. */
export async function addSystemAction(formData: FormData) {
  const agent = await requireAgent();
  const cfg = getConfig();
  const parsed = z
    .object({
      firstName: z.string().trim().min(1).max(60),
      lastName: z.string().trim().max(60).optional().default(""),
      email: z.email().max(200),
      phone: z.string().trim().max(20).optional().default(""),
      address: z.string().trim().min(5).max(200),
      county: z.enum((cfg.septic?.counties ?? ["Other"]) as [string, ...string[]]),
      systemType: z.enum(SYSTEM_TYPES),
      lastServiceDate: z.union([z.literal(""), isoDate]).optional().default(""),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Check the form: name, email, address, county and type are required.");
  const d = parsed.data;
  if (d.lastServiceDate && !pastDate(d.lastServiceDate)) return fail("The last service date can't be in the future.");
  const r = await createSignup(
    { ...d, lastName: d.lastName || undefined, phone: d.phone.replace(/\D/g, "").slice(-10) || undefined, lastServiceDate: d.lastServiceDate || undefined },
    new Date(),
    cfg,
    { office: true },
  );
  if (r.isDuplicate) return fail("That address is already on the board for this customer.");
  await audit(agent.id, "septic_added", r.leadId);
  revalidatePath("/agent/systems");
  redirect("/agent/systems");
}
