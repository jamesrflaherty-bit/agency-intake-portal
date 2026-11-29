import { after } from "next/server";
import { getConfig } from "@/config";
import { calculatorLeadSchema } from "@/lib/intake-schema";
import { runCalculator } from "@/lib/calc/server";
import { getLead, upsertLead } from "@/lib/leads";
import { alertAgent, dispatchDue, enqueueNewLeadSequence, sendCalculatorResults } from "@/lib/notify/nurture";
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
  const parsed = calculatorLeadSchema.safeParse(body);
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, 400);
  const data = parsed.data;
  if (data.website) return json({ ok: true }); // honeypot tripped: pretend success
  if (findSsnLikeValues({ firstName: data.firstName }).length) {
    return json({ error: "Please don't include a Social Security number." }, 400);
  }

  const cfg = getConfig();
  const { inputs, result, summary } = runCalculator(cfg, data.calculator, data.inputs);
  const { id, isNew } = await upsertLead({
    source: data.calculator === "life" ? "life_calculator" : "retirement_calculator",
    firstName: data.firstName,
    email: data.email,
    phone: data.phone || undefined,
    smsConsent: data.smsConsent && !!data.phone,
    interests: data.calculator === "retirement" ? ["retirement"].filter((p) => cfg.products.some((x) => x.id === p)) : [],
    calc: { calculator: data.calculator, inputs, result: result as unknown as Record<string, unknown>, at: new Date().toISOString() },
  });

  // Send after the response so the visitor isn't waiting on email providers.
  after(async () => {
    const lead = await getLead(id);
    if (!lead) return;
    const name = data.calculator === "life" ? "life insurance calculator" : "retirement income calculator";
    await sendCalculatorResults(lead, name, summary, cfg);
    if (isNew) {
      await enqueueNewLeadSequence(id, new Date(), cfg, { skipImmediateEmail: true });
      await alertAgent(lead, cfg);
    }
    await dispatchDue(new Date(), cfg);
  });

  return json({ ok: true });
}
