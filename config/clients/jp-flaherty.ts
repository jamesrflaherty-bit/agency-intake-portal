import type { ClientConfigInput } from "../schema";
import demoAgency from "./demo-agency";

/**
 * J.P. Flaherty Company, Wadsworth. Business details are the ones on the agency's public listings.
 * Before this goes live the agency has to confirm: the email addresses (placeholders below), the license
 * line, the booking page, the brand colours, and every sentence a customer sees.
 */
const NAME = "J.P. Flaherty Company";
const templates = demoAgency.messaging.templates;

const jpFlaherty: ClientConfigInput = {
  ...demoAgency,
  slug: "jp-flaherty",
  agency: {
    name: NAME,
    tagline: "Fixed annuities and life insurance in Wadsworth",
    phone: "(330) 334-5772",
    email: "hello@example.com", // to confirm
    address: "130 Reimer Rd, Wadsworth, OH 44281",
    website: "https://jpfcompany.com",
    defaultState: "OH",
    timezone: "America/New_York",
  },
  agent: { name: "Jeff", title: "Independent Agent" },
  branding: { primary: "#1f4a3d", primaryDark: "#15342b", accent: "#d9a441" }, // to confirm
  booking: { url: "https://jpfcompany.com", mode: "link" }, // to confirm
  features: { insurance: true, crm: true },
  products: [
    { id: "annuity", label: "Fixed annuities" },
    { id: "term_life", label: "Term life insurance" },
    { id: "whole_life", label: "Whole / permanent life" },
    { id: "final_expense", label: "Final expense" },
    { id: "not_sure", label: "Not sure yet" },
  ],
  intake: {
    ...demoAgency.intake!,
    consents: demoAgency.intake!.consents.map((c) => (c.id === "contact" ? { ...c, label: `${NAME} may contact me by phone or email about my request.` } : c)),
  },
  messaging: {
    ...demoAgency.messaging,
    agentAlertEmail: "agent@example.com", // to confirm
    templates,
  },
};

export default jpFlaherty;
