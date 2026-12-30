import { beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";

process.env.PGLITE_DIR = "memory";
process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.CLIENT_SLUG = "demo-septic";

const pending: Promise<unknown>[] = [];
vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    pending.push(Promise.resolve().then(fn));
  },
}));

const { query } = await import("@/lib/db");
const leads = await import("@/lib/leads");
const nurture = await import("@/lib/notify/nurture");
const { decrypt } = await import("@/lib/crypto");
const signup = await import("@/app/api/septic-signup/route");
const cron = await import("@/app/api/cron/route");
const septic = await import("@/lib/septic");
const owner = await import("@/lib/notify/owner");
const { getConfig } = await import("@/config");
const cfg = getConfig();

beforeAll(async () => {
  await query("select 1");
});

describe("septic dates", () => {
  it("adds months and clamps month ends", () => {
    expect(septic.addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(septic.addMonths("2025-01-31", 1)).toBe("2025-02-28");
    expect(septic.addMonths("2024-06-15", 36)).toBe("2027-06-15");
    expect(septic.addMonths("2024-11-30", 14)).toBe("2026-01-30");
    expect(septic.addDays("2026-12-30", 60)).toBe("2027-02-28");
  });

  it("classifies due states", () => {
    expect(septic.dueState({ nextDueDate: "2026-01-01" }, "2026-02-01")).toBe("overdue");
    expect(septic.dueState({ nextDueDate: "2026-03-01" }, "2026-02-01")).toBe("due_soon");
    expect(septic.dueState({ nextDueDate: "2027-03-01" }, "2026-02-01")).toBe("ok");
  });
});

const joe = { firstName: "Joe", lastName: "Smith", email: "joe@example.com", phone: "3305550111", smsConsentText: "Yes, text me.", address: "400 Lake Rd, Medina", county: "Medina", systemType: "aerobic" as const, lastServiceDate: "2026-01-20" };
const templatesFor = (leadId: string) => query<{ template: string; channel: string }>("select template, channel from messages where lead_id = $1 order by template, channel", [leadId]);

describe("septic systems", () => {
  const now = new Date("2026-12-30T15:00:00Z");
  let joeId = "";
  let annId = "";

  it("uses the permit interval for the system type", async () => {
    const a = await septic.createSignup(joe, now, cfg);
    expect([a.nextDue, a.dueNow]).toEqual(["2027-01-20", true]); // aerobic: 12 months in the demo config
    joeId = a.systemId;
    const b = await septic.createSignup({ firstName: "Ann", email: "ann@example.com", address: "9 Hill St, Wadsworth", county: "Medina", systemType: "tank_leach", lastServiceDate: "2024-01-15" }, now, cfg);
    expect([b.nextDue, b.dueNow]).toEqual(["2027-01-15", true]);
    annId = b.systemId;
    const unknown = await septic.createSignup({ firstName: "Lou", email: "lou@example.com", address: "1 Pine Ave, Seville", county: "Medina", systemType: "not_sure" }, now, cfg);
    expect([unknown.nextDue, unknown.dueNow]).toEqual([null, true]);
  });

  it("treats the same address as one system and doesn't let a repeat change the schedule", async () => {
    const r = await septic.createSignup({ ...joe, address: "400 LAKE RD., Medina", lastServiceDate: "2020-05-01" }, now, cfg);
    expect([r.isDuplicate, r.systemId]).toEqual([true, joeId]);
    expect((await septic.getSystem(joeId))!.nextDueDate).toBe("2027-01-20");
    expect((await leads.listNotes(r.leadId)).map((n) => n.body).join()).toContain("May 1, 2020");
  });

  it("encrypts the address and permit number", async () => {
    await septic.updateSystem(annId, { permitNumber: "MC-2219" });
    const raw = JSON.stringify(await query("select * from septic_systems"));
    for (const secret of ["Lake Rd", "MC-2219"]) expect(raw).not.toContain(secret);
    expect((await septic.getSystem(annId))?.permitNumber).toBe("MC-2219");
  });

  it("reminds once per due date, including long overdue, but not customers who left", async () => {
    // Joe, Ann and Lou just heard about it in their welcome message.
    expect((await septic.scheduleSepticReminders(now, cfg)).reminders).toBe(0);
    const add = (email: string, lastServiceDate?: string) =>
      septic.createSignup({ firstName: "Pat", email, address: `${email} Road 1`, county: "Medina", systemType: "aerobic", lastServiceDate }, now, cfg, { office: true });
    const overdue = await add("overdue@example.com", "2018-05-01");
    const later = await add("later@example.com", "2026-06-01");
    const blank = await add("blank@example.com");
    const gone = await add("gone@example.com", "2025-01-01");
    await leads.updateLead(gone.leadId, { status: "closed_lost" });
    expect((await septic.scheduleSepticReminders(now, cfg)).reminders).toBe(1);
    expect((await septic.scheduleSepticReminders(now, cfg)).reminders).toBe(0);
    expect(await templatesFor(overdue.leadId)).toEqual([{ template: "service_due", channel: "email" }]);
    for (const x of [later, blank, gone]) expect(await templatesFor(x.leadId)).toEqual([]);
    expect((await septic.scheduleSepticReminders(new Date("2027-05-05T15:00:00Z"), cfg)).reminders).toBe(1);
    expect((await templatesFor(later.leadId)).length).toBe(1);
  });

  it("tracks a separate 60-day report deadline for every service", async () => {
    expect(await septic.logService(joeId, "2027-01-15", cfg)).toEqual({ nextDue: "2028-01-15", reportDue: "2027-03-16" });
    expect(await septic.logService(joeId, "2027-02-20", cfg)).toEqual({ nextDue: "2028-02-20", reportDue: "2027-04-21" });
    // An older visit entered late gets its own deadline and doesn't move the schedule back.
    expect((await septic.logService(joeId, "2027-01-20", cfg))!.nextDue).toBe("2028-02-20");
    expect((await septic.getSystem(joeId))!.openReports.map((r) => r.dueDate)).toEqual(["2027-03-16", "2027-03-21", "2027-04-21"]);

    const alerts = async (d: string) => (await septic.scheduleSepticReminders(new Date(`${d}T15:00:00Z`), cfg)).reportAlerts;
    expect(await alerts("2027-03-08")).toBe(1);
    expect(await alerts("2027-03-08")).toBe(0);
    expect(await alerts("2027-03-18")).toBe(2); // first is now late, second is coming up
    for (const r of (await septic.getSystem(joeId))!.openReports) expect(await septic.markReportFiled(r.id)).toBeTruthy();
    expect(await alerts("2027-04-20")).toBe(0);

    const sent = await query<{ subject_enc: string; body_enc: string }>("select subject_enc, body_enc from owner_messages where key like 'septic-report:%'");
    const text = sent.map((m) => decrypt(m.subject_enc) + decrypt(m.body_enc)).join("\n");
    expect(text).toContain("Joe (Medina County)");
    expect(text).not.toMatch(/Smith|Lake Rd/);
  });

  it("sends nothing for a customer closed after the reminder was queued", async () => {
    const r = await septic.createSignup({ ...joe, email: "late@example.com", address: "77 Closing Ct" }, now, cfg, { office: true });
    await septic.scheduleSepticReminders(now, cfg);
    await leads.updateLead(r.leadId, { status: "closed_lost" });
    await nurture.dispatchDue(new Date(Date.now() + 400 * 86400_000), cfg);
    const rows = await query<{ status: string }>("select status from messages where lead_id = $1", [r.leadId]);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((x) => x.status === "skipped")).toBe(true);
  });
});

describe("septic sign-up form", () => {
  const send = async (over: Record<string, unknown> = {}) => {
    const body = { firstName: "Web", lastName: "User", email: "web@example.com", phone: "330-555-0133", smsConsent: true, address: "5 Oak Dr", county: "Medina", systemType: "aerobic", lastServiceDate: "", ...over };
    const res = await signup.POST(new Request("http://hub.test/api/septic-signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
    while (pending.length) await pending.shift();
    return res;
  };

  it("saves the consent wording and sends one welcome, however many times it's submitted", async () => {
    for (let i = 0; i < 3; i++) expect(await (await send()).json()).toEqual({ ok: true, nextDue: "", dueNow: true });
    const l = (await leads.listLeads({ search: "web@example.com" }))[0];
    expect(await septic.systemsForLead(l.id)).toHaveLength(1);
    expect((await templatesFor(l.id)).map((m) => m.template)).toEqual(["septic_welcome_due"]);
    expect((await leads.listConsents(l.id))[0].wording).toBe(cfg.copy.smsConsent);
  });

  it("refuses impossible and future dates without leaving a half-made record", async () => {
    for (const lastServiceDate of ["2025-13-01", "2026-02-31", "0001-01-01", "2999-01-01"]) {
      expect((await send({ email: "nope@example.com", lastServiceDate })).status).toBe(400);
    }
    expect(await leads.listLeads({ search: "nope@" })).toHaveLength(0);
  });
});

describe("daily job", () => {
  it("needs the secret and runs every step", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const call = (auth: string) => cron.GET(new Request("http://hub.test/api/cron", { headers: { authorization: auth } }));
    expect((await call("Bearer wrong!")).status).toBe(401);
    const res = await call("Bearer s3cret");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, failedSteps: [] });
  });

  it("includes septic numbers in the owner report, but not office entries", async () => {
    const month = new Intl.DateTimeFormat("en-CA", { timeZone: cfg.agency.timezone, year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
    const n = await owner.monthlyNumbers(month, cfg);
    expect(n.bySource).toEqual([{ source: "septic_signup", n: 4 }]);
    expect(owner.monthlyReportText(n, cfg).text).toContain("Reminder sign-up: 4");
  });
});
