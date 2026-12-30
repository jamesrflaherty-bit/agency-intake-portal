import type { ClientConfigInput } from "../schema";
import { demoEstimatorOrigins } from "../shared/contractor-messages";

/**
 * Fictional septic service company. Every service interval below is a PLACEHOLDER:
 * use the intervals on your county's operation permits (they vary by system and county).
 */
const demoSeptic: ClientConfigInput = {
  slug: "demo-septic",
  features: { insurance: false, estimator: true, septic: true },
  labels: { won: "Customer", quoted: "Quoted", booked: "Visit requested", owner: "Owner" },
  agency: {
    name: "Medina Valley Septic (Demo)",
    tagline: "Septic pumping, inspections & operation permit service",
    phone: "(330) 555-0124",
    email: "service@example.com",
    address: "Medina, OH",
    licenseLine: "Demo business for illustration only. Registered septic service provider.",
    timezone: "America/New_York",
  },
  agent: { name: "Dana", title: "Office Manager" },
  branding: { primary: "#2f5d3a", primaryDark: "#22452a", accent: "#d99a2b" },
  booking: { url: "https://cal.com/demo", mode: "link" },
  estimator: {
    allowedOrigins: demoEstimatorOrigins,
    publicUrl: "https://ohio-concrete-estimator.netlify.app/septic/",
    autoReplyTemplate: "estimate_received",
    projects: ["Septic tank pumping", "Pumping and inspection", "Septic inspection"],
  },
  ownerReport: { monthly: true },
  reviews: { url: "https://example.com/leave-a-review", template: "review_request", delayHours: 48 },
  septic: {
    intervalMonths: { tank_leach: 36, aerobic: 12, mound: 36, sand_filter: 24, other: 36, not_sure: 36 },
    reminderDaysBefore: 30,
    reminderTemplate: "service_due",
    welcomeTemplate: "septic_welcome",
    welcomeDueTemplate: "septic_welcome_due",
    reportDeadlineDays: 60,
    reportAlertDaysBefore: 10,
    counties: ["Medina", "Summit", "Wayne", "Lorain", "Portage", "Other"],
    signupTitle: "Never miss a septic inspection",
    signupIntro:
      "Ohio requires an operation permit for every home septic system, with service on a set schedule. Tell us about your system and we'll remind you before it's due, book the visit, and file the inspection report with the health department for you.",
    permitNote:
      "Your county health department sets how often your system must be serviced. Your operation permit lists it. Not sure? Pick \"Not sure\" and we'll look it up.",
  },
  copy: {
    heroTitle: "Stay on schedule with your septic permit.",
    heroBody:
      "Free reminders before your system is due, online booking, and we send the inspection report to the health department so you don't have to.",
    footerDisclaimer: "Service intervals shown are general. Your county operation permit is the official schedule.",
    smsConsent: "Yes, text me service reminders. Msg & data rates may apply. Reply STOP to opt out. Consent is not a condition of purchase.",
  },
  messaging: {
    agentAlertEmail: "office@example.com",
    agentAlertSms: "3305550163",
    templates: {
      estimate_received: {
        subject: "Your {{project}} estimate: {{range}}",
        email:
          "Hi {{firstName}},\n\nThanks for using our estimator. Here's what you saw:\n\n{{project}}: {{range}}\n\nThat's a ballpark. The exact price depends on your tank and how easy it is to reach.\n\nReply to this email or call {{phone}} to book a visit.\n\n{{agentName}}\n{{agencyName}}",
        sms: "Hi {{firstName}}, {{agentName}} at {{agencyName}}. Got your {{project}} estimate ({{range}}). Call {{phone}} to book a visit.",
      },
      septic_welcome: {
        subject: "You're signed up for septic reminders",
        email:
          "Hi {{firstName}},\n\nThanks for signing up with {{agencyName}}. Based on what you told us, your system's next service is due around {{dueDate}}. We'll remind you about a month ahead.\n\nIf it's overdue or you're having trouble (slow drains, odors, wet spots in the yard), call {{phone}} and we'll get you in.\n\n{{agentName}}\n{{agencyName}}",
      },
      septic_welcome_due: {
        subject: "Your septic system may be due for service",
        email:
          "Hi {{firstName}},\n\nThanks for signing up with {{agencyName}}. Based on what you told us, your system may be due for service now. We'll call to check your permit schedule and book a visit, or you can call us at {{phone}}.\n\nAfter that, we'll remind you before each service is due.\n\n{{agentName}}\n{{agencyName}}",
      },
      service_due: {
        subject: "Your septic service is due {{dueDate}}",
        email:
          "Hi {{firstName}},\n\nYour septic system's next service under your operation permit is due around {{dueDate}}.\n\nReply to this email or call {{phone}} and we'll book a time. We'll file the inspection report with the health department afterward.\n\n{{agentName}}\n{{agencyName}}",
        sms: "Hi {{firstName}}, {{agencyName}} here. Your septic service is due around {{dueDate}}. Call {{phone}} to book a time.",
      },
      review_request: {
        subject: "How did we do, {{firstName}}?",
        email:
          "Hi {{firstName}},\n\nThanks for choosing {{agencyName}}. If we did a good job, a quick Google review helps your neighbors find us:\n\n{{reviewUrl}}\n\n{{agentName}}",
      },
    },
    newLeadSequence: [],
    smsWindow: { startHour: 9, endHour: 19 },
  },
};

export default demoSeptic;
