import type { ClientConfigInput } from "../schema";

type Messaging = ClientConfigInput["messaging"];

/** Messages any contractor with a cost estimator can start from. Each client's config can override single templates. */
export const contractorTemplates: Messaging["templates"] = {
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
};

/** The instant auto-reply is sent on its own (estimator.autoReplyTemplate); these follow it. */
export const contractorSequence: Messaging["newLeadSequence"] = [
  { template: "checkin", delayHours: 48 },
  { template: "last_call", delayHours: 168 },
];

/** Sites the demo estimators are served from: the live one, and this machine for testing. */
export const demoEstimatorOrigins = ["https://ohio-concrete-estimator.netlify.app", "http://127.0.0.1:8080", "http://localhost:8080"];
