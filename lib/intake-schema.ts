import { z } from "zod";
import type { ClientConfig } from "@/config/schema";

/** The slice of config the intake form needs; safe to send to the browser. */
export type IntakeConfig = Pick<ClientConfig, "products" | "intake">;

/** Shared by the browser form and the server so both validate the same way. */

const money = z.coerce.number().min(0).max(100_000_000);
const optionalMoney = z.union([z.literal(""), money]).optional().transform((v) => (v === "" || v === undefined ? null : v));
const shortText = (max = 120) => z.string().trim().max(max);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date picker");

export const phoneSchema = z
  .string()
  .trim()
  .transform((s) => s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""))
  .refine((s) => s.length === 10, "Enter a 10-digit US phone number");

export const contactSchema = z.object({
  firstName: shortText(60).min(1, "Required"),
  lastName: shortText(60).min(1, "Required"),
  email: z.email("Enter a valid email").max(200),
  phone: phoneSchema,
  dateOfBirth: isoDate,
  state: z.string().length(2),
  zip: z.string().regex(/^\d{5}$/, "5-digit ZIP"),
  contactPreference: z.enum(["phone", "text", "email"]),
  smsConsent: z.boolean(),
});

export const householdSchema = z.object({
  maritalStatus: z.enum(["single", "married", "partnered", "divorced", "widowed"]),
  spouseName: shortText(120).optional().default(""),
  spouseDateOfBirth: z.union([z.literal(""), isoDate]).optional().default(""),
  dependents: z
    .array(z.object({ firstName: shortText(60).min(1, "Required"), age: z.coerce.number().int().min(0).max(120) }))
    .max(12)
    .default([]),
  householdIncome: optionalMoney,
  occupation: shortText(120).optional().default(""),
});

export const goalsSchema = z.object({
  interests: z.array(z.string()).min(1, "Pick at least one"),
  desiredCoverage: optionalMoney,
  monthlyBudget: optionalMoney,
  timeline: z.enum(["asap", "1_3_months", "researching"]),
  notes: shortText(1000).optional().default(""),
});

export const existingCoverageSchema = z.object({
  policies: z
    .array(
      z.object({
        type: z.enum(["term_life", "whole_life", "universal_life", "group_life", "annuity", "other"]),
        carrier: shortText(120).optional().default(""),
        faceAmount: optionalMoney,
        throughEmployer: z.boolean().default(false),
      }),
    )
    .max(12)
    .default([]),
});

export const beneficiariesSchema = z
  .object({
    beneficiaries: z
      .array(
        z.object({
          name: shortText(120).min(1, "Required"),
          relationship: shortText(60).min(1, "Required"),
          percent: z.coerce.number().min(1).max(100),
        }),
      )
      .max(10)
      .default([]),
  })
  .refine((v) => v.beneficiaries.length === 0 || v.beneficiaries.reduce((s, b) => s + b.percent, 0) === 100, {
    message: "Beneficiary shares must add up to 100%",
    path: ["beneficiaries"],
  });

export function healthSchema(cfg: IntakeConfig) {
  const answers: Record<string, z.ZodTypeAny> = {};
  for (const q of cfg.intake.healthQuestions) {
    let field: z.ZodTypeAny;
    if (q.type === "yesno") field = z.enum(["yes", "no"]);
    else if (q.type === "select") field = z.enum((q.options ?? []) as [string, ...string[]]);
    else field = shortText(500).min(1);
    answers[q.id] = q.required || q.type === "yesno" ? field : z.union([z.literal(""), field]).optional();
    if (q.detailsIfYes) answers[`${q.id}_details`] = shortText(500).optional().default("");
  }
  return z.object({
    answers: z.object(answers),
    heightFeet: cfg.intake.askHeightWeight ? z.union([z.literal(""), z.coerce.number().int().min(3).max(8)]).optional() : z.any().optional(),
    heightInches: cfg.intake.askHeightWeight ? z.union([z.literal(""), z.coerce.number().int().min(0).max(11)]).optional() : z.any().optional(),
    weightLbs: cfg.intake.askHeightWeight ? z.union([z.literal(""), z.coerce.number().int().min(50).max(700)]).optional() : z.any().optional(),
  });
}

export function consentSchema(cfg: IntakeConfig) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const c of cfg.intake.consents) shape[c.id] = z.literal(true, { error: "Please confirm to continue" });
  return z.object(shape);
}

export function intakeSchema(cfg: IntakeConfig) {
  const productIds = new Set(cfg.products.map((p) => p.id));
  return z.object({
    contact: contactSchema,
    household: householdSchema,
    goals: goalsSchema.refine((g) => g.interests.every((i) => productIds.has(i)), { message: "Unknown product", path: ["interests"] }),
    existingCoverage: existingCoverageSchema,
    beneficiaries: beneficiariesSchema,
    health: healthSchema(cfg),
    consents: consentSchema(cfg),
    /** Honeypot: real people never see or fill this. */
    website: z.string().max(0).optional().default(""),
    /** Optional link to an earlier calculator lead. */
    leadToken: z.string().max(100).optional(),
  });
}

export type IntakeSubmission = z.infer<ReturnType<typeof intakeSchema>>;

/** What a calculator "send me my results" form submits. */
export const calculatorLeadSchema = z.object({
  calculator: z.enum(["life", "retirement"]),
  firstName: shortText(60).min(1, "Required"),
  email: z.email("Enter a valid email").max(200),
  phone: z.union([z.literal(""), phoneSchema]).optional().default(""),
  smsConsent: z.boolean().default(false),
  inputs: z.record(z.string(), z.union([z.number(), z.string()])),
  website: z.string().max(0).optional().default(""),
});
export type CalculatorLead = z.infer<typeof calculatorLeadSchema>;

/** What the cost estimator widget posts to /api/estimator-lead. */
export const estimatorLeadSchema = z.object({
  kind: z.enum(["estimate", "visit"]),
  contact: z.object({
    name: shortText(120).min(1, "Name is required"),
    email: z.email("Enter a valid email").max(200),
    phone: phoneSchema,
    address: shortText(200).optional().default(""),
    zip: z.union([z.literal(""), z.string().regex(/^\d{5}$/, "5-digit ZIP")]).optional().default(""),
  }),
  smsConsent: z.boolean().default(false),
  /** The consent wording the homeowner saw, kept with the lead as the consent record. */
  smsConsentText: shortText(600).optional().default(""),
  estimate: z.object({
    ref: z.string().regex(/^[A-Za-z0-9-]{1,40}$/),
    project: shortText(80).min(1),
    low: z.number().min(0).max(10_000_000),
    high: z.number().min(0).max(10_000_000),
    summary: shortText(8000).optional().default(""),
    timeline: shortText(80).optional().default(""),
    outsideServiceArea: z.boolean().optional().default(false),
  }).refine((e) => e.high >= e.low, { message: "Range is backwards", path: ["high"] }),
  pageUrl: z.union([z.literal(""), z.url().max(500)]).optional().default(""),
  /** Honeypot: anything here means a bot. Accepted silently (200) so bots learn nothing. */
  website: z.string().max(500).optional().default(""),
});
export type EstimatorLead = z.infer<typeof estimatorLeadSchema>;
