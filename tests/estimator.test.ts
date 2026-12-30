import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";

process.env.PGLITE_DIR = "memory";
process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.CLIENT_SLUG = "demo-concrete";

// Run `after()` work inline so tests can await it.
const pending: Promise<unknown>[] = [];
vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    pending.push(Promise.resolve().then(fn));
  },
}));
const flush = async () => {
  while (pending.length) await pending.shift();
};

vi.mock("@/lib/auth", () => ({ requireAgent: async () => ({ id: null, name: "Test" }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { query } = await import("@/lib/db");
const leads = await import("@/lib/leads");
const nurture = await import("@/lib/notify/nurture");
const owner = await import("@/lib/notify/owner");
const route = await import("@/app/api/estimator-lead/route");
const { getConfig } = await import("@/config");
const cfg = getConfig();
const actions = await import("@/app/agent/(dash)/actions");

const ORIGIN = "https://ohio-concrete-estimator.netlify.app";
let visitor = 0;
function post(body: unknown, origin: string | null = ORIGIN, ip = `10.0.0.${++visitor}`) {
  const headers: Record<string, string> = { "Content-Type": "application/json", "x-real-ip": ip };
  if (origin) headers.Origin = origin;
  return route.POST(new Request("http://hub.test/api/estimator-lead", { method: "POST", headers, body: JSON.stringify(body) }));
}
const estimate = (over: Record<string, unknown> = {}) => ({
  kind: "estimate",
  contact: { name: "Rosa Diaz", email: "rosa@example.com", phone: "(330) 555-0142", address: "12 Elm St", zip: "44281" },
  smsConsent: true,
  smsConsentText: "Yes, text me about my estimate.",
  estimate: { ref: "SRC-AB12", project: "Driveway", low: 8450, high: 10800, summary: "Driveway, 600 sq ft\nBroom finish\nTear-out: asphalt", timeline: "Within 3 months" },
  pageUrl: "https://ohio-concrete-estimator.netlify.app/",
  ...over,
});

beforeAll(async () => {
  await query("select 1");
});
afterAll(flush);

describe("estimator lead endpoint", () => {
  it("answers CORS preflight only for allowed origins", async () => {
    const ok = await route.OPTIONS(new Request("http://hub.test/api/estimator-lead", { method: "OPTIONS", headers: { Origin: ORIGIN } }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    const bad = await route.OPTIONS(new Request("http://hub.test/api/estimator-lead", { method: "OPTIONS", headers: { Origin: "https://evil.example" } }));
    expect(bad.status).toBe(403);
    expect(bad.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("refuses posts from other origins or with no origin", async () => {
    expect((await post(estimate(), "https://evil.example")).status).toBe(403);
    expect((await post(estimate(), null)).status).toBe(403);
    expect(await query("select 1 from leads")).toHaveLength(0);
  });

  it("stores the lead encrypted, alerts the owner and auto-replies instantly", async () => {
    const res = await post(estimate());
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    await flush();

    const raw = await query<Record<string, unknown>>("select * from leads");
    expect(raw).toHaveLength(1);
    const dump = JSON.stringify(raw);
    for (const secret of ["Rosa", "rosa@example.com", "Elm St", "5550142", "Broom finish"]) expect(dump).not.toContain(secret);
    expect(Number(raw[0].estimate_value_cents)).toBe(962_500); // midpoint of 8,450–10,800

    const lead = (await leads.getLead(String(raw[0].id)))!;
    expect(lead.source).toBe("estimator");
    expect(lead.firstName).toBe("Rosa");
    expect(lead.lastName).toBe("Diaz");
    expect(lead.phone).toBe("3305550142");
    expect(lead.address).toBe("12 Elm St, 44281");
    expect(lead.smsConsent).toBe(true);
    expect(lead.estimates[0]).toMatchObject({ ref: "SRC-AB12", project: "Driveway", low: 8450, high: 10800, });
    expect(await leads.listConsents(lead.id)).toMatchObject([{ wording: "Yes, text me about my estimate.", source: "estimator" }]);
    expect(JSON.stringify(await query("select * from sms_consents"))).not.toContain("Yes, text me");
    const alerts = await query<{ key: string; status: string }>("select key, status from owner_messages order by key");
    expect(alerts).toEqual([
      { key: `alert:${lead.id}:estimate:SRC-AB12:email`, status: "logged" },
      { key: `alert:${lead.id}:estimate:SRC-AB12:sms`, status: "logged" },
    ]);

    const msgs = await query<{ template: string; channel: string; status: string; vars_enc: string | null }>(
      "select template, channel, status, vars_enc from messages where lead_id = $1 order by send_at, channel",
      [lead.id],
    );
    const auto = msgs.filter((m) => m.template === "estimate_received");
    expect(auto.map((m) => m.channel).sort()).toEqual(["email", "sms"]);
    expect(auto.find((m) => m.channel === "email")!.status).toBe("logged"); // sent right away (no provider keys in tests)
    expect(auto[0].vars_enc).not.toContain("8,450"); // template values are encrypted too
    expect(msgs.filter((m) => m.template === "checkin")).toHaveLength(1);
    expect(msgs.filter((m) => m.template === "last_call")).toHaveLength(2);
  });

  it("renders the homeowner's range into the auto-reply", () => {
    const t = cfg.messaging.templates.estimate_received;
    expect(nurture.render(t.subject, { project: "driveway", range: "$8,450–$10,800" })).toBe("Your driveway estimate: $8,450–$10,800");
  });

  it("moves the lead to booked when the homeowner requests a visit", async () => {
    expect((await post(estimate({ kind: "visit" }))).status).toBe(200);
    await flush();
    const [l] = await leads.listLeads({});
    expect(l.status).toBe("booked");
    expect(l.estimates).toHaveLength(2);
    const notes = await leads.listNotes(l.id);
    expect(notes[0].body).toContain("on-site visit");
    expect(notes[0].agentName).toBeNull();
    // Visit request does not start a second auto-reply.
    expect(await query("select 1 from messages where template = 'estimate_received' and lead_id = $1", [l.id])).toHaveLength(2);
  });

  it("drops honeypot submissions and refuses SSNs", async () => {
    expect((await post(estimate({ website: "spam", contact: { ...estimate().contact, email: "bot@example.com" } }))).status).toBe(200);
    expect(await leads.listLeads({ search: "bot@" })).toHaveLength(0);
    const ssn = estimate({ estimate: { ...estimate().estimate, summary: "my ssn 123-45-6789" }, contact: { ...estimate().contact, email: "x@example.com" } });
    expect((await post(ssn)).status).toBe(400);
  });

  it("rejects bad input", async () => {
    expect((await post({ ...estimate(), estimate: { ...estimate().estimate, low: 900, high: 100 } })).status).toBe(400);
    expect((await post({ ...estimate(), contact: { ...estimate().contact, phone: "12" } })).status).toBe(400);
  });
});

const forEmail = (email: string, over: Record<string, unknown> = {}, contact: Record<string, unknown> = {}) =>
  estimate({ contact: { ...estimate().contact, email, ...contact }, ...over });
const byEmail = async (email: string) => (await leads.listLeads({ search: email }))[0];
const form = (o: Record<string, string>) => {
  const f = new FormData();
  Object.entries(o).forEach(([k, v]) => f.set(k, v));
  return f;
};
let phones = 100;
const newPhone = () => `(330) 555-0${++phones}`;

/** Pretend Resend and Twilio are connected, and capture what would go out. */
function fakeProviders(respond: (url: string) => Response = () => Response.json({ id: "x" })) {
  const out: { to: string; subject?: string; text: string }[] = [];
  vi.stubEnv("RESEND_API_KEY", "test");
  vi.stubEnv("EMAIL_FROM", "a@example.com");
  vi.stubEnv("TWILIO_ACCOUNT_SID", "AC1");
  vi.stubEnv("TWILIO_AUTH_TOKEN", "t");
  vi.stubEnv("TWILIO_FROM", "+13305550000");
  vi.stubGlobal("fetch", async (url: string, init: { body: string | URLSearchParams }) => {
    const r = respond(String(url));
    if (r.ok) {
      if (init.body instanceof URLSearchParams) out.push({ to: init.body.get("To")!, text: init.body.get("Body")! });
      else {
        const b = JSON.parse(init.body);
        out.push({ to: b.to[0], subject: b.subject, text: b.text });
      }
    }
    return r;
  });
  return out;
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("abuse of the public endpoint", () => {
  it("can't be used to spam a stranger or put words in the business's messages", async () => {
    await nurture.dispatchDue(new Date(), cfg);
    const out = fakeProviders();
    for (let i = 0; i < 5; i++) {
      const bad = forEmail("victim@example.com", { estimate: { ...estimate().estimate, ref: `R-${i}`, project: "Your refund at https://evil.example" } }, { name: "https://evil.example/claim now", phone: newPhone() });
      expect((await post(bad)).status).toBe(200);
      await flush();
    }
    const toVictim = out.filter((m) => m.to === "victim@example.com");
    expect(toVictim).toHaveLength(1);
    expect(JSON.stringify(out)).not.toContain("evil.example");
    expect(toVictim[0].subject).toContain("Your project estimate");
    expect(toVictim[0].text).toContain("Hi there,");
  });

  it("blocks a visitor who keeps submitting", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 22; i++) codes.push((await post(forEmail("busy@example.com", {}, { phone: newPhone() }), ORIGIN, "9.9.9.9")).status);
    await flush();
    expect(codes.slice(0, 20).every((c) => c === 200)).toBe(true);
    expect(codes.slice(20)).toEqual([429, 429]);
  });

  it("limits texts to one number across different emails", async () => {
    const phone = newPhone();
    for (let i = 0; i < 5; i++) await post(forEmail(`p${i}@example.com`, {}, { phone }));
    await flush();
    const noon = new Date();
    noon.setUTCHours(17, 0, 0, 0);
    if (noon < new Date()) noon.setUTCDate(noon.getUTCDate() + 1);
    await nurture.dispatchDue(noon, cfg);
    const texts = await query("select 1 from messages where phone_index = $1 and status = 'logged'", [leads.phoneIndex(phone)]);
    expect(texts).toHaveLength(3);
  });

  it("scans every field for SSNs and card numbers", async () => {
    for (const est of [{ project: "ssn 123-45-6789" }, { summary: "card 4242 4242 4242 4242" }]) {
      expect((await post(forEmail("s@example.com", { estimate: { ...estimate().estimate, ...est } }))).status).toBe(400);
    }
    expect(await byEmail("s@example.com")).toBeUndefined();
  });

  it("handles two first-time submissions at the same moment", async () => {
    const res = await Promise.all([post(forEmail("twin@example.com")), post(forEmail("twin@example.com"))]);
    expect(res.map((r) => r.status)).toEqual([200, 200]);
    await flush();
    expect(await leads.listLeads({ search: "twin@example.com" })).toHaveLength(1);
  });
});

describe("existing leads and consent", () => {
  it("keeps the details on file and notes what was different", async () => {
    await post(forEmail("keep@example.com", {}, { phone: "3305550701" }));
    await post(forEmail("keep@example.com", { kind: "visit" }, { name: "Mallory Fake", phone: "4405550999", address: "666 Other Rd" }));
    await flush();
    const l = await byEmail("keep@example.com");
    expect([l.firstName, l.phone, l.address]).toEqual(["Rosa", "3305550701", "12 Elm St, 44281"]);
    const notes = (await leads.listNotes(l.id)).map((n) => n.body).join(" ");
    expect(notes).toContain("4405550999");
    expect(notes).toContain("666 Other Rd");
  });

  it("ties text consent to the number it was given for", async () => {
    await post(forEmail("c@example.com", {}, { phone: "3305550711" }));
    await flush();
    const l = await byEmail("c@example.com");
    expect(l.smsConsent).toBe(true);
    await actions.updateContactAction(form({ leadId: l.id, firstName: "Rosa", lastName: "Diaz", phone: "(440) 555-0712", address: "" }));
    const after = (await leads.getLead(l.id))!;
    expect([after.phone, after.smsConsent, after.smsConsentAt]).toEqual(["4405550712", false, null]);
  });

  it("doesn't let a form undo a STOP", async () => {
    await post(forEmail("stop@example.com", {}, { phone: "3305550721" }));
    await flush();
    const l = await byEmail("stop@example.com");
    await leads.setOptOut(l.id, { sms: true });
    await post(forEmail("stop@example.com", { estimate: { ...estimate().estimate, ref: "AGAIN" } }, { phone: "3305550721" }));
    await flush();
    expect((await leads.getLead(l.id))!.smsOptOut).toBe(true);
    expect((await leads.listNotes(l.id))[0].body).toContain("opted out earlier");
  });

  it("restarts follow-ups when a lost lead or past customer asks again", async () => {
    for (const status of ["closed_lost", "client"] as const) {
      const email = `${status}@example.com`;
      await post(forEmail(email, {}, { phone: newPhone() }));
      await flush();
      const l = await byEmail(email);
      await leads.updateLead(l.id, { status, jobValue: status === "client" ? 5000 : undefined });
      if (status === "client") {
        await post(forEmail(email, { kind: "visit" }, { phone: l.phone })); // same estimate, old tab
        await flush();
        expect((await leads.getLead(l.id))!.status).toBe("client");
      }
      await post(forEmail(email, { estimate: { ...estimate().estimate, ref: "SECOND" } }, { phone: l.phone }));
      await flush();
      const again = (await leads.getLead(l.id))!;
      expect([again.status, again.wonAt, again.jobValue]).toEqual(["new", null, null]);
      const rows = await query<{ status: string; dedupe_key: string }>("select status, dedupe_key from messages where lead_id = $1 and template = 'checkin'", [l.id]);
      expect(rows.filter((r) => r.status === "pending").map((r) => r.dedupe_key)).toEqual([`${l.id}:SECOND:checkin:email`]);
    }
    // The first job is still on the books after the customer came back.
    expect(await query("select 1 from wins where value_cents = 500000")).toHaveLength(1);
  });
});

describe("sending", () => {
  const due = async (email: string) => {
    const { id } = await leads.upsertLead({ source: "manual", firstName: "Dee", email });
    await nurture.dispatchDue(new Date(), cfg); // clear anything else that's due
    await nurture.enqueueTemplate(id, "review_request", new Date(Date.now() - 1000), id, undefined, cfg);
    await leads.updateLead(id, { status: "client" }, { countWin: false });
    return id;
  };

  it("sends once when two runs overlap", async () => {
    await due("overlap@example.com");
    const out = fakeProviders();
    await Promise.all([nurture.dispatchDue(new Date(), cfg), nurture.dispatchDue(new Date(), cfg), nurture.dispatchDue(new Date(), cfg)]);
    expect(out.filter((m) => m.to === "overlap@example.com")).toHaveLength(1);
  });

  it("retries temporary failures, gives up on permanent ones, and stores no phone or email", async () => {
    const id = await due("retry@example.com");
    fakeProviders(() => Response.json({ name: "rate_limit_exceeded", message: "retry@example.com is busy" }, { status: 429 }));
    await nurture.dispatchDue(new Date(), cfg);
    const read = async () => (await query<{ status: string; detail: string; attempts: number }>("select status, detail, attempts from messages where lead_id = $1", [id]))[0];
    expect(await read()).toEqual({ status: "pending", detail: "Resend 429 (rate_limit_exceeded)", attempts: 1 });
    const out = fakeProviders();
    await nurture.dispatchDue(new Date(Date.now() + 86400_000), cfg);
    expect(out.some((m) => m.to === "retry@example.com")).toBe(true);
    expect((await read()).status).toBe("sent");

    const bad = await due("bad@example.com");
    fakeProviders(() => Response.json({ name: "validation_error" }, { status: 422 }));
    await nurture.dispatchDue(new Date(), cfg);
    expect((await query<{ status: string }>("select status from messages where lead_id = $1", [bad]))[0].status).toBe("failed");
  });

  it("retries an owner alert that failed", async () => {
    fakeProviders(() => new Response("down", { status: 503 }));
    await post(forEmail("alert@example.com", {}, { phone: newPhone() }));
    await flush();
    const l = await byEmail("alert@example.com");
    const read = () => query<{ status: string }>("select status from owner_messages where key like $1", [`alert:${l.id}:%`]);
    expect((await read()).map((r) => r.status)).toEqual(["pending", "pending"]);
    const out = fakeProviders();
    await nurture.dispatchDue(new Date(Date.now() + 86400_000), cfg);
    expect(out.filter((m) => m.text.includes(l.id)).map((m) => m.to).sort()).toEqual(["+13305550187", "owner@example.com"]);
    expect((await read()).map((r) => r.status)).toEqual(["sent", "sent"]);
  });
});

describe("won jobs, reviews and the owner report", () => {
  const thisMonth = new Intl.DateTimeFormat("en-CA", { timeZone: cfg.agency.timezone, year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
  const reviews = (id: string) => query<{ channel: string; status: string; send_at: Date }>("select channel, status, send_at from messages where lead_id = $1 and template = 'review_request'", [id]);

  it("asks for one review 72 hours after the owner marks a job won, including phone leads", async () => {
    const { id } = await leads.upsertLead({ source: "manual", firstName: "Phil", email: "phil@example.com", trusted: true });
    const before = Date.now();
    await actions.updateStatusAction(form({ leadId: id, status: "client" }));
    await actions.updateStatusAction(form({ leadId: id, status: "client" }));
    const rows = await reviews(id);
    expect(rows).toHaveLength(1);
    expect(new Date(rows[0].send_at).getTime() - before).toBeGreaterThanOrEqual(72 * 3600_000);
    await nurture.dispatchDue(new Date(Date.now() + 73 * 3600_000), cfg);
    expect((await reviews(id))[0].status).toBe("logged");
  });

  it("undoes a mistaken Won: no review request, nothing in the report", async () => {
    const start = await owner.monthlyNumbers(thisMonth, cfg);
    const { id } = await leads.upsertLead({ source: "manual", firstName: "Oops", email: "oops@example.com", trusted: true });
    await actions.updateStatusAction(form({ leadId: id, status: "client" }));
    expect((await owner.monthlyNumbers(thisMonth, cfg)).won).toBe(start.won + 1);
    await actions.updateStatusAction(form({ leadId: id, status: "closed_lost" }));
    expect((await owner.monthlyNumbers(thisMonth, cfg)).won).toBe(start.won);
    await nurture.dispatchDue(new Date(Date.now() + 80 * 3600_000), cfg);
    expect((await reviews(id))[0].status).toBe("skipped");
  });

  it("doesn't count imported clients, and uses the sold price over the estimate", async () => {
    const start = await owner.monthlyNumbers(thisMonth, cfg);
    await actions.addLeadAction(form({ firstName: "Old", email: "old@example.com", status: "client" })).catch(() => {}); // redirect() throws
    const old = await byEmail("old@example.com");
    expect(old.status).toBe("client");
    await actions.updateStatusAction(form({ leadId: old.id, status: "client" })); // pressing Save changes nothing

    await post(forEmail("sold@example.com", {}, { phone: newPhone() }));
    await flush();
    const l = await byEmail("sold@example.com");
    await leads.updateLead(l.id, { status: "client" });
    expect((await owner.monthlyNumbers(thisMonth, cfg)).wonValue).toBe(start.wonValue + 9625);
    await actions.updateDatesAction(form({ leadId: l.id, jobValue: "$9,900" }));
    const n = await owner.monthlyNumbers(thisMonth, cfg);
    expect([n.won, n.wonValue]).toEqual([start.won + 1, start.wonValue + 9900]);
    expect(n.bySource.map((s) => s.source)).toEqual(["estimator"]); // hand-added leads aren't credited to the tools
    expect(owner.monthlyReportText(n, cfg).text).toContain(`Marked "Won": ${n.won} (`);
  });

  it("queues last month's report once, and only if there were leads by then", async () => {
    const nextMonth = new Date(Date.now() + 32 * 86400_000);
    expect(await owner.queueMonthlyReport(new Date(), cfg)).toBe(false);
    expect(await owner.queueMonthlyReport(nextMonth, cfg)).toBe(true);
    expect(await owner.queueMonthlyReport(nextMonth, cfg)).toBe(false);
  });

  it("labels statuses in the trade's own words", () => {
    expect(leads.statusLabel("client", cfg)).toBe("Won");
    expect(leads.statusLabel("booked", cfg)).toBe("Visit requested");
  });
});
