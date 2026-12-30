import { afterAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";

// One business with both the septic reminders and the cost estimator turned on.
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
const flush = async () => {
  while (pending.length) await pending.shift();
};

const { query } = await import("@/lib/db");
const leads = await import("@/lib/leads");
const septic = await import("@/lib/septic");
const { callQueue } = await import("@/lib/call-queue");
const estimator = await import("@/app/api/estimator-lead/route");
const signup = await import("@/app/api/septic-signup/route");
afterAll(flush);

let ip = 0;
const headers = (origin: string) => ({ "Content-Type": "application/json", Origin: origin, "x-real-ip": `10.1.0.${++ip}` });
const contact = { firstName: "Lena", email: "lena@example.com", phone: "3305550117" };

describe("septic and estimator together", () => {
  it("keeps one lead for someone who signs up for reminders and then asks for a price", async () => {
    const s = await signup.POST(
      new Request("http://hub.test/api/septic-signup", {
        method: "POST",
        headers: { ...headers("http://hub.test"), Host: "hub.test" },
        body: JSON.stringify({ ...contact, address: "88 Creek Rd, Medina", county: "Medina", systemType: "tank_leach", lastServiceDate: septic.today(new Date(), "America/New_York") }),
      }),
    );
    expect(s.status).toBe(200);
    await flush();
    expect(callQueue(await leads.listLeads({}))).toHaveLength(0); // on schedule, nobody is waiting

    const e = await estimator.POST(
      new Request("http://hub.test/api/estimator-lead", {
        method: "POST",
        headers: headers("https://ohio-concrete-estimator.netlify.app"),
        body: JSON.stringify({
          kind: "estimate",
          contact: { name: "Lena Ortiz", email: contact.email, phone: contact.phone, address: "88 Creek Rd", zip: "44256" },
          smsConsent: false,
          estimate: { ref: "SEP-1", project: "Septic tank pumping", low: 300, high: 450, summary: "1,000 gallon tank", timeline: "This month" },
        }),
      }),
    );
    expect(e.status).toBe(200);
    await flush();

    const all = await leads.listLeads({});
    expect(all).toHaveLength(1);
    expect(all[0].estimates).toHaveLength(1);
    expect(callQueue(all)).toHaveLength(1);
    expect(await septic.systemsForLead(all[0].id)).toHaveLength(1);

    const msgs = await query<{ template: string }>("select * from messages where lead_id = $1 and channel = 'email'", [all[0].id]);
    expect(msgs.map((m) => m.template)).toContain("estimate_received");
  });

  it("knows who was promised a call", () => {
    const now = new Date("2026-12-30T15:00:00Z");
    expect(septic.needsCall({ nextDueDate: null }, now)).toBe(true);
    expect(septic.needsCall({ nextDueDate: "2027-01-20" }, now)).toBe(true);
    expect(septic.needsCall({ nextDueDate: "2027-06-01" }, now)).toBe(false);
  });
});
