import { after, NextResponse } from "next/server";
import { getConfig } from "@/config";
import { estimatorLeadSchema } from "@/lib/intake-schema";
import { addNote, getLead, updateLead, upsertLead } from "@/lib/leads";
import { visitorWithinLimit } from "@/lib/limits";
import { alertAgent, automaticSendsAllowed, dispatchDue, enqueueNewLeadSequence, enqueueTemplate } from "@/lib/notify/nurture";
import { findSensitiveValues } from "@/lib/ssn-guard";
import { corsHeaders, readJson } from "@/lib/http";
import { usd } from "@/lib/format";

/**
 * Leads from the cost estimator widget, which is hosted on another site.
 * Browsers may only post from origins in config.estimator.allowedOrigins. That doesn't stop a script
 * that fakes the header, so submissions are also rate limited, can't change an existing lead's
 * details, and only quote project names from the config in outgoing messages.
 *
 * kind "estimate": the homeowner gets an instant auto-reply with their range, the owner gets an
 *   instant email + text, and the follow-up sequence starts.
 * kind "visit": homeowner pressed "Request my exact quote". Status moves to booked, owner is alerted.
 */
function reply(body: unknown, status: number, headers: Record<string, string> | null) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...(headers ?? {}) } });
}

function allowed(req: Request) {
  const cfg = getConfig();
  if (!cfg.features.estimator || !cfg.estimator) return null;
  return corsHeaders(req, cfg.estimator.allowedOrigins);
}

export async function OPTIONS(req: Request) {
  const headers = allowed(req);
  return new NextResponse(null, { status: headers ? 204 : 403, headers: headers ?? {} });
}

export async function POST(req: Request) {
  if (!getConfig().features.estimator) return reply({ error: "Not enabled" }, 404, null);
  const cors = allowed(req);
  if (!cors) return reply({ error: "Origin not allowed" }, 403, null);
  try {
    return await handle(req, cors);
  } catch (err) {
    console.error("estimator-lead failed:", err instanceof Error ? err.name : "unknown error");
    return reply({ error: "Something went wrong. Please try again." }, 500, cors);
  }
}

async function handle(req: Request, cors: Record<string, string>) {
  const cfg = getConfig();
  const est = cfg.estimator!;
  let body: unknown;
  try {
    body = await readJson(req, 32_000);
  } catch {
    return reply({ error: "Invalid request" }, 400, cors);
  }
  const parsed = estimatorLeadSchema.safeParse(body);
  if (!parsed.success) return reply({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, 400, cors);
  const d = parsed.data;
  if (d.website) return reply({ ok: true }, 200, cors); // honeypot
  if (findSensitiveValues(d).length) {
    return reply({ error: "Please don't include Social Security or card numbers." }, 400, cors);
  }
  if (!(await visitorWithinLimit(req))) return reply({ error: "Too many requests. Please try again later or call us." }, 429, cors);

  const [firstName, ...rest] = d.contact.name.trim().split(/\s+/);
  const range = `${usd(d.estimate.low)}–${usd(d.estimate.high)}`;
  const { id, isNew, reopened } = await upsertLead({
    source: "estimator",
    firstName,
    lastName: rest.join(" ") || undefined,
    email: d.contact.email,
    phone: d.contact.phone,
    smsConsentText: d.smsConsent ? d.smsConsentText : undefined,
    address: [d.contact.address, d.contact.zip].filter(Boolean).join(", ") || undefined,
    reopenWon: true,
    estimate: {
      kind: d.kind,
      ref: d.estimate.ref,
      project: d.estimate.project,
      low: d.estimate.low,
      high: d.estimate.high,
      summary: d.estimate.summary,
      zip: d.contact.zip || undefined,
      timeline: d.estimate.timeline || undefined,
      pageUrl: d.pageUrl || undefined,
      outsideServiceArea: d.estimate.outsideServiceArea,
      at: new Date().toISOString(),
    },
  });

  // Saved before we answer, so a visit request can't be lost if the follow-up work below fails.
  if (d.kind === "visit") {
    const lead = await getLead(id);
    if (lead && ["new", "contacted"].includes(lead.status)) await updateLead(id, { status: "booked" });
  }

  after(async () => {
    const lead = await getLead(id);
    if (!lead) return;
    const now = new Date();
    if (await automaticSendsAllowed(cfg, now)) {
      const project = est.projects.find((p) => p.toLowerCase() === d.estimate.project.toLowerCase()) ?? "Project";
      const vars = { project: project.toLowerCase(), range };
      if (d.kind === "visit") {
        const first = await alertAgent(lead, cfg, `visit:${d.estimate.ref}`, `wants an on-site visit: ${project}, ${range}`);
        if (first) await addNote(id, null, `Homeowner requested an on-site visit for their ${vars.project} (estimate ${d.estimate.ref}, ${range}).`);
      } else {
        // One auto-reply per person per day, however many estimates they run.
        await enqueueTemplate(id, est.autoReplyTemplate, now, `${id}:autoreply:${now.toISOString().slice(0, 10)}`, vars, cfg);
        if (isNew || reopened) await enqueueNewLeadSequence(id, now, cfg, { vars, cycle: reopened ? d.estimate.ref : undefined });
        await alertAgent(lead, cfg, `estimate:${d.estimate.ref}`, `${project}, ${range}${d.estimate.outsideServiceArea ? ", outside service area" : ""}`);
      }
    }
    await dispatchDue(new Date(), cfg);
  });

  return reply({ ok: true }, 200, cors);
}
