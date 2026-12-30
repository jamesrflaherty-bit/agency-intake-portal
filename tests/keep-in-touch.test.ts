import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";

process.env.PGLITE_DIR = "memory";
process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.CLIENT_SLUG = "jp-flaherty";

const { query } = await import("@/lib/db");
const crm = await import("@/lib/crm");
const leads = await import("@/lib/leads");
const s = await import("@/lib/lead-score");

const NOW = new Date(), TODAY = NOW.toISOString().slice(0, 10), OPEN = [1, 2, 3, 4, 5];
let agent = "", n = 0;
const add = async (o: Partial<Parameters<typeof crm.addContact>[0]> = {}) => (await crm.addContact({ firstName: `P${++n}`, phone: `33055501${String(n).padStart(2, "0")}`, source: "import", status: "client", ...o })).id;
const quiet = async () => {
  const all = await leads.listLeads(), held = await crm.policyFacts();
  return crm.quietClients(all, held, crm.scoreAll(all, held, await crm.openTries(), NOW, TODAY), NOW, TODAY);
};
const ids = async () => (await quiet()).map((q) => q.lead.id);
const call = (id: string, result: "talked" | "no_answer") => crm.logCall(id, agent, { result, body: "", on: "" }, new Date(), TODAY, OPEN);

beforeAll(async () => {
  agent = (await query<{ id: string }>("insert into agents (email, name, password_hash) values ('a@example.com','A','x') returning id"))[0].id;
});

describe("clients who haven't heard from you", () => {
  it("waits as long as the level calls for", () => {
    const ago = (d: number) => new Date(NOW.getTime() - d * 86400_000);
    expect(s.isQuiet("normal", null, NOW)).toBe(true);
    expect([s.isQuiet("exceptional", ago(29), NOW), s.isQuiet("exceptional", ago(30), NOW)]).toEqual([false, true]);
    expect([s.isQuiet("normal", ago(364), NOW), s.isQuiet("normal", ago(365), NOW)]).toEqual([false, true]);
  });

  it("lists an imported client until there's a call or a reminder, and nobody who isn't a client", async () => {
    const a = await add(), b = await add(), lead = await add({ status: "new", source: "manual" }), typed = await add({ source: "manual" });
    expect(new Set(await ids())).toEqual(new Set([a, b]));
    await call(a, "talked");
    await crm.addFollowUp({ leadId: b }, TODAY, "Check in");
    expect(await ids()).toEqual([]);
    // The reminder is done, so they've just been in touch. Half a year later they're back, longest wait first.
    await query("update follow_ups set done_at = now()");
    expect(await ids()).toEqual([]);
    await query("update follow_ups set done_at = now() - interval '400 days'");
    await query("update lead_touches set at = now() - interval '500 days'");
    expect(await ids()).toEqual([b, a]);
    expect(await ids()).not.toContain(lead);
    expect(await ids()).not.toContain(typed);
  });

  it("leaves out someone whose date is already on the calling list", async () => {
    const c = await add();
    expect(await ids()).toContain(c);
    await crm.addPolicy(c, { kind: "annuity", carrier: "", amount: 50_000, issueDate: "", keyDate: TODAY });
    expect(await ids()).not.toContain(c);
  });
});

describe("asking for referrals", () => {
  it("reminds once, on an open day, and goes away if it was a mistake", async () => {
    const c = await add({ status: "quoted", source: "manual" });
    const mine = async () => (await crm.openFollowUps({ leadId: c })).filter((f) => f.why === "referral");
    // A Saturday two weeks out moves to Monday.
    await crm.remindToAskForReferrals(c, "2027-01-02", OPEN);
    await crm.remindToAskForReferrals(c, "2027-01-02", OPEN);
    expect((await mine()).map((f) => f.due)).toEqual(["2027-01-18"]);
    await crm.dropReferralReminder(c);
    expect(await mine()).toEqual([]);
    await crm.remindToAskForReferrals(c, TODAY, OPEN);
    // A call before it's due leaves it in place.
    await call(c, "talked");
    expect(await mine()).toHaveLength(1);
    await crm.finishFollowUp((await mine())[0].id);
    await crm.remindToAskForReferrals(c, TODAY, OPEN);
    expect(await mine()).toEqual([]);
  });
});

describe("checking the scores", () => {
  it("counts each person once, at the level of their first call, and skips existing clients", async () => {
    await query("delete from lead_touches");
    const a = await add({ status: "new", source: "manual" }), b = await add({ status: "new", source: "manual" }), c = await add();
    for (const x of [a, a, b, c]) await call(x, "no_answer");
    await leads.updateLead(a, { status: "client" });
    await call(a, "talked");
    const r = await crm.levelResults();
    expect(r.reduce((t, x) => t + x.called, 0)).toBe(2);
    expect(r.reduce((t, x) => t + x.won, 0)).toBe(1);
  });

  it("only draws a conclusion when there's enough to go on", () => {
    const r = (rating: "exceptional" | "great" | "good" | "normal", called: number, won: number) => ({ rating, called, won });
    expect(s.checkScores([])).toContain("Too early to tell");
    expect(s.checkScores([r("great", 40, 4)])).toContain("40 and 4");
    expect(s.checkScores([r("great", 40, 10), r("good", 2, 2)])).toContain("nothing to compare");
    expect(s.checkScores([r("great", 20, 8), r("good", 20, 3)])).toContain("points are working");
    expect(s.checkScores([r("great", 20, 2), r("good", 20, 8)])).toContain("Good leads are becoming clients more often than great");
    expect(s.checkScores([r("great", 20, 4), r("good", 20, 4)])).toContain("about as often");
  });
});
