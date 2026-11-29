import { after } from "next/server";
import { getConfig } from "@/config";
import { intakeSchema } from "@/lib/intake-schema";
import { getLead, upsertLead } from "@/lib/leads";
import { alertAgent, dispatchDue, enqueueNewLeadSequence } from "@/lib/notify/nurture";
import { findSsnLikeValues } from "@/lib/ssn-guard";
import { json, readJson, sameOrigin } from "@/lib/http";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
  let body: unknown;
  try {
    body = await readJson(req);
  } catch {
    return json({ error: "Invalid request" }, 400);
  }

  const cfg = getConfig();
  const parsed = intakeSchema(cfg).safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return json({ error: `Please check ${issue?.path.join(" › ") || "the form"}: ${issue?.message ?? "invalid"}` }, 400);
  }
  const data = parsed.data;
  if (data.website) return json({ ok: true }); // honeypot

  // Belt and braces: never store anything that looks like an SSN.
  const { contact, website: _hp, leadToken: _lt, ...rest } = data;
  void _hp;
  void _lt;
  if (findSsnLikeValues(rest).length) {
    return json({ error: "Please remove anything that looks like a Social Security number. We never need it online." }, 400);
  }

  const smsConsent = contact.smsConsent;
  const intake = {
    contact: { dateOfBirth: contact.dateOfBirth, state: contact.state, zip: contact.zip, contactPreference: contact.contactPreference },
    household: rest.household,
    goals: rest.goals,
    existingCoverage: rest.existingCoverage,
    beneficiaries: rest.beneficiaries,
    health: rest.health,
    // Keep a record of exactly what was agreed to, and when.
    consents: {
      at: new Date().toISOString(),
      accepted: cfg.intake.consents.map((c) => ({ id: c.id, text: c.label })),
      sms: smsConsent ? { text: cfg.copy.smsConsent } : null,
      ipCountry: req.headers.get("x-vercel-ip-country") ?? undefined,
    },
  };

  const { id } = await upsertLead({
    source: "intake",
    firstName: contact.firstName,
    lastName: contact.lastName,
    email: contact.email,
    phone: contact.phone,
    smsConsent,
    interests: rest.goals.interests,
    intake,
  });

  after(async () => {
    const lead = await getLead(id);
    if (!lead) return;
    // Also for returning calculator leads: picks up the welcome email they skipped and any SMS
    // steps they just consented to. Dedupe keys stop anything being queued twice.
    await enqueueNewLeadSequence(id, new Date(), cfg);
    await alertAgent(lead, cfg);
    await dispatchDue(new Date(), cfg);
  });

  return json({ ok: true });
}
