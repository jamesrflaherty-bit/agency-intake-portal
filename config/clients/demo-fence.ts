import type { ClientConfigInput } from "../schema";
import { contractorSequence, contractorTemplates, demoEstimatorOrigins } from "../shared/contractor-messages";

/** Fictional fence company. Pairs with the fence estimator, which is served from /fence/ on the estimator site. */
const demoFence: ClientConfigInput = {
  slug: "demo-fence",
  features: { insurance: false, estimator: true, septic: false },
  labels: { won: "Won", quoted: "Quote sent", booked: "Visit requested", owner: "Owner" },
  agency: {
    name: "Split Oak Fence (Demo)",
    tagline: "Wood, vinyl, chain link and aluminum fence in Medina County",
    phone: "(330) 555-0163",
    email: "estimates@example.com",
    address: "Medina, OH",
    licenseLine: "Demo business for illustration only.",
    timezone: "America/New_York",
  },
  agent: { name: "Sam", title: "Owner" },
  branding: { primary: "#37472f", primaryDark: "#263220", accent: "#d08b45" },
  booking: { url: "https://cal.com/demo", mode: "link" },
  estimator: {
    allowedOrigins: demoEstimatorOrigins,
    publicUrl: "https://ohio-concrete-estimator.netlify.app/fence/",
    autoReplyTemplate: "estimate_received",
    projects: ["Privacy fence", "Picket fence", "Chain link fence", "Split rail fence", "Aluminum fence"],
  },
  ownerReport: { monthly: true },
  reviews: { url: "https://example.com/leave-a-review", template: "review_request", delayHours: 72 },
  copy: {
    heroTitle: "What will your new fence cost?",
    heroBody:
      "Tell us the style, the length and how many gates, and see a ballpark price range in about 2 minutes. Then we'll come out and give you an exact quote, free.",
    footerDisclaimer: "Estimates are ballpark ranges, not quotes. Final pricing is confirmed after a free on-site visit.",
    smsConsent: "Yes, text me about my project. Msg & data rates may apply. Reply STOP to opt out. Consent is not a condition of purchase.",
  },
  messaging: {
    agentAlertEmail: "owner@example.com",
    agentAlertSms: "3305550129",
    templates: contractorTemplates,
    newLeadSequence: contractorSequence,
    smsWindow: { startHour: 8, endHour: 20 },
  },
};

export default demoFence;
