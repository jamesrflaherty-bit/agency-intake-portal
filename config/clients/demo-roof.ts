import type { ClientConfigInput } from "../schema";
import { contractorSequence, contractorTemplates, demoEstimatorOrigins } from "../shared/contractor-messages";

/** Fictional roofing company. Pairs with the roof estimator, which is served from /roof/ on the estimator site. */
const demoRoof: ClientConfigInput = {
  slug: "demo-roof",
  features: { insurance: false, estimator: true, septic: false },
  labels: { won: "Won", quoted: "Quote sent", booked: "Visit requested", owner: "Owner" },
  agency: {
    name: "North Gable Roofing (Demo)",
    tagline: "Roof replacement in Summit and Medina County",
    phone: "(330) 555-0142",
    email: "estimates@example.com",
    address: "Medina, OH",
    licenseLine: "Demo business for illustration only.",
    timezone: "America/New_York",
  },
  agent: { name: "Chris", title: "Owner" },
  branding: { primary: "#33434d", primaryDark: "#222e36", accent: "#e07b45" },
  booking: { url: "https://cal.com/demo", mode: "link" },
  estimator: {
    allowedOrigins: demoEstimatorOrigins,
    publicUrl: "https://ohio-concrete-estimator.netlify.app/roof/",
    autoReplyTemplate: "estimate_received",
    projects: ["Roof replacement", "Garage roof replacement"],
  },
  ownerReport: { monthly: true },
  reviews: { url: "https://example.com/leave-a-review", template: "review_request", delayHours: 72 },
  copy: {
    heroTitle: "What will your new roof cost?",
    heroBody:
      "Tell us about your house and the shingles you want, and see a ballpark price range in about 2 minutes. Then we'll come out and give you an exact quote, free.",
    footerDisclaimer: "Estimates are ballpark ranges, not quotes. Final pricing is confirmed after a free on-site visit.",
    smsConsent: "Yes, text me about my project. Msg & data rates may apply. Reply STOP to opt out. Consent is not a condition of purchase.",
  },
  messaging: {
    agentAlertEmail: "owner@example.com",
    agentAlertSms: "3305550151",
    templates: contractorTemplates,
    newLeadSequence: contractorSequence,
    smsWindow: { startHour: 8, endHour: 20 },
  },
};

export default demoRoof;
