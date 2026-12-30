import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";

process.env.PGLITE_DIR = "memory";
process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.CLIENT_SLUG = "jp-flaherty";

const { query } = await import("@/lib/db");
const leads = await import("@/lib/leads");
const crm = await import("@/lib/crm");
const rules = await import("@/lib/crm-rules");
const nurture = await import("@/lib/notify/nurture");
const { getConfig } = await import("@/config");

beforeAll(async () => { await query("select 1"); });

const LIST = [
  "Client Name,Phone,E-mail,SSN,Policy Type,Carrier,Face Amount,Issue Date,Maturity Date",
  '"Example, Pat",(330) 555-0101,,123-45-6789,MYGA,Sample Life,"$50,000",3/9/22,3/9/2027',
  "Lee Sample,1-330-555-0102,LEE@example.com,,20 Year Term,Sample Life,250000,2010-01-15,1/15/2030",
  "Bad Date,3305550103,,,Annuity,,100,,2/30/2027",
  "No Reach,,,,,,,,",
  "Sam 123-45-6789,3305550104,,,,,,,",
].join("\r\n");

describe("client list import", () => {
  it("reads messy spreadsheets and refuses what it can't use", () => {
    const p = rules.planImport(LIST);
    expect(p.ignored).toEqual(["SSN"]);
    expect(p.rows.map((r) => [r.firstName, r.lastName, r.phone, r.kind, r.amount, r.keyDate])).toEqual([
      ["Pat", "Example", "3305550101", "annuity", 50000, "2027-03-09"],
      ["Lee", "Sample", "3305550102", "term", 250000, "2030-01-15"],
    ]);
    expect(p.problems.map((x) => x.line)).toEqual([4, 5, 6]);
  });

  it("sends only the columns that get saved, and they read back the same", () => {
    const { rows } = rules.planImport(LIST);
    const parts = rules.importChunks(rows);
    expect(parts.join()).not.toContain("6789");
    expect(rules.planImport(parts[0]).rows).toEqual(rows);
    expect(rules.importChunks(Array.from({ length: 250 }, () => rows[0]))).toHaveLength(3);
  });

  it("reads tabs, quotes and a heading problem", () => {
    expect(rules.parseCsv('a\tb\n"x ""y"""\t2')).toEqual([["a", "b"], ['x "y"', "2"]]);
    expect(rules.planImport("foo,bar\n1,2").problems[0].line).toBe(1);
    expect(rules.planImport("")).toEqual({ rows: [], problems: [], ignored: [] });
  });

  it("saves encrypted, and running it twice adds nothing", async () => {
    const { rows } = rules.planImport(LIST);
    expect(await crm.importClients(rows)).toEqual({ added: 2, matched: 0, policies: 2 });
    expect(await crm.importClients(rows)).toEqual({ added: 0, matched: 2, policies: 0 });
    const raw = JSON.stringify([await query("select * from leads"), await query("select * from policies")]);
    for (const secret of ["Pat", "3305550101", "Sample Life"]) expect(raw).not.toContain(secret);
    const pat = (await leads.listLeads({ search: "example, pat".split(", ")[1] }))[0];
    expect([pat.status, pat.source, pat.email]).toEqual(["client", "import", ""]);
    // Existing clients aren't reported as won this month, and get no welcome message.
    expect(await query("select 1 from wins")).toHaveLength(0);
    expect(await query("select 1 from messages")).toHaveLength(0);
  });
});

describe("contacts", () => {
  it("keeps a couple with one phone as two people, and fills in a missing email", async () => {
    const a = await crm.addContact({ firstName: "Ann", phone: "3305550110", source: "manual", status: "new" });
    const b = await crm.addContact({ firstName: "Bob", phone: "3305550110", source: "manual", status: "new" });
    expect(a.id).not.toBe(b.id);
    const again = await crm.addContact({ firstName: "ann", phone: "3305550110", email: "ann@example.com", source: "manual", status: "client" });
    expect(again).toEqual({ id: a.id, isNew: false });
    const ann = (await leads.getLead(a.id))!;
    expect([ann.email, ann.status]).toEqual(["ann@example.com", "new"]);
    expect((await leads.upsertLead({ source: "intake", firstName: "Ann", email: "ann@example.com" })).id).toBe(a.id);
  });

  it("never emails someone without an address", async () => {
    const { id } = await crm.addContact({ firstName: "Nomail", phone: "3305550111", source: "manual", status: "client" });
    await leads.updateLead(id, { reviewDate: new Date().toISOString().slice(0, 10) }, { countWin: false });
    await nurture.scheduleAnniversaryReminders(new Date(), getConfig());
    await nurture.dispatchDue(new Date(Date.now() + 1000), getConfig());
    const m = await query<{ status: string; detail: string }>("select status, detail from messages where lead_id = $1", [id]);
    expect(m).toEqual([{ status: "skipped", detail: "no email address" }]);
  });
});

describe("coming up", () => {
  it("lists an annuity four months out and a term policy a year out, until they're handled", async () => {
    const find = async (day: string) => (await crm.comingUp(day)).now.map((o) => o.lead.firstName);
    expect(await find("2026-11-08")).toEqual([]);
    expect(await find("2026-11-09")).toEqual(["Pat"]);
    expect(await find("2029-01-15")).toEqual(["Pat", "Lee"]);
    const o = (await crm.comingUp("2027-03-10")).now[0];
    expect(rules.keyDateText(o.policy, "2027-03-10")).toBe("Guarantee ended 1 day ago");
    await crm.setPolicyHandled(o.policy.id, true);
    expect(await find("2027-03-10")).toEqual([]);
    await crm.setPolicyHandled(o.policy.id, false);
    await leads.updateLead(o.lead.id, { status: "closed_lost" });
    expect(await find("2027-03-10")).toEqual([]);
  });
});

describe("partners and follow-ups", () => {
  it("adds a list once, logs a visit and sets the next one", async () => {
    const rows = rules.planPartners('name,type,city,phone,website,why\n"Smith & Co, CPAs",CPA,Wadsworth,(330) 555-0120,https://example.com,Taxes\nBad Link,Attorney,Medina,,javascript:alert(1),\n');
    expect(rows[1].website).toBe("");
    expect(await crm.addPartners(rows)).toBe(2);
    expect(await crm.addPartners(rules.planPartners("Business,Phone\nSmith and Co CPA,330 555 0120"))).toBe(0);
    const p = (await crm.listPartners()).find((x) => x.name.startsWith("Smith"))!;
    const agent = (await query<{ id: string }>("insert into agents (email, name, password_hash) values ('a@example.com','A','x') returning id"))[0].id;
    await crm.logTouch(p.id, agent, { how: "visit", body: "Met Dana", stage: "met", contact: "Dana", next: "2027-01-05" });
    await crm.logTouch(p.id, agent, { how: "call", body: "", stage: "referring", contact: "Dana", next: "2027-02-05" });
    const open = await crm.openFollowUps();
    expect(open.map((f) => [f.who, f.due, f.phone])).toEqual([["Smith & Co, CPAs", "2027-02-05", "3305550120"]]);
    await crm.setPartnerDoNotCall(p.id, true);
    expect((await crm.openFollowUps())[0].phone).toBe("");
    const r = await crm.addContact({ firstName: "Ref", phone: "3305550130", source: "referral", status: "new", partnerId: p.id });
    const after = (await crm.listPartners()).find((x) => x.id === p.id)!;
    expect([after.referrals, after.stage, after.contact, after.touches.length]).toEqual([1, "referring", "Dana", 2]);
    expect(JSON.stringify(await query("select * from partner_touches"))).not.toContain("Dana");
    await crm.addFollowUp({ leadId: r.id }, "2027-01-02", "Call back");
    const f = (await crm.openFollowUps({ leadId: r.id }))[0];
    await crm.moveFollowUp(f.id, "2027-01-09");
    expect((await crm.openFollowUps({ leadId: r.id }))[0].due).toBe("2027-01-09");
    await crm.finishFollowUp(f.id);
    expect(await crm.openFollowUps({ leadId: r.id })).toEqual([]);
  });
});

describe("private mode", () => {
  it("shows a signed-out visitor nothing but the sign-in page", async () => {
    const { privateAccess } = await import("@/lib/access");
    expect(getConfig().publicSite).toBe(false);
    for (const p of ["/", "/intake", "/book", "/calculators/life", "/septic", "/agents", "/unsubscribed", "/robots.txt"]) expect(privateAccess(p), p).toBe("sign-in");
    for (const p of ["/api/intake", "/api/calculator-lead", "/api/estimator-lead", "/api/septic-signup", "/api"]) expect(privateAccess(p), p).toBe("closed");
    for (const p of ["/agent", "/agent/login", "/agent/export", "/unsubscribe", "/api/unsubscribe", "/api/cron"]) expect(privateAccess(p), p).toBe("allow");
  });
});

describe("finding leads", () => {
  it("sees what a client doesn't have yet", async () => {
    const { clientGap } = await import("@/lib/crm-rules");
    expect(clientGap([])).toBe("nothing_on_file");
    expect(clientGap(["term", "final_expense"])).toBe("life_no_annuity");
    expect(clientGap(["annuity"])).toBe("annuity_no_life");
    expect(clientGap(["annuity", "permanent"])).toBeNull();
    expect(clientGap(["other"])).toBeNull();
  });

  it("lists clients only, and drops someone once a reminder is set", async () => {
    const { addContact, addFollowUp, addPolicy, clientGaps, finishFollowUp, openFollowUps } = await import("@/lib/crm");
    const { id } = await addContact({ firstName: "Gapwoman", phone: "3305550171", source: "manual", status: "client" });
    const lead = await addContact({ firstName: "Notyet", phone: "3305550172", source: "manual", status: "new" });
    await addPolicy(id, { kind: "term", carrier: "", amount: null, issueDate: "", keyDate: "" });
    const names = async () => Object.fromEntries(Object.entries(await clientGaps()).map(([g, l]) => [g, l.map((x) => x.id)]));
    expect((await names()).life_no_annuity).toContain(id);
    expect(Object.values(await names()).flat()).not.toContain(lead.id);
    await addFollowUp({ leadId: id }, "2030-01-01", "Ask about CDs");
    expect(Object.values(await names()).flat()).not.toContain(id);
    await finishFollowUp((await openFollowUps({ leadId: id }))[0].id);
    expect(Object.values(await names()).flat()).not.toContain(id);
  });
});

describe("logins", () => {
  it("makes the first login once, only when switched on, and never overwrites one", async () => {
    const { query } = await import("@/lib/db");
    const { addAgent, changePassword, createFirstAgent, listAgents, needsFirstLogin } = await import("@/lib/agents");
    await query("delete from agents");
    expect(await needsFirstLogin()).toBe(false);
    expect(await createFirstAgent("a@example.com", "A", "long-enough-pass")).toBe(false);
    process.env.FIRST_LOGIN = "1";
    expect(await needsFirstLogin()).toBe(true);
    const made = await Promise.all(["a", "b", "c"].map((n) => createFirstAgent(`${n}@example.com`, n, "long-enough-pass")));
    expect(made.filter(Boolean)).toHaveLength(1);
    expect(await needsFirstLogin()).toBe(false);
    delete process.env.FIRST_LOGIN;
    const [me] = await listAgents();
    expect(await addAgent(me.email.toUpperCase(), "Someone else", "another-long-pass")).toBe(false);
    expect(await changePassword(me.id, "wrong", "brand-new-password", "")).toBe(false);
    expect(await changePassword(me.id, "long-enough-pass", "brand-new-password", "")).toBe(true);
    expect(await changePassword(me.id, "long-enough-pass", "x".repeat(12), "")).toBe(false);
  });

  it("has one owner, who alone can hand over, reset and remove", async () => {
    const { query } = await import("@/lib/db");
    const { addAgent, createAgent, listAgents, makeOwner, removeAgent, resetPassword } = await import("@/lib/agents");
    const { verifyPassword } = await import("@/lib/crypto");
    await query("delete from agents");
    await createAgent("dad@example.com", "Dad", "long-enough-pass");
    await addAgent("me@example.com", "Me", "long-enough-pass");
    const id = async (n: string) => (await listAgents()).find((a) => a.name === n)!.id;
    const owners = async () => (await listAgents()).filter((a) => a.is_owner).map((a) => a.name);
    const [dad, me] = [await id("Dad"), await id("Me")];
    expect(await owners()).toEqual(["Dad"]);
    for (const r of [makeOwner(me, me), removeAgent(me, dad), resetPassword(me, dad, "stolen-password")]) expect(await r).toBe(false);
    expect(await makeOwner(dad, dad)).toBe(false);
    expect(await makeOwner(dad, crypto.randomUUID())).toBe(false);
    expect(await makeOwner(dad, me)).toBe(true);
    expect(await owners()).toEqual(["Me"]);
    for (const r of [makeOwner(dad, dad), removeAgent(dad, me), resetPassword(dad, me, "stolen-password")]) expect(await r).toBe(false);
    await query("insert into sessions (token_hash, agent_id, expires_at) values ('t', $1, now() + interval '1 day')", [dad]);
    expect(await resetPassword(me, dad, "a-brand-new-pass")).toBe(true);
    expect(await query("select 1 from sessions where agent_id = $1", [dad])).toHaveLength(0);
    expect(verifyPassword("a-brand-new-pass", (await query<{ password_hash: string }>("select password_hash from agents where id = $1", [dad]))[0].password_hash)).toBe(true);
    expect(await removeAgent(me, me)).toBe(false);
    expect(await removeAgent(me, dad)).toBe(true);
    expect(await owners()).toEqual(["Me"]);
  });

  it("makes the earliest login the owner on a database that already has logins", async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const { readFile } = await import("node:fs/promises");
    const pg = new PGlite();
    for (const f of ["001_init", "002_lead_hub", "003_agency_crm"]) await pg.exec(await readFile(`db/migrations/${f}.sql`, "utf8"));
    await pg.exec("insert into agents (email, name, password_hash, created_at) values ('b@x.com','Second','x', now()), ('a@x.com','First','x', now() - interval '1 hour')");
    await pg.exec(await readFile("db/migrations/004_owner.sql", "utf8"));
    expect((await pg.query("select name from agents where is_owner")).rows).toEqual([{ name: "First" }]);
    await pg.close();
  });
});
