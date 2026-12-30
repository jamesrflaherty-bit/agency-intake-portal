import type { ClientConfigInput } from "../schema";
import demoAgency from "./demo-agency";

/**
 * J.P. Flaherty Company, Wadsworth. Details, colours, typefaces and logo are the ones on jpfcompany.com (December 2026).
 * No email goes out until a mail service is connected. Before that, the agency has to approve every
 * sentence a customer would see (messaging.templates below are still the standard ones).
 */
const NAME = "J.P. Flaherty Company";
const templates = demoAgency.messaging.templates;

const jpFlaherty: ClientConfigInput = {
  ...demoAgency,
  slug: "jp-flaherty",
  agency: {
    name: NAME,
    tagline: "Annuities & Life Insurance",
    phone: "(330) 334-5772",
    email: "Jeff@jpfcompany.com",
    address: "130 Reimer Rd, Wadsworth, OH 44281",
    website: "https://jpfcompany.com",
    licenseLine: "Agent License #11738, Agency #2587",
    defaultState: "OH",
    timezone: "America/New_York",
  },
  agent: { name: "Jeff", title: "Independent Insurance Agent" },
  branding: {
    primary: "#142548", primaryDark: "#0b1f34", accent: "#ddae57",
    font: "hanken", headingFont: "alike", mark: "/brand/jp-flaherty", shortName: "J.P. Flaherty",
    neutrals: { ink: "#1d2a42", soft: "#4a5770", line: "#cdd5da", page: "#fdfdfc", tint: "#eaf1ef", panel: "#0b1f34" },
  },
  booking: { url: "https://jpfcompany.com/#contact", mode: "link" },
  features: { insurance: true, crm: true },
  publicSite: false,
  openDays: [5, 6, 0, 1], // Friday to Monday
  towns: ["Wadsworth", "Medina", "Akron", "Barberton", "Norton", "Seville", "Rittman", "Doylestown"],
  products: [
    { id: "annuity", label: "Fixed annuities" },
    { id: "term_life", label: "Term life insurance" },
    { id: "rop_term", label: "Return-of-premium term" },
    { id: "whole_life", label: "Whole life" },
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
