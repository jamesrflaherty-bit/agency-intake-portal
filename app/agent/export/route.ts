import { currentAgent } from "@/lib/auth";
import { audit, listLeads, SOURCE_LABELS, STATUS_LABELS } from "@/lib/leads";
import { csvCell } from "@/lib/csv";

export const dynamic = "force-dynamic";

export async function GET() {
  const agent = await currentAgent();
  if (!agent) return new Response("Unauthorized", { status: 401 });
  const leads = await listLeads();
  await audit(agent.id, "exported_csv");

  const header = ["Created", "Status", "Source", "First name", "Last name", "Email", "Phone", "Interests", "Intake submitted", "SMS consent", "Email opt-out", "Review date", "Policy anniversary", "Timeline", "Desired coverage", "Monthly budget"];
  const rows = leads.map((l) => {
    const goals = (l.intake?.goals ?? {}) as { timeline?: string; desiredCoverage?: number | null; monthlyBudget?: number | null };
    return [
      l.createdAt.toISOString(),
      STATUS_LABELS[l.status],
      SOURCE_LABELS[l.source],
      l.firstName,
      l.lastName,
      l.email,
      l.phone,
      l.interests.join("; "),
      l.intakeSubmittedAt?.toISOString() ?? "",
      l.smsConsent ? "yes" : "no",
      l.emailOptOut ? "yes" : "no",
      l.reviewDate ?? "",
      l.policyAnniversary ?? "",
      goals.timeline ?? "",
      goals.desiredCoverage ?? "",
      goals.monthlyBudget ?? "",
    ];
  });
  const csv = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  return new Response(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leads-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
