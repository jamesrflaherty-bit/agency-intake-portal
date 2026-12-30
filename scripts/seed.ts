/** Adds a handful of fictional leads so the dashboard has something to show in a demo. */
import { upsertLead, updateLead } from "@/lib/leads";
import { enqueueNewLeadSequence } from "@/lib/notify/nurture";
import { calculateLifeNeed } from "@/lib/calc/life";

const life = { annualIncome: 72000, incomeYears: 10, mortgageBalance: 185000, otherDebts: 18000, children: 2, educationPerChild: 60000, finalExpenses: 15000, existingCoverage: 100000, savings: 20000 };

const a = await upsertLead({
  source: "life_calculator",
  firstName: "Taylor",
  email: "taylor.demo@example.com",
  calc: { calculator: "life", inputs: life, result: calculateLifeNeed(life) as unknown as Record<string, unknown>, at: new Date().toISOString() },
});
await enqueueNewLeadSequence(a.id, new Date(), undefined, { skipImmediateEmail: true });

const b = await upsertLead({
  source: "intake",
  firstName: "Morgan",
  lastName: "Reyes",
  email: "morgan.demo@example.com",
  phone: "3305550177",
  smsConsentText: "Demo consent wording",
  interests: ["term_life"],
  intake: {
    contact: { dateOfBirth: "1988-04-12", state: "OH", zip: "44281", contactPreference: "text" },
    household: { maritalStatus: "married", spouseName: "Alex Reyes", spouseDateOfBirth: "1989-09-02", dependents: [{ firstName: "Sam", age: 6 }, { firstName: "Riley", age: 3 }], householdIncome: 118000, occupation: "Nurse" },
    goals: { interests: ["term_life"], desiredCoverage: 750000, monthlyBudget: 60, timeline: "1_3_months", notes: "Just bought a house in Medina." },
    existingCoverage: { policies: [{ type: "group_life", carrier: "Employer plan", faceAmount: 50000, throughEmployer: true }] },
    beneficiaries: { beneficiaries: [{ name: "Alex Reyes", relationship: "Spouse", percent: 100 }] },
    health: { answers: { tobacco: "no", prescriptions: "no", major_conditions: "no", hospitalized: "no", dui: "no", overall_health: "Good" }, heightFeet: 5, heightInches: 7, weightLbs: 150 },
    consents: { at: new Date().toISOString(), accepted: [{ id: "not_application", text: "Demo consent" }], sms: { text: "Demo SMS consent" } },
  },
});
await enqueueNewLeadSequence(b.id);

const c = await upsertLead({ source: "manual", firstName: "Chris", lastName: "Patel", email: "chris.demo@example.com", phone: "3305550188" });
await updateLead(c.id, { status: "client", reviewDate: "2025-12-15", policyAnniversary: "2024-02-01" });

console.log("Seeded 3 demo leads.");
process.exit(0);
