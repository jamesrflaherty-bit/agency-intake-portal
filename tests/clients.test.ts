import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";

process.env.PGLITE_DIR = "memory";
process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.CLIENT_SLUG = "demo-concrete";

const { allClientConfigs } = await import("@/config");
const { clientConfigSchema } = await import("@/config/schema");
const { contrast, readableOn, textOn } = await import("@/lib/color");
const { parseLifePrefill } = await import("@/lib/calc/prefill");
const { callQueue, leadAsk, waitingSince, waitTime } = await import("@/lib/call-queue");
const leads = await import("@/lib/leads");
type Lead = import("@/lib/leads").Lead;

describe("client configs", () => {
  const all = allClientConfigs().map((c) => clientConfigSchema.parse(c));

  it("has every demo", () => {
    expect(all.map((c) => c.slug).sort()).toEqual(["demo-agency", "demo-concrete", "demo-fence", "demo-roof", "demo-septic", "jp-flaherty"]);
  });

  it("points each estimator at its own folder on an allowed origin", () => {
    const base = "https://ohio-concrete-estimator.netlify.app";
    const urls = Object.fromEntries(all.filter((c) => c.features.estimator).map((c) => [c.slug, c.estimator!.publicUrl]));
    expect(urls).toEqual({ "demo-concrete": base, "demo-fence": `${base}/fence/`, "demo-roof": `${base}/roof/`, "demo-septic": `${base}/septic/` });
    for (const c of all.filter((x) => x.features.estimator)) expect(c.estimator!.allowedOrigins).toContain(new URL(c.estimator!.publicUrl!).origin);
  });

  it("gives contractors the shared messages without another trade's wording", () => {
    for (const slug of ["demo-fence", "demo-roof"]) {
      const c = all.find((x) => x.slug === slug)!;
      expect(JSON.stringify(c).toLowerCase()).not.toMatch(/driveway|concrete(?!-estimator)|patio/);
      expect(c.messaging.newLeadSequence.map((s) => s.template)).toEqual(["checkin", "last_call"]);
    }
  });
});

describe("brand colour contrast", () => {
  it("keeps text readable on any brand colour", () => {
    const steps = ["00", "1f", "3d", "5c", "7a", "99", "b8", "d6", "ff"];
    let worstFill = 21;
    let worstLink = 21;
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const hex = `#${r}${g}${b}`;
      worstFill = Math.min(worstFill, contrast(textOn(hex), hex));
      worstLink = Math.min(worstLink, contrast(readableOn(hex, "#e9ecea"), "#e9ecea"));
    }
    expect(worstFill).toBeGreaterThanOrEqual(4.5);
    expect(worstLink).toBeGreaterThanOrEqual(4.5);
  });

  it("leaves a colour alone when it already reads well", () => {
    expect(readableOn("#1F4E79", "#ffffff")).toBe("#1f4e79");
  });
});

describe("home page numbers carried to the calculator", () => {
  it("keeps good numbers and drops anything else", () => {
    expect(parseLifePrefill('{"annualIncome":70000,"children":-1,"mortgageBalance":"9","existingCoverage":0,"other":5}')).toEqual({ annualIncome: 70000, existingCoverage: 0 });
    expect(parseLifePrefill("not json")).toEqual({});
    expect(parseLifePrefill("null")).toEqual({});
    expect(parseLifePrefill(null)).toEqual({});
  });
});

const T = Date.parse("2026-12-30T15:00:00Z");
const hoursAgo = (h: number) => new Date(T - h * 3600_000);
const lead = (id: string, over: Partial<Lead> = {}): Lead => ({
  id, createdAt: hoursAgo(1), updatedAt: hoursAgo(0), source: "estimator", status: "new", firstName: id, lastName: "", email: "", phone: "",
  smsConsent: false, smsConsentAt: null, emailOptOut: false, smsOptOut: false, interests: [], calc: [], intake: null, intakeSubmittedAt: null,
  reviewDate: null, policyAnniversary: null, unsubscribeToken: "", estimates: [], estimateValue: null, wonAt: null, jobValue: null, address: "", doNotCall: false, partnerId: null, rating: null, ...over,
});
const est = (kind: "estimate" | "visit", h: number) => ({ kind, ref: "A", project: "Privacy fence", low: 5000, high: 7000, summary: "", at: hoursAgo(h).toISOString() });

describe("who to call first", () => {
  it("puts visit requests first, then the longest wait, and skips anyone already handled", () => {
    const q = callQueue([
      lead("fresh"),
      lead("old", { createdAt: hoursAgo(50) }),
      lead("visit", { status: "booked", estimates: [est("visit", 2)] }),
      lead("called", { status: "contacted", createdAt: hoursAgo(90) }),
      lead("by-hand", { source: "manual" }),
      lead("booked-call", { status: "booked" }),
    ]);
    expect(q.map((l) => l.id)).toEqual(["visit", "old", "fresh"]);
  });

  it("only queues a reminder sign-up when their service is due", () => {
    const signup = lead("s", { source: "septic_signup" });
    expect(callQueue([signup])).toHaveLength(0);
    expect(callQueue([signup], new Set(["s"]))).toHaveLength(1);
    expect(callQueue([lead("s", { source: "septic_signup", estimates: [est("estimate", 1)] })])).toHaveLength(1);
  });

  it("restarts the clock when a past lead comes back", () => {
    expect(waitingSince(lead("x", { createdAt: hoursAgo(900), estimates: [est("estimate", 3)] }))).toEqual(hoursAgo(3));
  });

  it("words the wait", () => {
    const at = (min: number) => waitTime(new Date(T - min * 60_000), new Date(T));
    expect(at(0)).toEqual({ amount: "Now", unit: "", level: "fresh" });
    expect(at(59)).toEqual({ amount: "59", unit: "min", level: "fresh" });
    expect(at(60)).toEqual({ amount: "1", unit: "hr", level: "today" });
    expect(at(1440)).toEqual({ amount: "1", unit: "day", level: "late" });
    expect(at(4400)).toEqual({ amount: "3", unit: "days", level: "late" });
  });

  it("says what they asked for", () => {
    expect(leadAsk(lead("x", { estimates: [est("visit", 1)] }))).toEqual({ what: "Privacy fence", value: "$5,000–$7,000", visit: true });
  });
});

describe("pipeline totals", () => {
  it("counts every stage and prefers the sold price once a job is won", async () => {
    const add = async (n: string, low: number, high: number) =>
      (await leads.upsertLead({ source: "estimator", firstName: n, email: `${n}@example.com`, estimate: { ...est("estimate", 1), low, high } })).id;
    await add("a", 1000, 3000);
    await add("b", 3000, 5000);
    const sold = await add("c", 5000, 7000);
    await leads.updateLead(sold, { status: "client", jobValue: 6500 });
    const unsold = await add("d", 100, 300);
    await leads.updateLead(unsold, { status: "client" });
    const t = await leads.stageTotals();
    expect(t.new).toEqual({ n: 2, value: 6000 });
    expect(t.client).toEqual({ n: 2, value: 6700 });
    expect(t.quoted).toEqual({ n: 0, value: 0 });
  });
});
