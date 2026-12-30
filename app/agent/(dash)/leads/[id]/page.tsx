import Link from "next/link";
import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { audit, getLead, LEAD_STATUSES, listConsents, listNotes, SOURCE_LABELS, statusLabel } from "@/lib/leads";
import { listMessages } from "@/lib/notify/nurture";
import { formatDate, formatDateTime, formatPhone, usd } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { addNoteAction, stopMessagesAction, updateContactAction, updateDatesAction, updateStatusAction } from "../../actions";
import { systemsForLead, SYSTEM_LABELS, prettyDate } from "@/lib/septic";

type Intake = {
  contact?: { dateOfBirth?: string; state?: string; zip?: string; contactPreference?: string };
  household?: { maritalStatus?: string; spouseName?: string; spouseDateOfBirth?: string; dependents?: { firstName: string; age: number }[]; householdIncome?: number | null; occupation?: string };
  goals?: { interests?: string[]; desiredCoverage?: number | null; monthlyBudget?: number | null; timeline?: string; notes?: string };
  existingCoverage?: { policies?: { type: string; carrier?: string; faceAmount?: number | null; throughEmployer?: boolean }[] };
  beneficiaries?: { beneficiaries?: { name: string; relationship: string; percent: number }[] };
  health?: { answers?: Record<string, string>; heightFeet?: number | ""; heightInches?: number | ""; weightLbs?: number | "" };
  consents?: { at?: string; accepted?: { id: string; text: string }[]; sms?: { text: string } | null };
};

const POLICY_TYPES: Record<string, string> = { term_life: "Term life", whole_life: "Whole life", universal_life: "Universal life", group_life: "Group / through work", annuity: "Annuity", other: "Other" };
const TIMELINE: Record<string, string> = { asap: "As soon as possible", "1_3_months": "1–3 months", researching: "Just researching" };

function age(dob?: string) {
  if (!dob) return "";
  const d = new Date(dob);
  const n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return ` (age ${a})`;
}

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const agent = await requireAgent();
  const { id } = await params;
  const { error } = await searchParams;
  const lead = await getLead(id);
  if (!lead) notFound();
  await audit(agent.id, "viewed_lead", lead.id);
  const cfg = getConfig();
  const [notes, messages, consents, systems] = await Promise.all([
    listNotes(lead.id),
    listMessages(lead.id),
    listConsents(lead.id),
    cfg.features.septic ? systemsForLead(lead.id) : Promise.resolve([]),
  ]);
  const tz = cfg.agency.timezone;
  const intake = (lead.intake ?? {}) as Intake;
  const productLabel = Object.fromEntries(cfg.products.map((p) => [p.id, p.label]));
  const questionLabel = Object.fromEntries(cfg.intake.healthQuestions.map((q) => [q.id, q.label]));

  return (
    <div className="space-y-6">
      <Link href="/agent" className="text-sm font-medium text-brand hover:underline">← All leads</Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{lead.firstName} {lead.lastName}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {SOURCE_LABELS[lead.source]} · added {formatDateTime(lead.createdAt, tz)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {lead.phone && <a className="btn-secondary px-3 py-2 text-sm" href={`tel:+1${lead.phone}`}>Call {formatPhone(lead.phone)}</a>}
            {lead.phone && lead.smsConsent && <a className="btn-secondary px-3 py-2 text-sm" href={`sms:+1${lead.phone}`}>Text</a>}
            <a className="btn-secondary px-3 py-2 text-sm" href={`mailto:${lead.email}`}>Email {lead.email}</a>
          </div>
          {lead.address && <p className="mt-2 text-sm text-slate-600">{lead.address}</p>}
        </div>
        <form key={lead.status} action={updateStatusAction} className="flex items-end gap-2">
          <input type="hidden" name="leadId" value={lead.id} />
          <label className="field-label">
            Status <StatusBadge status={lead.status} />
            <select name="status" defaultValue={lead.status} className="field-input mt-1 font-normal">
              {LEAD_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
          </label>
          <button className="btn-primary px-4 py-2.5">Save</button>
        </form>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {lead.estimates.length > 0 && (
            <Section title="Estimator">
              {[...lead.estimates].reverse().map((e, i) => (
                <div key={`${e.ref}-${i}`} className="border-b border-slate-100 py-3 first:pt-0 last:border-0">
                  <p className="font-semibold text-slate-900">
                    {e.kind === "visit" ? "Requested an on-site visit · " : ""}
                    {e.project}: {usd(e.low)}–{usd(e.high)}
                    {e.outsideServiceArea && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900">Outside service area</span>}
                  </p>
                  <p className="text-sm text-slate-500">
                    Ref {e.ref} · {formatDateTime(e.at, tz)}{e.timeline ? ` · Timeline: ${e.timeline}` : ""}{e.zip ? ` · ZIP ${e.zip}` : ""}
                  </p>
                  {e.summary && i === 0 && (
                    <details className="mt-2" open>
                      <summary className="cursor-pointer text-sm font-medium text-brand">What they chose</summary>
                      <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-sm text-slate-700">{e.summary}</pre>
                    </details>
                  )}
                </div>
              ))}
            </Section>
          )}

          {systems.length > 0 && (
            <Section title="Septic system">
              {systems.map((sy) => (
                <div key={sy.id} className="border-b border-slate-100 py-2 last:border-0">
                  <Row k="Type" v={SYSTEM_LABELS[sy.systemType]} />
                  <Row k="Address" v={`${sy.address || "—"}${sy.county ? ` (${sy.county} County)` : ""}`} />
                  <Row k="Service every" v={`${sy.intervalMonths} months`} />
                  <Row k="Last service" v={sy.lastServiceDate ? prettyDate(sy.lastServiceDate) : "Unknown"} />
                  <Row k="Next due" v={sy.nextDueDate ? prettyDate(sy.nextDueDate) : "—"} />
                  {sy.openReports.map((r) => <Row key={r.id} k="Health dept. report" v={`Not filed yet. Due ${prettyDate(r.dueDate)}`} />)}
                  <Link href="/agent/systems" className="mt-2 inline-block text-sm font-medium text-brand hover:underline">Open the systems board →</Link>
                </div>
              ))}
            </Section>
          )}

          {cfg.features.insurance && !lead.intake && lead.calc.length > 0 && (
            <div className="card text-slate-600">No intake form yet. They used a calculator. Send them to <code className="rounded bg-slate-100 px-1">/intake</code> or call.</div>
          )}

          {lead.intake && (
            <>
              <Section title="About">
                <Row k="Date of birth" v={intake.contact?.dateOfBirth ? `${formatDate(intake.contact.dateOfBirth + "T12:00:00Z", "UTC")}${age(intake.contact.dateOfBirth)}` : "—"} />
                <Row k="Location" v={`${intake.contact?.state ?? ""} ${intake.contact?.zip ?? ""}`} />
                <Row k="Prefers" v={intake.contact?.contactPreference ?? "—"} />
                <Row k="Marital status" v={intake.household?.maritalStatus ?? "—"} />
                {intake.household?.spouseName && <Row k="Spouse / partner" v={`${intake.household.spouseName}${age(intake.household.spouseDateOfBirth)}`} />}
                <Row k="Dependents" v={intake.household?.dependents?.map((d) => `${d.firstName} (${d.age})`).join(", ") || "None"} />
                <Row k="Household income" v={intake.household?.householdIncome ? usd(intake.household.householdIncome) : "—"} />
                <Row k="Occupation" v={intake.household?.occupation || "—"} />
              </Section>

              <Section title="Goals">
                <Row k="Interested in" v={intake.goals?.interests?.map((i) => productLabel[i] ?? i).join(", ") || "—"} />
                <Row k="Coverage in mind" v={intake.goals?.desiredCoverage ? usd(intake.goals.desiredCoverage) : "—"} />
                <Row k="Monthly budget" v={intake.goals?.monthlyBudget ? usd(intake.goals.monthlyBudget) : "—"} />
                <Row k="Timeline" v={TIMELINE[intake.goals?.timeline ?? ""] ?? "—"} />
                {intake.goals?.notes && <Row k="Notes" v={intake.goals.notes} />}
              </Section>

              <Section title="Current coverage">
                {intake.existingCoverage?.policies?.length ? (
                  intake.existingCoverage.policies.map((p, i) => (
                    <Row key={i} k={POLICY_TYPES[p.type] ?? p.type} v={`${p.carrier || "Unknown company"} · ${p.faceAmount ? usd(p.faceAmount) : "amount unknown"}${p.throughEmployer ? " · through employer" : ""}`} />
                  ))
                ) : (
                  <p className="text-slate-500">None reported</p>
                )}
              </Section>

              <Section title="Beneficiaries">
                {intake.beneficiaries?.beneficiaries?.length ? (
                  intake.beneficiaries.beneficiaries.map((b, i) => <Row key={i} k={`${b.name} (${b.relationship})`} v={`${b.percent}%`} />)
                ) : (
                  <p className="text-slate-500">None listed</p>
                )}
              </Section>

              <Section title="Health">
                {Object.entries(intake.health?.answers ?? {})
                  .filter(([k]) => !k.endsWith("_details"))
                  .map(([k, v]) => (
                    <Row key={k} k={questionLabel[k] ?? k} v={`${v}${intake.health?.answers?.[`${k}_details`] ? ` — ${intake.health.answers[`${k}_details`]}` : ""}`} />
                  ))}
                {(intake.health?.heightFeet || intake.health?.weightLbs) && (
                  <Row k="Height / weight" v={`${intake.health?.heightFeet ?? "?"}′${intake.health?.heightInches ?? 0}″ · ${intake.health?.weightLbs ?? "?"} lbs`} />
                )}
              </Section>

              <Section title="Consent record">
                <p className="text-sm text-slate-600">Agreed {intake.consents?.at ? formatDateTime(intake.consents.at, tz) : ""}:</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
                  {intake.consents?.accepted?.map((c) => <li key={c.id}>{c.text}</li>)}
                  {intake.consents?.sms && <li>SMS: {intake.consents.sms.text}</li>}
                </ul>
              </Section>
            </>
          )}

          {lead.calc.length > 0 && (
            <Section title="Calculator results">
              {lead.calc.map((c, i) => (
                <div key={i} className="border-b border-slate-100 py-2 last:border-0">
                  <p className="font-medium text-slate-800">
                    {c.calculator === "life" ? "Life insurance need" : "Retirement gap"} · {formatDateTime(c.at, tz)}
                  </p>
                  <p className="text-sm text-slate-600">
                    {c.calculator === "life"
                      ? `Gap ${usd(Number(c.result.gap))} (income ${usd(c.inputs.annualIncome)}, mortgage ${usd(c.inputs.mortgageBalance)}, ${c.inputs.children} children, existing coverage ${usd(c.inputs.existingCoverage)})`
                      : `Gap ${usd(Number(c.result.monthlyGap))}/mo (age ${c.inputs.currentAge} → ${c.inputs.retirementAge}, savings ${usd(c.inputs.currentSavings)}, wants ${usd(c.inputs.desiredMonthlyIncome)}/mo)`}
                  </p>
                </div>
              ))}
            </Section>
          )}
        </div>

        <aside className="space-y-6">
          <Section title="Notes">
            <form action={addNoteAction} className="space-y-2">
              <input type="hidden" name="leadId" value={lead.id} />
              <textarea name="body" required maxLength={4000} className="field-input min-h-20" placeholder="Add a note…" />
              {error && <p className="field-error">{error}</p>}
              <button className="btn-secondary px-4 py-2 text-sm">Add note</button>
            </form>
            <ul className="mt-4 space-y-3">
              {notes.map((n) => (
                <li key={n.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                  <p className="whitespace-pre-wrap text-slate-800">{n.body}</p>
                  <p className="mt-1 text-xs text-slate-500">{n.agentName ?? "Automatic"} · {formatDateTime(n.createdAt, tz)}</p>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Contact details">
            <details>
              <summary className="cursor-pointer text-sm font-medium text-brand">Edit name, phone or address</summary>
              <form key={`${lead.firstName}|${lead.lastName}|${lead.phone}|${lead.address}`} action={updateContactAction} className="mt-3 space-y-3">
                <input type="hidden" name="leadId" value={lead.id} />
                {([["firstName", "First name", lead.firstName], ["lastName", "Last name", lead.lastName], ["phone", "Phone", lead.phone], ["address", "Address", lead.address]] as const).map(([name, label, value]) => (
                  <label key={name} className="field-label">
                    {label}
                    <input name={name} type={name === "phone" ? "tel" : "text"} defaultValue={value} required={name === "firstName"} className="field-input mt-1 font-normal" />
                  </label>
                ))}
                <p className="text-xs text-slate-500">A new phone number won&apos;t get texts until they agree to texts for it.</p>
                <button className="btn-secondary px-4 py-2 text-sm">Save contact details</button>
              </form>
            </details>
          </Section>

          {!cfg.features.insurance && (
            <Section title="Job value">
              <form key={`${lead.jobValue}`} action={updateDatesAction} className="space-y-3">
                <input type="hidden" name="leadId" value={lead.id} />
                <label className="field-label">
                  What the job sold for
                  <input name="jobValue" inputMode="decimal" defaultValue={lead.jobValue ?? ""} placeholder={lead.estimateValue ? `Estimate midpoint ${usd(lead.estimateValue)}` : "$"} className="field-input mt-1 font-normal" />
                </label>
                <p className="text-xs text-slate-500">
                  Used in your monthly report. Left blank, the report uses the estimate midpoint.
                  {cfg.reviews && ` Marking this lead "${cfg.labels.won}" sends a review request ${cfg.reviews.delayHours} hours later.`}
                </p>
                <button className="btn-secondary px-4 py-2 text-sm">Save</button>
              </form>
            </Section>
          )}

          {cfg.features.insurance && (
          <Section title="Reminders">
            <form key={`${lead.reviewDate}-${lead.policyAnniversary}`} action={updateDatesAction} className="space-y-3">
              <input type="hidden" name="leadId" value={lead.id} />
              <label className="field-label">
                Annual review date
                <input type="date" name="reviewDate" defaultValue={lead.reviewDate ?? ""} className="field-input mt-1 font-normal" />
              </label>
              <label className="field-label">
                Policy anniversary
                <input type="date" name="policyAnniversary" defaultValue={lead.policyAnniversary ?? ""} className="field-input mt-1 font-normal" />
              </label>
              <p className="text-xs text-slate-500">Reminders go out each year once the status is &quot;{cfg.labels.won}&quot;.</p>
              <button className="btn-secondary px-4 py-2 text-sm">Save dates</button>
            </form>
          </Section>
          )}

          <Section title="Messages">
            <p className="mb-2 text-xs text-slate-500">
              Email {lead.emailOptOut ? "opted out" : "on"} · SMS {lead.smsOptOut ? "opted out" : lead.smsConsent ? "consented" : "no consent"}
            </p>
            {consents.length > 0 && (
              <details className="mb-3 text-xs text-slate-500">
                <summary className="cursor-pointer">Text consent record</summary>
                <ul className="mt-1 space-y-1">
                  {consents.map((c, i) => <li key={i}>{formatDateTime(c.at, tz)}, {SOURCE_LABELS[c.source]}: “{c.wording}”</li>)}
                </ul>
              </details>
            )}
            {messages.length === 0 ? (
              <p className="text-sm text-slate-500">No automated messages.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {messages.map((m) => (
                  <li key={m.id} className="flex justify-between gap-3">
                    <span className="text-slate-700">{m.template.replace(/_/g, " ")} <span className="text-slate-400">({m.channel})</span></span>
                    <span className="text-right text-slate-500" title={m.detail ?? ""}>
                      {m.status} · {formatDate(m.sent_at ?? m.send_at, tz)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {!(lead.emailOptOut && lead.smsOptOut) && (
              <form action={stopMessagesAction} className="mt-3">
                <input type="hidden" name="leadId" value={lead.id} />
                <button className="text-sm font-medium text-red-700 hover:underline">Stop all automated messages</button>
              </form>
            )}
          </Section>
        </aside>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h2 className="mb-3 text-lg font-bold text-slate-900">{title}</h2>
      {children}
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid gap-1 border-b border-slate-100 py-2 text-sm last:border-0 sm:grid-cols-[200px_1fr] sm:gap-4">
      <span className="text-slate-500">{k}</span>
      <span className="text-slate-900">{v}</span>
    </div>
  );
}
