import type { ClientConfigInput } from "../schema";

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
  branding: { primary: "#1e3a5f", primaryDark: "#142a45", accent: "#f28c28" },
  booking: { url: "https://cal.com/demo", mode: "link" },
  estimator: {
    allowedOrigins: ["https://ohio-concrete-estimator.netlify.app", "http://127.0.0.1:8080", "http://localhost:8080"],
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
    templates: {
      estimate_received: {
        subject: "Your {{project}} estimate: {{range}}",
        email:
          "Hi {{firstName}},\n\nThanks for using our estimator. Here's what you saw:\n\n{{project}}: {{range}}\n\nThat's a ballpark. To lock in an exact price, we'll come out, measure and look at the site. It's free and takes about 20 minutes.\n\nReply to this email or call {{phone}} to pick a time.\n\n{{agentName}}\n{{agencyName}}",
        sms: "Hi {{firstName}}, {{agentName}} at {{agencyName}}. Got your {{project}} estimate ({{range}}). Call {{phone}} to set up a free on-site visit and lock in an exact price.",
      },
      checkin: {
        subject: "Still thinking about your {{project}}?",
        email:
          "Hi {{firstName}},\n\nJust checking in on your {{project}}. Spring schedules fill up fast around here, so if you'd like a spot, now's a good time to get on the calendar.\n\nThe on-site visit is free and there's no obligation. Reply here or call {{phone}}.\n\n{{agentName}}\n{{agencyName}}",
      },
      last_call: {
        subject: "Should I close out your estimate?",
        email:
          "Hi {{firstName}},\n\nI haven't heard back, so I'll assume the timing isn't right. No problem.\n\nWhenever you're ready, reply to this email or call {{phone}} and we'll pick up where we left off.\n\n{{agentName}}\n{{agencyName}}",
        sms: "Hi {{firstName}}, {{agentName}} from {{agencyName}}. Last check-in on your {{project}}. Whenever you're ready, call {{phone}}.",
      },
      review_request: {
        subject: "How did we do, {{firstName}}?",
        email:
          "Hi {{firstName}},\n\nThanks again for choosing {{agencyName}}. If you're happy with the work, a quick Google review helps other homeowners find us (and helps a small local business a lot):\n\n{{reviewUrl}}\n\nIf anything isn't right, reply to this email and I'll make it right.\n\n{{agentName}}",
        sms: "Hi {{firstName}}, {{agentName}} from {{agencyName}}. Thanks for choosing us! If you're happy with the work, a quick review would mean a lot: {{reviewUrl}}",
      },
    },
    // The instant auto-reply is sent on its own (estimator.autoReplyTemplate); these follow it.
    newLeadSequence: [
      { template: "checkin", delayHours: 48 },
      { template: "last_call", delayHours: 168 },
    ],
    smsWindow: { startHour: 8, endHour: 20 },
  },
};

export default demoConcrete;
