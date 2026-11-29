import { z } from "zod";

/**
 * Everything that differs between agencies lives here. Code never hard-codes
 * an agency's name, copy, rates, questions or contact details.
 * Every piece of customer-facing copy must be approved by the agency.
 */

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color like #1f4e79");

const messageTemplate = z.object({
  /** Email subject. Supports {{firstName}}, {{agencyName}}, {{agentName}}, {{bookingUrl}}, {{phone}}. */
  subject: z.string(),
  /** Plain-text email body. Same placeholders. */
  email: z.string(),
  /** SMS body (keep under ~300 chars). Omit to send email only. Opt-out text is appended automatically. */
  sms: z.string().optional(),
});

const nurtureStep = z.object({
  template: z.string(),
  /** Hours after the lead is created. */
  delayHours: z.number().int().min(0),
});

const healthQuestion = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/),
  label: z.string(),
  type: z.enum(["yesno", "select", "text"]),
  options: z.array(z.string()).optional(),
  /** For yes/no: ask for details when the answer is yes. */
  detailsIfYes: z.boolean().default(false),
  required: z.boolean().default(false),
});

export const clientConfigSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  agency: z.object({
    name: z.string(),
    legalName: z.string().optional(),
    tagline: z.string().optional(),
    phone: z.string(),
    email: z.email(),
    address: z.string().optional(),
    website: z.url().optional(),
    /** e.g. "Ohio license #1234567". Shown in the footer. */
    licenseLine: z.string().optional(),
    /** Path under /public or absolute URL. Optional; the name is shown when absent. */
    logoUrl: z.string().optional(),
    /** Default state for the intake form. */
    defaultState: z.string().length(2).default("OH"),
    timezone: z.string().default("America/New_York"),
  }),
  agent: z.object({
    /** Name used to sign messages ("Talk soon, {{agentName}}"). */
    name: z.string(),
    title: z.string().optional(),
  }),
  branding: z.object({
    primary: hex,
    primaryDark: hex,
    accent: hex,
  }),
  booking: z.object({
    /** Calendly / Cal.com / Google appointment page. */
    url: z.url(),
    /** Embed the scheduler in an iframe (Calendly and Cal.com allow it) or just link out. */
    mode: z.enum(["embed", "link"]).default("link"),
  }),
  /** Products the agency wants leads to choose from on the intake form. */
  products: z.array(z.object({ id: z.string(), label: z.string() })).min(1),
  calculators: z.object({
    life: z.object({
      enabled: z.boolean().default(true),
      defaultIncomeYears: z.number().int().min(1).max(40).default(10),
      educationPerChild: z.number().min(0).default(60000),
      finalExpenses: z.number().min(0).default(15000),
    }),
    retirement: z.object({
      enabled: z.boolean().default(true),
      /** Nominal annual return assumption, e.g. 0.05. */
      expectedReturn: z.number().min(0).max(0.15).default(0.05),
      inflation: z.number().min(0).max(0.1).default(0.03),
      lifeExpectancy: z.number().int().min(70).max(110).default(90),
    }),
  }),
  intake: z.object({
    intro: z.string(),
    healthQuestions: z.array(healthQuestion),
    askHeightWeight: z.boolean().default(true),
    /** Checkboxes the lead must tick before submitting. */
    consents: z.array(z.object({ id: z.string(), label: z.string() })),
    thankYou: z.string(),
  }),
  copy: z.object({
    heroTitle: z.string(),
    heroBody: z.string(),
    /** Shown on every calculator and result. */
    calculatorDisclaimer: z.string(),
    /** Shown in the footer of every page. */
    footerDisclaimer: z.string(),
    /** TCPA-style SMS consent text next to the SMS checkbox. */
    smsConsent: z.string(),
  }),
  messaging: z.object({
    templates: z.record(z.string(), messageTemplate),
    /** Sent to every new lead until they book, become a client, or opt out. */
    newLeadSequence: z.array(nurtureStep),
    /** Template sent to clients this many days before their annual review date. */
    annualReview: z.object({ template: z.string(), daysBefore: z.number().int().min(0) }).optional(),
    /** Template sent to clients this many days before a policy anniversary. */
    policyAnniversary: z.object({ template: z.string(), daysBefore: z.number().int().min(0) }).optional(),
    /** Where "new lead" alerts go. */
    agentAlertEmail: z.email(),
    agentAlertSms: z.string().optional(),
    /** Quiet hours for SMS in the agency timezone (24h clock). */
    smsWindow: z.object({ startHour: z.number().int().min(0).max(23), endHour: z.number().int().min(1).max(24) }).default({ startHour: 9, endHour: 20 }),
  }),
});

export type ClientConfig = z.infer<typeof clientConfigSchema>;
export type ClientConfigInput = z.input<typeof clientConfigSchema>;
export type HealthQuestion = z.infer<typeof healthQuestion>;
