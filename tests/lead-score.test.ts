import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";

process.env.PGLITE_DIR = "memory";
process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.CLIENT_SLUG = "jp-flaherty";

const { query } = await import("@/lib/db");
const crm = await import("@/lib/crm");
const leads = await import("@/lib/leads");
const s = await import("@/lib/lead-score");

const NOW = new Date("2026-12-30T15:00:00Z"), TODAY = "2026-12-30", OPEN = [1, 2, 3, 4, 5];
type Facts = Parameters<typeof s.scoreLead>[0];
const who = (o: Partial<Facts> = {}): Facts => ({ status: "new", source: "manual", partnerId: null, createdAt: new Date("2026-12-29T15:00:00Z"), intake: null, intakeSubmittedAt: null, calc: [], reviewDate: null, doNotCall: false, rating: null, ...o });
const annuity = (keyDate: string, amount = 0, handled = false) => ({ kind: "annuity" as const, amount, keyDate, handled });
const score = (o: Partial<Facts>, p: Parameters<typeof s.scoreLead>[1] = [], tries = 0) => s.scoreLead(who(o), p, tries, NOW, TODAY)!;
const old = new Date("2020-01-01T00:00:00Z");

beforeAll(async () => { await query("select 1"); });

describe("score", () => {
  it("puts people in the level you'd expect", () => {
    expect(score({ status: "client", createdAt: old }, [annuity("2027-01-20", 120_000)]).rating).toBe("exceptional");
    expect(score({ status: "client", createdAt: old }, [annuity("2027-04-10", 50_000)]).rating).toBe("great");
    expect(score({ partnerId: "x" }).rating).toBe("good");
    expect(score({ status: "client", createdAt: old }, [{ kind: "term", amount: 100_000, keyDate: null, handled: false }]).rating).toBe("good");
    expect(score({}).rating).toBe("normal");
    expect(score({ source: "intake", intakeSubmittedAt: NOW, intake: { goals: { timeline: "asap", desiredCoverage: 500_000 } } }).rating).toBe("exceptional");
  });

  it("gives reasons that add up, stays within 0 to 100, and skips closed people", () => {
    const top = score({ partnerId: "x", status: "quoted" }, [annuity("2027-01-05", 200_000)]);
    expect(top.score).toBe(100);
    expect(score({ status: "client", createdAt: old }, [annuity("2027-01-20", 120_000)]).reasons.reduce((a, r) => a + r.points, 0)).toBe(75);
    expect(score({ doNotCall: true }, [], 6).score).toBe(0);
    expect(s.scoreLead(who({ status: "closed_lost" }), [], 0, NOW, TODAY)).toBeNull();
  });

  it("lets a date go once it's handled or long past, and online interest fade", () => {
    const c = { status: "client", createdAt: old } as const;
    expect(score(c, [annuity("2027-01-20", 0, true)]).score).toBeLessThan(score(c, [annuity("2027-01-20")]).score);
    expect(score(c, [annuity("2026-01-01")]).score).toBeLessThan(score(c, [annuity("2026-12-01")]).score);
    // One stale date doesn't hide another that's coming up.
    expect(score(c, [annuity("2025-01-01"), annuity("2027-01-20")]).score).toBe(score(c, [annuity("2027-01-20")]).score);
    const asked = (d: string) => score({ source: "intake", createdAt: old, intakeSubmittedAt: new Date(d), intake: { goals: { timeline: "asap" } } }).score;
    expect(asked("2026-06-01")).toBeLessThan(asked("2026-12-28"));
  });

  it("never looks at age, health, income or place", () => {
    const base = { source: "intake", intakeSubmittedAt: NOW } as const;
    const nosy = { contact: { dateOfBirth: "1950-01-01", zip: "44281" }, household: { maritalStatus: "widowed", householdIncome: 900_000 }, health: { answers: { tobacco: "yes" } }, goals: { timeline: "researching" } };
    expect(score({ ...base, intake: nosy })).toEqual(score({ ...base, intake: { goals: { timeline: "researching" } } }));
  });

  it("the agent's own rating wins and the score stays visible", () => {
    expect(score({ rating: "great" })).toMatchObject({ rating: "great", auto: "normal", score: 15 });
  });

  it("sorts best first, closed last", () => {
    const list = [{ score: null, at: 9 }, { score: score({}), at: 1 }, { score: score({ partnerId: "x" }), at: 1 }, { score: score({}), at: 5 }];
    expect([...list].sort(s.byRating).map((x) => [x.score?.score ?? null, x.at])).toEqual([[40, 1], [15, 5], [15, 1], [null, 9]]);
  });

  it("the guide shows the same points the score uses", () => {
    const guide = new Set(s.SCORE_GUIDE.flatMap((g) => g.rows.map(([, n]) => n)));
    for (const r of [score({ partnerId: "x", status: "booked" }), score({ status: "client" }, [annuity("2027-01-20", 120_000)])].flatMap((x) => x.reasons)) expect(guide.has(r.points)).toBe(true);
  });

  it("puts a partner who sends people ahead of one who hasn't heard from you", () => {
    const p = { kind: "Accountant", stage: "to_contact", referrals: 0, phone: "3305550101", contact: "", doNotCall: false };
    expect(s.scorePartner({ ...p, stage: "referring", referrals: 2 })!.rating).toBe("exceptional");
    expect(s.scorePartner(p)!.rating).toBe("good");
    expect(s.scorePartner({ ...p, stage: "not_now" })).toBeNull();
  });
});

describe("calls", () => {
  const add = () => crm.addContact({ firstName: `P${Math.random()}`, phone: "3305550177", source: "manual", status: "new" }).then((r) => r.id);
  const log = (id: string, result: (typeof s.RESULTS)[number], on = "", body = "") => crm.logCall(id, me, { result, body, on }, NOW, TODAY, OPEN);
  let me = "";
  beforeAll(async () => { me = (await query<{ id: string }>("insert into agents (email, name, password_hash) values ('t@example.com','T','x') returning id"))[0].id; });

  it("spreads six tries out, then says to send a letter", async () => {
    const id = await add(), seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      await log(id, i % 2 ? "message" : "no_answer");
      const f = await crm.openFollowUps({ leadId: id });
      expect(f).toHaveLength(1);
      seen.push(`${f[0].due} ${f[0].title}`);
    }
    // Weekends are skipped, because the office is closed.
    expect(seen).toEqual(["2026-12-31 Try again, call 2 of 6", "2027-01-01 Try again, call 3 of 6", "2027-01-04 Try again, call 4 of 6", "2027-01-06 Try again, call 5 of 6", "2027-01-06 Try again, call 6 of 6", "2027-01-06 Send a letter. 6 calls, no answer"]);
    expect((await crm.openTries()).get(id)).toBe(6);
    expect((await leads.getLead(id))!.status).toBe("contacted");
    await log(id, "talked");
    expect((await crm.openTries()).has(id)).toBe(false);
  });

  it("books a meeting that later calls don't erase, and keeps reminders set by hand", async () => {
    const id = await add();
    await crm.addFollowUp({ leadId: id }, "2027-06-01", "Ask about the CD");
    await log(id, "meeting", "2027-01-08", "At the office");
    expect((await leads.getLead(id))!.status).toBe("booked");
    await log(id, "no_answer");
    expect((await crm.openFollowUps({ leadId: id })).map((f) => f.title)).toEqual(["Try again, call 2 of 6", "Meeting", "Ask about the CD"]);
  });

  it("closes someone who says no, and never closes a client", async () => {
    const a = await add();
    await log(a, "not_interested");
    expect((await leads.getLead(a))!.status).toBe("closed_lost");
    expect(await crm.openFollowUps({ leadId: a })).toHaveLength(0);
    const b = await add();
    await leads.updateLead(b, { status: "client" }, { countWin: false });
    await log(b, "not_interested");
    expect((await leads.getLead(b))!.status).toBe("client");
    expect((await crm.openFollowUps({ leadId: b }))[0].due).toBe("2027-12-30");
  });

  it("keeps notes encrypted and counts each person once in the month", async () => {
    const id = await add();
    await log(id, "talked", "", "Wants a rollover");
    await log(id, "talked");
    expect(JSON.stringify(await query("select * from lead_touches"))).not.toContain("rollover");
    expect((await crm.touchesFor(id)).map((t) => t.body)).toContain("Wants a rollover");
    const m = await crm.crmMonth(new Date().toISOString().slice(0, 7), "UTC");
    expect(m).toMatchObject({ called: 5, talked: 5, meetings: 1 });
  });

  it("saves the agent's own rating and clears it", async () => {
    const id = await add();
    await crm.setRating(id, "great");
    expect((await leads.getLead(id))!.rating).toBe("great");
    await crm.setRating(id, null);
    expect((await leads.getLead(id))!.rating).toBeNull();
  });
});
