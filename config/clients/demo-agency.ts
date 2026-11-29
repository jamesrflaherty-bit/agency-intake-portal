import type { ClientConfigInput } from "../schema";

/**
 * Fictional demo agency used for sales demos and local development.
 * Copy a file like this one per client, then set CLIENT_SLUG to its slug.
 */
const demoAgency: ClientConfigInput = {
  slug: "demo-agency",
  agency: {
    name: "Lakeshore Family Insurance",
    tagline: "Independent life, annuity & retirement planning",
    phone: "(330) 555-0142",
    email: "hello@example.com",
    address: "123 Main St, Wadsworth, OH 44281",
    licenseLine: "Demo agency. Not a real insurance producer.",
    defaultState: "OH",
    timezone: "America/New_York",
  },
  agent: { name: "Jordan", title: "Independent Agent" },
  branding: { primary: "#1f4e79", primaryDark: "#163a5a", accent: "#e8a33d" },
  booking: { url: "https://cal.com/demo", mode: "link" },
  products: [
    { id: "term_life", label: "Term life insurance" },
    { id: "whole_life", label: "Whole / permanent life" },
    { id: "final_expense", label: "Final expense" },
    { id: "annuity", label: "Annuities" },
    { id: "retirement", label: "Retirement income planning" },
    { id: "not_sure", label: "Not sure yet" },
  ],
  calculators: {
    life: { enabled: true, defaultIncomeYears: 10, educationPerChild: 60000, finalExpenses: 15000 },
    retirement: { enabled: true, expectedReturn: 0.05, inflation: 0.03, lifeExpectancy: 90 },
  },
  intake: {
    intro:
      "This takes about 5 minutes. It helps us come to your call prepared, so we can spend the time on your options instead of paperwork. We never ask for your Social Security number online.",
    askHeightWeight: true,
    healthQuestions: [
      { id: "tobacco", label: "Have you used tobacco or nicotine (including vaping) in the last 12 months?", type: "yesno" },
      { id: "prescriptions", label: "Do you currently take any prescription medications?", type: "yesno", detailsIfYes: true },
      { id: "major_conditions", label: "Have you ever been diagnosed with heart disease, stroke, cancer, or diabetes?", type: "yesno", detailsIfYes: true },
      { id: "hospitalized", label: "Have you been hospitalized in the last 5 years?", type: "yesno", detailsIfYes: true },
      { id: "dui", label: "Any DUI or license suspension in the last 5 years?", type: "yesno" },
      {
        id: "overall_health",
        label: "How would you describe your overall health?",
        type: "select",
        options: ["Excellent", "Good", "Fair", "Poor"],
      },
    ],
    consents: [
      {
        id: "not_application",
        label:
          "I understand this is not an application for insurance, does not bind coverage, and that an agent will contact me to discuss options.",
      },
      {
        id: "contact",
        label: "Lakeshore Family Insurance may contact me by phone or email about my request.",
      },
    ],
    thankYou: "Thanks! We've got your information. Pick a time below and we'll walk through your options together.",
  },
  copy: {
    heroTitle: "Know your number before you talk to anyone.",
    heroBody:
      "Use our free calculators to see roughly how much life insurance your family would need, or whether your retirement savings will cover the income you want. No sales pitch, no obligation.",
    calculatorDisclaimer:
      "This calculator is for illustration and education only. It is not a quote, an offer of coverage, or financial, tax, or legal advice. Actual needs, premiums and eligibility depend on underwriting and your full situation.",
    footerDisclaimer:
      "Information on this site is general and educational. Coverage is subject to the terms, conditions and underwriting of the issuing insurance company. Not all products are available in all states.",
    smsConsent:
      "Yes, text me about my request. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. Consent is not a condition of purchase.",
  },
  messaging: {
    agentAlertEmail: "agent@example.com",
    templates: {
      welcome: {
        subject: "Got it, {{firstName}}. Here's what happens next",
        email:
          "Hi {{firstName}},\n\nThanks for reaching out to {{agencyName}}. I'm {{agentName}}, and I'll be the one helping you.\n\nIf you haven't picked a time to talk yet, you can grab one here: {{bookingUrl}}\n\nOr just reply to this email or call {{phone}}.\n\nTalk soon,\n{{agentName}}",
        sms: "Hi {{firstName}}, it's {{agentName}} at {{agencyName}}. Thanks for reaching out! Grab a time to talk here: {{bookingUrl}}",
      },
      checkin: {
        subject: "Quick question, {{firstName}}",
        email:
          "Hi {{firstName}},\n\nJust checking in. Did you have any questions about your results? A 15-minute call is usually all it takes to see what fits your budget.\n\nPick a time: {{bookingUrl}}\n\n{{agentName}}\n{{agencyName}} · {{phone}}",
      },
      last_call: {
        subject: "Should I close your file?",
        email:
          "Hi {{firstName}},\n\nI haven't heard back, so I'll assume now isn't the right time. No problem at all.\n\nIf anything changes, you can book a time here whenever you're ready: {{bookingUrl}}\n\n{{agentName}}\n{{agencyName}}",
        sms: "Hi {{firstName}}, {{agentName}} from {{agencyName}}. Last check-in from me. Whenever you're ready: {{bookingUrl}}",
      },
      annual_review: {
        subject: "Time for your annual coverage review",
        email:
          "Hi {{firstName}},\n\nIt's been about a year, which makes it a good time for a quick review. Life changes (a new home, a new baby, a job change) can change what you need.\n\nBook 15 minutes here: {{bookingUrl}}\n\n{{agentName}}\n{{agencyName}} · {{phone}}",
        sms: "Hi {{firstName}}, {{agentName}} from {{agencyName}}. It's time for your annual coverage review. Book here: {{bookingUrl}}",
      },
      policy_anniversary: {
        subject: "Your policy anniversary is coming up",
        email:
          "Hi {{firstName}},\n\nYour policy anniversary is coming up soon. If anything in your life has changed, let's make sure your coverage still fits.\n\nBook a quick call: {{bookingUrl}} or call {{phone}}.\n\n{{agentName}}\n{{agencyName}}",
      },
    },
    newLeadSequence: [
      { template: "welcome", delayHours: 0 },
      { template: "checkin", delayHours: 48 },
      { template: "last_call", delayHours: 168 },
    ],
    annualReview: { template: "annual_review", daysBefore: 14 },
    policyAnniversary: { template: "policy_anniversary", daysBefore: 30 },
    smsWindow: { startHour: 9, endHour: 20 },
  },
};

export default demoAgency;
