import type { ClientConfigInput } from "../schema";
import { contractorSequence, contractorTemplates, demoEstimatorOrigins } from "../shared/contractor-messages";

/**
 * Fictional concrete contractor. Pairs with the concrete cost estimator
 * (github.com/jamesrflaherty-bit/-home-user-concrete-estimator): set that
 * estimator's lead.hubEndpoint to https://<this deployment>/api/estimator-lead.
 */
const demoConcrete: ClientConfigInput = {
  slug: "demo-concrete",
  features: { insurance: false, estimator: true, septic: false },
  labels: { won: "Won", quoted: "Quote sent", booked: "Visit requested", owner: "Owner" },
  agency: {
    name: "Summit Ridge Concrete (Demo)",
    tagline: "Driveways, patios & flatwork in Wadsworth and Medina County",
    phone: "(330) 555-0187",
    email: "estimates@example.com",
    address: "Wadsworth, OH",
    licenseLine: "Demo business for illustration only. Licensed & insured.",
    timezone: "America/New_York",
  },
  agent: { name: "Mike", title: "Owner" },
  branding: { primary: "#2b2f33", primaryDark: "#1d2023", accent: "#f2b705" },
  booking: { url: "https://cal.com/demo", mode: "link" },
  estimator: {
    allowedOrigins: demoEstimatorOrigins,
    publicUrl: "https://ohio-concrete-estimator.netlify.app",
    autoReplyTemplate: "estimate_received",
    projects: ["Driveway", "Patio", "Sidewalk / walkway", "Garage floor", "Driveway apron", "Steps"],
  },
  ownerReport: { monthly: true },
  reviews: { url: "https://example.com/leave-a-review", template: "review_request", delayHours: 72 },
  copy: {
    heroTitle: "What will your concrete project cost?",
    heroBody:
      "Answer a few questions about your driveway, patio, sidewalk or steps and see a ballpark price range in about 2 minutes. Then we'll come out and give you an exact quote, free.",
    footerDisclaimer: "Estimates are ballpark ranges, not quotes. Final pricing is confirmed after a free on-site visit.",
    smsConsent: "Yes, text me about my project. Msg & data rates may apply. Reply STOP to opt out. Consent is not a condition of purchase.",
  },
  messaging: {
    agentAlertEmail: "owner@example.com",
    agentAlertSms: "3305550187",
    templates: contractorTemplates,
    newLeadSequence: contractorSequence,
    smsWindow: { startHour: 8, endHour: 20 },
  },
};

export default demoConcrete;
