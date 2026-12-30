import { z } from "zod";

/**
 * Everything that differs between agencies lives here. Code never hard-codes
 * an agency's name, copy, rates, questions or contact details.
 * Every piece of customer-facing copy must be approved by the agency.
 */

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color like #1f4e79");

const messageTemplate = z.object({
  /**
   * Email subject. Supports {{firstName}}, {{agencyName}}, {{agentName}}, {{bookingUrl}}, {{phone}},
   * plus {{reviewUrl}}, and per-message values: {{project}} and {{range}} (estimator), {{dueDate}} (septic).
   */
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
    /**
     * Typeface for the public pages. "mona" is the standard one. "overpass" grew out of US highway
     * signs; "atkinson" was drawn for low-vision readers.
     */
    font: z.enum(["mona", "overpass", "atkinson", "hanken"]).optional(),
    /** A separate typeface for headings and big numbers. "alike" is a quiet book serif. */
    headingFont: z.enum(["alike"]).optional(),
    /** The business's own neutrals, when it has a brand to match. Anything left out keeps the standard one. */
    neutrals: z.object({ ink: hex, soft: hex, line: hex, page: hex, tint: hex, panel: hex }).partial().optional(),
    /** Folder in public/ with the logo mark and app icons: mark.webp, icon-48/180/192/512.png, maskable-512.png. */
    mark: z.string().startsWith("/").optional(),
    /** Name under the app icon on a phone. Keep it under 14 letters. */
    shortName: z.string().max(14).optional(),
  }),
  booking: z.object({
    /** Calendly / Cal.com / Google appointment page. */
    url: z.url(),
    /** Embed the scheduler in an iframe (Calendly and Cal.com allow it) or just link out. */
    mode: z.enum(["embed", "link"]).default("link"),
  }),
  /**
   * Which parts of the hub this business uses. One codebase serves several trades:
   *  - insurance: life/retirement calculators and the intake form
   *  - estimator: accepts leads from the concrete (or other) cost estimator widget
   *  - septic: homeowner reminder sign-up and the service-due / report-deadline board
   *  - crm: policies with their key dates, follow-ups, referral partners and client-list import
   */
  features: z
    .object({ insurance: z.boolean().default(true), estimator: z.boolean().default(false), septic: z.boolean().default(false), crm: z.boolean().default(false) })
    .default({ insurance: true, estimator: false, septic: false, crm: false }),
  /**
   * false: nobody can see anything without signing in. Every public page goes to the sign-in page, the
   * public forms are closed, and search engines are told to stay away. Unsubscribe links keep working.
   */
  publicSite: z.boolean().default(true),
  /** Days the office is open, Sunday = 0. Reminders land on one of these. */
  openDays: z.array(z.number().int().min(0).max(6)).min(1).default([0, 1, 2, 3, 4, 5, 6]),
  /** Towns to look for referral partners in, nearest first. */
  towns: z.array(z.string()).default([]),
  /** Wording that differs by trade. "Client" reads oddly for a contractor, who'd say "Won". */
  labels: z
    .object({
      won: z.string().default("Client"),
      quoted: z.string().default("Quoted"),
      booked: z.string().default("Call booked"),
      owner: z.string().default("Agent"),
    })
    .default({ won: "Client", quoted: "Quoted", booked: "Call booked", owner: "Agent" }),
  /** Products the agency wants leads to choose from on the intake form. */
  products: z.array(z.object({ id: z.string(), label: z.string() })).min(1).default([{ id: "general", label: "General inquiry" }]),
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
  }).default({
    life: { enabled: false, defaultIncomeYears: 10, educationPerChild: 60000, finalExpenses: 15000 },
    retirement: { enabled: false, expectedReturn: 0.05, inflation: 0.03, lifeExpectancy: 90 },
  }),
  intake: z.object({
    intro: z.string(),
    healthQuestions: z.array(healthQuestion),
    askHeightWeight: z.boolean().default(true),
    /** Checkboxes the lead must tick before submitting. */
    consents: z.array(z.object({ id: z.string(), label: z.string() })),
    thankYou: z.string(),
  }).default({ intro: "", healthQuestions: [], askHeightWeight: false, consents: [], thankYou: "Thanks! We'll be in touch shortly." }),
  /** Leads posted by the cost estimator widget (features.estimator). */
  estimator: z
    .object({
      /**
       * Sites allowed to post leads here, e.g. "https://ohio-concrete-estimator.netlify.app".
       * Browsers send an Origin header; anything not listed is refused.
       */
      allowedOrigins: z.array(z.url()).min(1),
      /** Public address of the estimator, linked from this site's home page. */
      publicUrl: z.url().optional(),
      /** Sent to the homeowner the moment they submit: "Got your request, here's your range". */
      autoReplyTemplate: z.string(),
      /**
       * Project names the estimator can send (the labels in its config.json). Only these are quoted in
       * emails and texts; anything else is saved but called "project", so nobody can put words in your messages.
       */
      projects: z.array(z.string()).min(1),
    })
    .optional(),
  /** Ask happy customers for a review once a job is marked won. */
  reviews: z
    .object({
      /** Your Google review link (Google Business Profile > Ask for reviews). */
      url: z.url(),
      template: z.string(),
      /** Hours after the lead is marked won. */
      delayHours: z.number().int().min(0).default(72),
    })
    .optional(),
  /** Monthly "what the tools brought in" email to the owner, on the 1st. Goes to messaging.agentAlertEmail unless set. */
  ownerReport: z.object({ monthly: z.boolean().default(false), email: z.email().optional() }).default({ monthly: false }),
  /** Septic service companies (features.septic). Ohio requires an operation permit and scheduled service for every home system. */
  septic: z
    .object({
      /** Service interval in months by system type, as your county's operation permit sets it. */
      intervalMonths: z.object({
        tank_leach: z.number().int().min(1).max(120),
        aerobic: z.number().int().min(1).max(120),
        mound: z.number().int().min(1).max(120),
        sand_filter: z.number().int().min(1).max(120),
        other: z.number().int().min(1).max(120),
        not_sure: z.number().int().min(1).max(120),
      }),
      /** Days before the due date the homeowner gets a reminder. */
      reminderDaysBefore: z.number().int().min(1).max(180).default(30),
      reminderTemplate: z.string(),
      /** Sent right after a homeowner signs up for reminders. */
      welcomeTemplate: z.string(),
      /** Sent instead when service is already due, due soon, or the last date isn't known. */
      welcomeDueTemplate: z.string(),
      /** Ohio: O&M records go to the board of health within 60 days of the inspection (OAC 3701-29-19). */
      reportDeadlineDays: z.number().int().min(1).max(365).default(60),
      /** Alert the owner when a report is this many days from its deadline and not yet filed. */
      reportAlertDaysBefore: z.number().int().min(1).max(60).default(10),
      counties: z.array(z.string()).min(1),
      signupTitle: z.string(),
      signupIntro: z.string(),
      /** Shown under the sign-up form, e.g. what the county requires. */
      permitNote: z.string(),
    })
    .optional(),
  copy: z.object({
    heroTitle: z.string(),
    heroBody: z.string(),
    /** Shown on every calculator and result. */
    calculatorDisclaimer: z.string().default(""),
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
    /** Most form submissions a day that trigger automatic emails and texts. Beyond it leads are saved quietly. */
    dailyFormLimit: z.number().int().min(1).default(100),
    /** Quiet hours for SMS in the agency timezone (24h clock). */
    smsWindow: z.object({ startHour: z.number().int().min(0).max(23), endHour: z.number().int().min(1).max(24) }).default({ startHour: 9, endHour: 20 }),
  }),
});

export type ClientConfig = z.infer<typeof clientConfigSchema>;
export type ClientConfigInput = z.input<typeof clientConfigSchema>;
export type HealthQuestion = z.infer<typeof healthQuestion>;
