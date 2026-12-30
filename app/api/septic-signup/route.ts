import { after } from "next/server";
import { z } from "zod";
import { getConfig } from "@/config";
import { phoneSchema } from "@/lib/intake-schema";
import { getLead } from "@/lib/leads";
import { visitorWithinLimit } from "@/lib/limits";
import { alertAgent, automaticSendsAllowed, dispatchDue, enqueueTemplate } from "@/lib/notify/nurture";
import { createSignup, prettyDate, SYSTEM_TYPES, SYSTEM_LABELS, today } from "@/lib/septic";
import { findSensitiveValues } from "@/lib/ssn-guard";
import { json, readJson, sameOrigin } from "@/lib/http";

// Real calendar dates only: 2026-02-31 is refused.
const isoDate = z.iso.date("Enter a real date");

export async function POST(req: Request) {
  const cfg = getConfig();
  if (!cfg.features.septic || !cfg.septic) return json({ error: "Not enabled" }, 404);
  if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
  let body: unknown;
  try {
    body = await readJson(req, 16_000);
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  const schema = z.object({
    firstName: z.string().trim().min(1, "First name is required").max(60),
    lastName: z.string().trim().max(60).optional().default(""),
    email: z.email("Enter a valid email").max(200),
    phone: z.union([z.literal(""), phoneSchema]).optional().default(""),
    smsConsent: z.boolean().default(false),
    address: z.string().trim().min(5, "Enter the property address").max(200),
    county: z.enum(cfg.septic.counties as [string, ...string[]]),
    systemType: z.enum(SYSTEM_TYPES),
    lastServiceDate: z.union([z.literal(""), isoDate]).optional().default(""),
    website: z.string().max(500).optional().default(""), // honeypot
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Please check the form" }, 400);
  const d = parsed.data;
  if (d.website) return json({ ok: true });
  if (findSensitiveValues(d).length) return json({ error: "Please don't include Social Security or card numbers." }, 400);
  if (d.lastServiceDate && d.lastServiceDate < "1950-01-01") return json({ error: "Check the year of the last service date" }, 400);
  if (d.lastServiceDate > today(new Date(), cfg.agency.timezone)) return json({ error: "The last service date can't be in the future" }, 400);

  if (!(await visitorWithinLimit(req))) return json({ error: "Too many requests. Please try again later or call us." }, 429);

  const r = await createSignup({
    firstName: d.firstName,
    lastName: d.lastName || undefined,
    email: d.email,
    phone: d.phone || undefined,
    smsConsentText: d.smsConsent ? cfg.copy.smsConsent : undefined,
    address: d.address,
    county: d.county,
    systemType: d.systemType,
    lastServiceDate: d.lastServiceDate || undefined,
  });
  const due = r.nextDue ? prettyDate(r.nextDue) : "";

  after(async () => {
    const lead = await getLead(r.leadId);
    if (!lead) return;
    const now = new Date();
    if (await automaticSendsAllowed(cfg, now)) {
      const day = now.toISOString().slice(0, 10);
      if (!r.isDuplicate) {
        const template = r.dueNow ? cfg.septic!.welcomeDueTemplate : cfg.septic!.welcomeTemplate;
        await enqueueTemplate(r.leadId, template, now, `${r.leadId}:septic_welcome:${day}`, { dueDate: due }, cfg);
      }
      const when = !due ? "last service unknown" : r.dueNow ? `due ${due}, call to book` : `due ${due}`;
      await alertAgent(lead, cfg, `septic:${r.systemId}:${day}`, `${SYSTEM_LABELS[d.systemType]}, ${d.county} County, ${when}${r.isDuplicate ? ", signed up again" : ""}`);
    }
    await dispatchDue(new Date(), cfg);
  });

  return json({ ok: true, nextDue: due, dueNow: r.dueNow });
}
