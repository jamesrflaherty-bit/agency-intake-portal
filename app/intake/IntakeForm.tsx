"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import {
  beneficiariesSchema,
  consentSchema,
  contactSchema,
  existingCoverageSchema,
  goalsSchema,
  healthSchema,
  householdSchema,
  type IntakeConfig,
} from "@/lib/intake-schema";
import { looksLikeSsn } from "@/lib/ssn-guard";

type Props = {
  config: IntakeConfig;
  smsConsentText: string;
  defaultState: string;
};

type Dependent = { firstName: string; age: string };
type Policy = { type: string; carrier: string; faceAmount: string; throughEmployer: boolean };
type Beneficiary = { name: string; relationship: string; percent: string };

type FormState = {
  contact: { firstName: string; lastName: string; email: string; phone: string; dateOfBirth: string; state: string; zip: string; contactPreference: string; smsConsent: boolean };
  household: { maritalStatus: string; spouseName: string; spouseDateOfBirth: string; dependents: Dependent[]; householdIncome: string; occupation: string };
  goals: { interests: string[]; desiredCoverage: string; monthlyBudget: string; timeline: string; notes: string };
  existingCoverage: { policies: Policy[] };
  beneficiaries: { beneficiaries: Beneficiary[] };
  health: { answers: Record<string, string>; heightFeet: string; heightInches: string; weightLbs: string };
  consents: Record<string, boolean>;
};

const STEPS = ["About you", "Household", "Your goals", "Current coverage", "Beneficiaries", "Health", "Review"] as const;
type Errors = Record<string, string>;

function issuesToErrors(prefix: string, err: z.ZodError): Errors {
  const out: Errors = {};
  for (const i of err.issues) {
    const key = [prefix, ...i.path.map(String)].join(".");
    if (!out[key]) out[key] = i.message;
  }
  return out;
}

const POLICY_TYPES: Record<string, string> = {
  term_life: "Term life",
  whole_life: "Whole life",
  universal_life: "Universal life",
  group_life: "Group / through work",
  annuity: "Annuity",
  other: "Other",
};

export function IntakeForm({ config, smsConsentText, defaultState }: Props) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [website, setWebsite] = useState("");
  const [f, setF] = useState<FormState>(() => ({
    contact: { firstName: "", lastName: "", email: "", phone: "", dateOfBirth: "", state: defaultState, zip: "", contactPreference: "phone", smsConsent: false },
    household: { maritalStatus: "", spouseName: "", spouseDateOfBirth: "", dependents: [], householdIncome: "", occupation: "" },
    goals: { interests: [], desiredCoverage: "", monthlyBudget: "", timeline: "", notes: "" },
    existingCoverage: { policies: [] },
    beneficiaries: { beneficiaries: [] },
    health: { answers: {}, heightFeet: "", heightInches: "", weightLbs: "" },
    consents: Object.fromEntries(config.intake.consents.map((c) => [c.id, false])),
  }));

  // Prefill from a calculator visit in this tab, if any.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("intake-prefill");
      if (!raw) return;
      const p = JSON.parse(raw) as { firstName?: string; email?: string; phone?: string };
      setF((s) => ({ ...s, contact: { ...s.contact, firstName: p.firstName ?? "", email: p.email ?? "", phone: p.phone ?? "" } }));
    } catch {}
  }, []);

  const health = useMemo(() => healthSchema(config), [config]);
  const consents = useMemo(() => consentSchema(config), [config]);

  const stepValidators: Array<() => Errors> = [
    () => check("contact", contactSchema, f.contact),
    () => check("household", householdSchema, f.household),
    () => check("goals", goalsSchema, f.goals),
    () => check("existingCoverage", existingCoverageSchema, f.existingCoverage),
    () => check("beneficiaries", beneficiariesSchema, f.beneficiaries),
    () => check("health", health, f.health),
    () => check("consents", consents, f.consents),
  ];

  function check(prefix: string, schema: z.ZodTypeAny, value: unknown): Errors {
    const r = schema.safeParse(value);
    const errs = r.success ? {} : issuesToErrors(prefix, r.error);
    // Block SSN-looking text anywhere in this step.
    const scan = (v: unknown, path: string) => {
      if (typeof v === "string" && looksLikeSsn(v)) errs[path] = "Please don't enter a Social Security number. We'll never ask for it here.";
      else if (Array.isArray(v)) v.forEach((x, i) => scan(x, `${path}.${i}`));
      else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => scan(x, `${path}.${k}`));
    };
    if (prefix !== "contact") scan(value, prefix);
    return errs;
  }

  function next() {
    const errs = stepValidators[step]();
    setErrors(errs);
    if (Object.keys(errs).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function back() {
    setErrors({});
    setStep((s) => Math.max(0, s - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit() {
    const all = stepValidators.reduce<Errors>((acc, v) => ({ ...acc, ...v() }), {});
    setErrors(all);
    if (Object.keys(all).length) {
      const firstBad = stepValidators.findIndex((v) => Object.keys(v()).length > 0);
      if (firstBad >= 0 && firstBad !== step) setStep(firstBad);
      return;
    }
    setSubmitting(true);
    setSubmitError("");
    const res = await fetch("/api/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, website }),
    }).catch(() => null);
    if (!res?.ok) {
      const body = res ? await res.json().catch(() => ({})) : {};
      setSubmitError(body.error ?? "We couldn't send your information. Please try again, or call us.");
      setSubmitting(false);
      return;
    }
    try {
      sessionStorage.removeItem("intake-prefill");
    } catch {}
    router.push("/book?submitted=1");
  }

  // Small helpers to keep the JSX readable.
  const err = (path: string) => errors[path];
  const upd = <S extends keyof FormState>(section: S, patch: Partial<FormState[S]>) =>
    setF((s) => ({ ...s, [section]: { ...s[section], ...patch } }));

  return (
    <div className="card">
      <Progress step={step} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={website} onChange={(e) => setWebsite(e.target.value)} />

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step < STEPS.length - 1) next();
          else submit();
        }}
        className="mt-6 space-y-5"
      >
        <h2 className="text-3xl font-extrabold tracking-tight text-ink">{STEPS[step]}</h2>

        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Text label="First name" autoComplete="given-name" value={f.contact.firstName} onChange={(v) => upd("contact", { firstName: v })} error={err("contact.firstName")} />
            <Text label="Last name" autoComplete="family-name" value={f.contact.lastName} onChange={(v) => upd("contact", { lastName: v })} error={err("contact.lastName")} />
            <Text label="Email" type="email" autoComplete="email" value={f.contact.email} onChange={(v) => upd("contact", { email: v })} error={err("contact.email")} />
            <Text label="Mobile phone" type="tel" autoComplete="tel" value={f.contact.phone} onChange={(v) => upd("contact", { phone: v })} error={err("contact.phone")} />
            <Text label="Date of birth" type="date" autoComplete="bday" value={f.contact.dateOfBirth} onChange={(v) => upd("contact", { dateOfBirth: v })} error={err("contact.dateOfBirth")} />
            <div className="grid grid-cols-2 gap-4">
              <Text label="State" value={f.contact.state} maxLength={2} onChange={(v) => upd("contact", { state: v.toUpperCase() })} error={err("contact.state")} />
              <Text label="ZIP" inputMode="numeric" autoComplete="postal-code" maxLength={5} value={f.contact.zip} onChange={(v) => upd("contact", { zip: v })} error={err("contact.zip")} />
            </div>
            <Select
              label="Best way to reach you"
              value={f.contact.contactPreference}
              onChange={(v) => upd("contact", { contactPreference: v })}
              options={{ phone: "Phone call", text: "Text message", email: "Email" }}
              error={err("contact.contactPreference")}
            />
            <label className="flex items-start gap-3 text-base text-ink sm:col-span-2">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={f.contact.smsConsent} onChange={(e) => upd("contact", { smsConsent: e.target.checked })} />
              <span>{smsConsentText}</span>
            </label>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Marital status"
                value={f.household.maritalStatus}
                onChange={(v) => upd("household", { maritalStatus: v })}
                options={{ "": "Choose one", single: "Single", married: "Married", partnered: "Domestic partner", divorced: "Divorced", widowed: "Widowed" }}
                error={err("household.maritalStatus")}
              />
              <Text label="Occupation (optional)" value={f.household.occupation} onChange={(v) => upd("household", { occupation: v })} error={err("household.occupation")} />
              {(f.household.maritalStatus === "married" || f.household.maritalStatus === "partnered") && (
                <>
                  <Text label="Spouse / partner name" value={f.household.spouseName} onChange={(v) => upd("household", { spouseName: v })} error={err("household.spouseName")} />
                  <Text label="Spouse / partner date of birth" type="date" value={f.household.spouseDateOfBirth} onChange={(v) => upd("household", { spouseDateOfBirth: v })} error={err("household.spouseDateOfBirth")} />
                </>
              )}
              <Money label="Household income per year (optional)" value={f.household.householdIncome} onChange={(v) => upd("household", { householdIncome: v })} error={err("household.householdIncome")} />
            </div>
            <Repeater
              title="Children or other dependents"
              addLabel="Add a dependent"
              items={f.household.dependents}
              onChange={(dependents) => upd("household", { dependents })}
              blank={{ firstName: "", age: "" }}
              render={(d, i, set) => (
                <div className="grid grid-cols-[1fr_96px] gap-3">
                  <Text label="First name" value={d.firstName} onChange={(v) => set({ ...d, firstName: v })} error={err(`household.dependents.${i}.firstName`)} />
                  <Text label="Age" inputMode="numeric" value={d.age} onChange={(v) => set({ ...d, age: v.replace(/\D/g, "") })} error={err(`household.dependents.${i}.age`)} />
                </div>
              )}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <fieldset>
              <legend className="field-label">What are you interested in?</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {config.products.map((p) => (
                  <label key={p.id} className="flex items-center gap-3 rounded-box border border-line px-3 py-3 text-ink has-[:checked]:border-brand has-[:checked]:bg-tint has-[:checked]:ring-1 has-[:checked]:ring-brand has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-link">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={f.goals.interests.includes(p.id)}
                      onChange={(e) =>
                        upd("goals", { interests: e.target.checked ? [...f.goals.interests, p.id] : f.goals.interests.filter((x) => x !== p.id) })
                      }
                    />
                    {p.label}
                  </label>
                ))}
              </div>
              {err("goals.interests") && <p className="field-error">{err("goals.interests")}</p>}
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <Money label="Coverage amount in mind (optional)" value={f.goals.desiredCoverage} onChange={(v) => upd("goals", { desiredCoverage: v })} error={err("goals.desiredCoverage")} />
              <Money label="Comfortable monthly budget (optional)" value={f.goals.monthlyBudget} onChange={(v) => upd("goals", { monthlyBudget: v })} error={err("goals.monthlyBudget")} />
              <Select
                label="When are you hoping to have something in place?"
                value={f.goals.timeline}
                onChange={(v) => upd("goals", { timeline: v })}
                options={{ "": "Choose one", asap: "As soon as possible", "1_3_months": "In the next 1–3 months", researching: "Just researching" }}
                error={err("goals.timeline")}
              />
            </div>
            <TextArea label="Anything else we should know? (optional)" value={f.goals.notes} onChange={(v) => upd("goals", { notes: v })} error={err("goals.notes")} />
          </div>
        )}

        {step === 3 && (
          <Repeater
            title="Do you have any life insurance or annuities now? Add each one, or skip this step if none."
            addLabel="Add a policy"
            items={f.existingCoverage.policies}
            onChange={(policies) => upd("existingCoverage", { policies })}
            blank={{ type: "term_life", carrier: "", faceAmount: "", throughEmployer: false }}
            render={(p, i, set) => (
              <div className="grid gap-3 sm:grid-cols-2">
                <Select label="Type" value={p.type} onChange={(v) => set({ ...p, type: v })} options={POLICY_TYPES} error={err(`existingCoverage.policies.${i}.type`)} />
                <Text label="Company (optional)" value={p.carrier} onChange={(v) => set({ ...p, carrier: v })} error={err(`existingCoverage.policies.${i}.carrier`)} />
                <Money label="Coverage amount (optional)" value={p.faceAmount} onChange={(v) => set({ ...p, faceAmount: v })} error={err(`existingCoverage.policies.${i}.faceAmount`)} />
                <label className="flex items-center gap-3 self-end pb-3 text-base text-ink">
                  <input type="checkbox" className="size-5" checked={p.throughEmployer} onChange={(e) => set({ ...p, throughEmployer: e.target.checked })} />
                  Through my employer
                </label>
              </div>
            )}
          />
        )}

        {step === 4 && (
          <div className="space-y-3">
            <p className="text-base text-soft">Who would you want to receive the money? You can change this later. Shares must add up to 100%.</p>
            <Repeater
              title=""
              addLabel="Add a beneficiary"
              items={f.beneficiaries.beneficiaries}
              onChange={(beneficiaries) => upd("beneficiaries", { beneficiaries })}
              blank={{ name: "", relationship: "", percent: f.beneficiaries.beneficiaries.length === 0 ? "100" : "" }}
              render={(b, i, set) => (
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr_110px]">
                  <Text label="Full name" value={b.name} onChange={(v) => set({ ...b, name: v })} error={err(`beneficiaries.beneficiaries.${i}.name`)} />
                  <Text label="Relationship" value={b.relationship} onChange={(v) => set({ ...b, relationship: v })} error={err(`beneficiaries.beneficiaries.${i}.relationship`)} />
                  <Text label="Share %" inputMode="numeric" value={b.percent} onChange={(v) => set({ ...b, percent: v.replace(/\D/g, "") })} error={err(`beneficiaries.beneficiaries.${i}.percent`)} />
                </div>
              )}
            />
            {err("beneficiaries.beneficiaries") && <p className="field-error">{err("beneficiaries.beneficiaries")}</p>}
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <p className="text-base text-soft">
              These help us point you to companies likely to approve you at a fair price. Answers are encrypted and only seen by your agent.
            </p>
            {config.intake.healthQuestions.map((q) => {
              const a = f.health.answers;
              const setA = (k: string, v: string) => upd("health", { answers: { ...a, [k]: v } });
              return (
                <div key={q.id} className="rounded-box border border-line p-4">
                  {q.type === "yesno" ? (
                    <fieldset>
                      <legend className="font-medium text-ink">{q.label}</legend>
                      <div className="mt-3 flex gap-3">
                        {(["yes", "no"] as const).map((opt) => (
                          <label key={opt} className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-box border border-field px-4 py-2.5 font-medium capitalize has-[:checked]:border-brand has-[:checked]:bg-brand has-[:checked]:text-on-brand has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-link">
                            <input type="radio" className="sr-only" name={q.id} checked={a[q.id] === opt} onChange={() => setA(q.id, opt)} aria-invalid={!!err(`health.answers.${q.id}`)} />
                            {opt}
                          </label>
                        ))}
                      </div>
                      {err(`health.answers.${q.id}`) && <p className="field-error">Please answer yes or no</p>}
                      {q.detailsIfYes && a[q.id] === "yes" && (
                        <div className="mt-3">
                          <TextArea label="Please share a few details" value={a[`${q.id}_details`] ?? ""} onChange={(v) => setA(`${q.id}_details`, v)} error={err(`health.answers.${q.id}_details`)} />
                        </div>
                      )}
                    </fieldset>
                  ) : q.type === "select" ? (
                    <Select
                      label={q.label}
                      value={a[q.id] ?? ""}
                      onChange={(v) => setA(q.id, v)}
                      options={{ "": "Choose one", ...Object.fromEntries((q.options ?? []).map((o) => [o, o])) }}
                      error={err(`health.answers.${q.id}`)}
                    />
                  ) : (
                    <TextArea label={q.label} value={a[q.id] ?? ""} onChange={(v) => setA(q.id, v)} error={err(`health.answers.${q.id}`)} />
                  )}
                </div>
              );
            })}
            {config.intake.askHeightWeight && (
              <div className="grid grid-cols-3 gap-3">
                <Text label="Height (ft)" inputMode="numeric" value={f.health.heightFeet} onChange={(v) => upd("health", { heightFeet: v.replace(/\D/g, "") })} error={err("health.heightFeet")} />
                <Text label="(in)" inputMode="numeric" value={f.health.heightInches} onChange={(v) => upd("health", { heightInches: v.replace(/\D/g, "") })} error={err("health.heightInches")} />
                <Text label="Weight (lbs)" inputMode="numeric" value={f.health.weightLbs} onChange={(v) => upd("health", { weightLbs: v.replace(/\D/g, "") })} error={err("health.weightLbs")} />
              </div>
            )}
          </div>
        )}

        {step === 6 && (
          <div className="space-y-5">
            <dl className="divide-y divide-line rounded-box border border-line text-base">
              <Summary label="Name" value={`${f.contact.firstName} ${f.contact.lastName}`} onEdit={() => setStep(0)} />
              <Summary label="Contact" value={`${f.contact.email}, ${f.contact.phone}`} onEdit={() => setStep(0)} />
              <Summary label="Household" value={`${f.household.maritalStatus || "—"}${f.household.dependents.length ? `, ${f.household.dependents.length} dependent(s)` : ""}`} onEdit={() => setStep(1)} />
              <Summary label="Interested in" value={config.products.filter((p) => f.goals.interests.includes(p.id)).map((p) => p.label).join(", ") || "—"} onEdit={() => setStep(2)} />
              <Summary label="Current policies" value={String(f.existingCoverage.policies.length)} onEdit={() => setStep(3)} />
              <Summary label="Beneficiaries" value={f.beneficiaries.beneficiaries.map((b) => `${b.name} (${b.percent}%)`).join(", ") || "None yet"} onEdit={() => setStep(4)} />
            </dl>
            <div className="space-y-3">
              {config.intake.consents.map((c) => (
                <label key={c.id} className="flex items-start gap-3 text-base text-ink">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-5 shrink-0"
                    checked={!!f.consents[c.id]}
                    aria-invalid={!!err(`consents.${c.id}`)}
                    onChange={(e) => setF((s) => ({ ...s, consents: { ...s.consents, [c.id]: e.target.checked } }))}
                  />
                  <span>
                    {c.label}
                    {err(`consents.${c.id}`) && <span className="field-error block">{err(`consents.${c.id}`)}</span>}
                  </span>
                </label>
              ))}
            </div>
            {submitError && <p className="field-error" role="alert">{submitError}</p>}
          </div>
        )}

        <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-between">
          {step > 0 ? (
            <button type="button" className="btn-secondary" onClick={back}>
              Back
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className="btn-primary" disabled={submitting}>
            {step < STEPS.length - 1 ? "Continue" : submitting ? "Sending securely…" : "Submit & pick a time"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <div>
      <div className="flex justify-between text-base font-medium text-soft">
        <span>
          Step {step + 1} of {STEPS.length}
        </span>
        <span>{STEPS[step]}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-tint" role="progressbar" aria-label="Steps completed" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
      </div>
    </div>
  );
}

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
};

function Text({ label, value, onChange, error, ...rest }: InputProps) {
  const id = useId();
  return (
    <div>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className="field-input" value={value} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} {...rest} />
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

function Money({ label, value, onChange, error }: InputProps) {
  return (
    <Text
      label={label}
      inputMode="numeric"
      value={value ? Number(value).toLocaleString("en-US") : ""}
      onChange={(v) => onChange(v.replace(/[^\d]/g, ""))}
      error={error}
      placeholder="$"
    />
  );
}

function TextArea({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <div>
      <label className="field-label">
        {label}
        <textarea className="field-input mt-1 min-h-24 font-normal" value={value} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} maxLength={1000} />
      </label>
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

function Select({ label, value, onChange, options, error }: { label: string; value: string; onChange: (v: string) => void; options: Record<string, string>; error?: string }) {
  return (
    <div>
      <label className="field-label">
        {label}
        <select className="field-input mt-1 font-normal" value={value} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)}>
          {Object.entries(options).map(([k, v]) => (
            <option key={k} value={k} disabled={k === ""}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {error && <p className="field-error">{error.startsWith("Invalid option") ? "Please choose one" : error}</p>}
    </div>
  );
}

function Repeater<T>({
  title,
  addLabel,
  items,
  onChange,
  blank,
  render,
}: {
  title: string;
  addLabel: string;
  items: T[];
  onChange: (items: T[]) => void;
  blank: T;
  render: (item: T, index: number, set: (v: T) => void) => React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      {title && <p className="font-medium text-ink">{title}</p>}
      {items.map((item, i) => (
        <div key={i} className="relative rounded-box border border-line bg-tint p-4 pt-8">
          <button
            type="button"
            className="absolute right-3 top-2 text-base font-medium text-soft hover:text-red-700"
            onClick={() => onChange(items.filter((_, j) => j !== i))}
          >
            Remove
          </button>
          {render(item, i, (v) => onChange(items.map((x, j) => (j === i ? v : x))))}
        </div>
      ))}
      <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => onChange([...items, blank])}>
        + {addLabel}
      </button>
    </div>
  );
}

function Summary({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <div>
        <dt className="text-soft">{label}</dt>
        <dd className="font-medium text-ink">{value}</dd>
      </div>
      <button type="button" onClick={onEdit} className="text-base font-semibold text-link hover:underline">
        Edit
      </button>
    </div>
  );
}
