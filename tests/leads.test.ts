import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";

process.env.PGLITE_DIR = "memory";
process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");

const { query } = await import("@/lib/db");
const leads = await import("@/lib/leads");
const nurture = await import("@/lib/notify/nurture");
const { getConfig } = await import("@/config");

const cfg = getConfig();

beforeAll(async () => {
  await query("select 1");
});

describe("leads", () => {
  it("stores PII encrypted and de-duplicates by email", async () => {
    const a = await leads.upsertLead({
      source: "life_calculator",
      firstName: "Dana",
      email: "Dana@Example.com",
      calc: { calculator: "life", inputs: { annualIncome: 1 }, result: { gap: 5000 }, at: new Date().toISOString() },
    });
    expect(a.isNew).toBe(true);

    const raw = (await query<Record<string, unknown>>("select * from leads where id = $1", [a.id]))[0];
    expect(JSON.stringify(raw)).not.toContain("Dana");
    expect(JSON.stringify(raw).toLowerCase()).not.toContain("example.com");

    const b = await leads.upsertLead({
      source: "intake",
      firstName: "Dana",
      lastName: "Smith",
      email: "dana@example.com ",
      phone: "3305550100",
      smsConsentText: "Yes, text me.",
      interests: ["term_life"],
      intake: { goals: { timeline: "asap" } },
    });
    expect(b).toEqual({ id: a.id, isNew: false, reopened: false });

    const lead = await leads.getLead(a.id);
    expect(lead?.lastName).toBe("Smith");
    expect(lead?.source).toBe("intake");
    expect(lead?.smsConsent).toBe(true);
    expect(lead?.calc).toHaveLength(1);
    expect(lead?.intake).toEqual({ goals: { timeline: "asap" } });
  });

  it("searches decrypted fields and counts statuses", async () => {
    expect((await leads.listLeads({ search: "smith" })).length).toBe(1);
    expect((await leads.listLeads({ search: "nobody" })).length).toBe(0);
    expect((await leads.statusCounts()).new).toBeGreaterThanOrEqual(1);
  });

  it("updates status and dates", async () => {
    const [l] = await leads.listLeads({ search: "smith" });
    await leads.updateLead(l.id, { status: "client", reviewDate: "2027-01-10", policyAnniversary: "2027-03-01" });
    const after = await leads.getLead(l.id);
    expect(after?.status).toBe("client");
    expect(after?.reviewDate).toBe("2027-01-10");
    await leads.updateLead(l.id, { status: "new" });
    expect((await leads.getLead(l.id))?.reviewDate).toBe("2027-01-10"); // untouched
  });

  it("encrypts notes", async () => {
    const [l] = await leads.listLeads({ search: "smith" });
    await query("insert into agents (email, name, password_hash) values ('a@x.com','Al','x')");
    const agent = (await query<{ id: string }>("select id from agents"))[0];
    await leads.addNote(l.id, agent.id, "Prefers mornings");
    expect((await leads.listNotes(l.id))[0].body).toBe("Prefers mornings");
    const raw = await query("select body_enc from notes");
    expect(JSON.stringify(raw)).not.toContain("mornings");
  });
});

describe("follow-up messages", () => {
  it("queues the sequence once, sends what's due and stops when booked", async () => {
    const { id } = await leads.upsertLead({ source: "intake", firstName: "Sam", email: "sam@example.com", phone: "3305550101", smsConsentText: "Yes, text me." });
    const start = new Date("2026-12-01T15:00:00Z"); // 10am Eastern
    await nurture.enqueueNewLeadSequence(id, start, cfg);
    await nurture.enqueueNewLeadSequence(id, start, cfg); // idempotent

    const queued = await query<{ template: string; channel: string }>("select template, channel from messages where lead_id = $1", [id]);
    // welcome (email+sms), checkin (email only), last_call (email+sms)
    expect(queued).toHaveLength(5);

    const first = await nurture.dispatchDue(start, cfg);
    expect(first.logged).toBe(2); // no providers configured -> logged, not sent

    await leads.updateLead(id, { status: "booked" });
    const later = await nurture.dispatchDue(new Date(start.getTime() + 8 * 86400_000), cfg);
    expect(later.skipped).toBe(3);
  });

  it("defers SMS outside the quiet-hours window", async () => {
    const { id } = await leads.upsertLead({ source: "intake", firstName: "Lee", email: "lee@example.com", phone: "3305550102", smsConsentText: "Yes, text me." });
    const night = new Date("2026-12-02T04:00:00Z"); // 11pm Eastern
    await nurture.enqueueNewLeadSequence(id, night, cfg);
    const r = await nurture.dispatchDue(night, cfg);
    expect(r.deferred).toBe(1);
    const sms = await query<{ send_at: Date }>("select send_at from messages where lead_id = $1 and channel = 'sms' and template = 'welcome'", [id]);
    expect(nurture.localHour(new Date(sms[0].send_at), cfg.agency.timezone)).toBe(9);
  });

  it("skips email after unsubscribe", async () => {
    const { id } = await leads.upsertLead({ source: "intake", firstName: "Kim", email: "kim@example.com" });
    await nurture.enqueueNewLeadSequence(id, new Date("2026-12-01T15:00:00Z"), cfg);
    await leads.setOptOut(id, { email: true });
    const pending = await query("select 1 from messages where lead_id = $1 and status = 'pending'", [id]);
    expect(pending).toHaveLength(0);
  });

  it("queues annual review reminders inside the window, once per year", async () => {
    const { id } = await leads.upsertLead({ source: "manual", firstName: "Pat", email: "pat@example.com" });
    await leads.updateLead(id, { status: "client", reviewDate: "2020-12-20" });
    const tooEarly = new Date("2026-11-01T12:00:00Z");
    const inWindow = new Date("2026-12-10T12:00:00Z");
    await nurture.scheduleAnniversaryReminders(tooEarly, cfg);
    expect(await query("select 1 from messages where lead_id = $1", [id])).toHaveLength(0);
    await nurture.scheduleAnniversaryReminders(inWindow, cfg);
    await nurture.scheduleAnniversaryReminders(inWindow, cfg);
    const rows = await query<{ dedupe_key: string }>("select dedupe_key from messages where lead_id = $1", [id]);
    expect(rows.map((r) => r.dedupe_key)).toEqual([`${id}:annual_review:2026:email`]);
  });

  it("computes next occurrence, including Feb 29", () => {
    expect(nurture.nextOccurrence("2020-02-29", new Date("2027-01-15T00:00:00Z")).toISOString().slice(0, 10)).toBe("2027-02-28");
    expect(nurture.nextOccurrence("2020-01-10", new Date("2026-12-01T00:00:00Z")).toISOString().slice(0, 10)).toBe("2027-01-10");
  });

  it("renders template placeholders", () => {
    expect(nurture.render("Hi {{firstName}} from {{ agencyName }}{{missing}}", { firstName: "A", agencyName: "B" })).toBe("Hi A from B");
  });
});
