import { after } from "next/server";
import { getConfig } from "@/config";
import { calculatorLeadSchema } from "@/lib/intake-schema";
import { runCalculator } from "@/lib/calc/server";
import { getLead, upsertLead } from "@/lib/leads";
import { visitorWithinLimit, withinLimit } from "@/lib/limits";
import { alertAgent, automaticSendsAllowed, dispatchDue, enqueueNewLeadSequence, sendCalculatorResults } from "@/lib/notify/nurture";
import { findSensitiveValues } from "@/lib/ssn-guard";
import { json, readJson, sameOrigin } from "@/lib/http";

export async function POST(req: Request) {
  if (!getConfig().features.insurance) return json({ error: "Not enabled" }, 404);
  if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
  let body: unknown;
  try {
    body = await readJson(req);
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  const parsed = calculatorLeadSchema.safeParse(body);
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, 400);
  const data = parsed.data;
  if (data.website) return json({ ok: true }); // honeypot tripped: pretend success
  if (findSensitiveValues(data).length) {
    return json({ error: "Please don't include Social Security or card numbers." }, 400);
  }

  if (!(await visitorWithinLimit(req))) return json({ error: "Too many requests. Please try again later or call us." }, 429);

  const cfg = getConfig();
  const { inputs, result, summary } = runCalculator(cfg, data.calculator, data.inputs);
  const { id, isNew, reopened } = await upsertLead({
    source: data.calculator === "life" ? "life_calculator" : "retirement_calculator",
    firstName: data.firstName,
    email: data.email,
    phone: data.phone || undefined,
    smsConsentText: data.smsConsent ? cfg.copy.smsConsent : undefined,
    interests: data.calculator === "retirement" ? ["retirement"].filter((p) => cfg.products.some((x) => x.id === p)) : [],
    calc: { calculator: data.calculator, inputs, result: result as unknown as Record<string, unknown>, at: new Date().toISOString() },
  });

  // Send after the response so the visitor isn't waiting on email providers.
  after(async () => {
    const lead = await getLead(id);
    if (!lead) return;
    const name = data.calculator === "life" ? "life insurance calculator" : "retirement income calculator";
    const now = new Date();
    if (await automaticSendsAllowed(cfg, now)) {
      if (await withinLimit(`results:${id}`, 5, 86400, now)) await sendCalculatorResults(lead, name, summary, cfg);
      if (isNew || reopened) {
        const cycle = reopened ? now.toISOString().slice(0, 10) : undefined;
        await enqueueNewLeadSequence(id, now, cfg, { skipImmediateEmail: true, cycle });
        await alertAgent(lead, cfg, cycle ?? "new");
      }
    }
    await dispatchDue(new Date(), cfg);
  });

  return json({ ok: true });
}
