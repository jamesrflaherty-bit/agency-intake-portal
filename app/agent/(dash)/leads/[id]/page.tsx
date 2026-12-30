import Link from "next/link";
import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { audit, getLead, LEAD_STATUSES, listConsents, listNotes, SOURCE_LABELS, statusLabel } from "@/lib/leads";
import { listMessages } from "@/lib/notify/nurture";
import { formatDate, formatDateTime, formatPhone, usd } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { LifeBars } from "@/components/LifeBars";
import type { LifeResult } from "@/lib/calc/life";
import { PhoneIcon } from "@/components/SiteChrome";
import { callQueue, leadAsk, waitingSince, waitTime } from "@/lib/call-queue";
import { addNoteAction, stopMessagesAction, updateContactAction, updateDatesAction, updateStatusAction } from "../../actions";
import { needsCall, systemsForLead, SYSTEM_LABELS, prettyDate } from "@/lib/septic";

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

  const ask = leadAsk(lead, productLabel);
  const waiting = callQueue([lead], new Set(systems.some((s) => needsCall(s)) ? [lead.id] : [])).length > 0 ? waitTime(waitingSince(lead), new Date()) : null;
  const last = lead.estimates[lead.estimates.length - 1];
  // Asking for a visit sends the same estimate again. Show each one once, newest first.
  const shown = lead.estimates.filter((e, i, all) => !e.ref || !all.slice(i + 1).some((later) => later.ref === e.ref)).reverse();

  return (
    <div className="space-y-6">
      <Link href="/agent" className="link block w-fit">All leads</Link>

      <section className="rounded-box border border-line bg-white">
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{lead.firstName} {lead.lastName}</h1>
            {(ask.what || ask.value) && (
              <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-xl">
                {ask.what && <span>{ask.what}</span>}
                {ask.value && <strong className="text-2xl tabular-nums">{ask.value}</strong>}
              </p>
            )}
            {waiting && (
              <p className="mt-2 text-lg font-semibold text-[#8f1f18]">
                {ask.visit
                  ? waiting.unit ? `Asked for a visit ${waiting.amount} ${waiting.unit} ago` : "Just asked for a visit"
                  : waiting.unit ? `Waiting ${waiting.amount} ${waiting.unit} to hear from you` : "Just came in"}
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              {lead.phone && (
                <a className="btn-primary" href={`tel:+1${lead.phone}`}>
                  <PhoneIcon /> Call <span className="tabular-nums">{formatPhone(lead.phone)}</span>
                </a>
              )}
              {lead.phone && lead.smsConsent && !lead.smsOptOut && <a className="btn-secondary" href={`sms:+1${lead.phone}`}>Text</a>}
              <a className={`${lead.phone ? "btn-secondary" : "btn-primary"} min-w-0`} href={`mailto:${lead.email}`}>Email <span className="truncate font-medium">{lead.email}</span></a>
            </div>
            <p className="mt-4 text-base text-soft">
              {lead.address && <span className="block text-ink">{lead.address}</span>}
              Came in {formatDateTime(lead.createdAt, tz)} from the {SOURCE_LABELS[lead.source].toLowerCase()}
              {last?.timeline ? `. Timeline: ${last.timeline}` : ""}
            </p>
          </div>
          <form key={lead.status} action={updateStatusAction} className="self-start rounded-box bg-tint p-4 lg:w-72">
            <input type="hidden" name="leadId" value={lead.id} />
            <label className="field-label" htmlFor="lead-status">Status</label>
            <div className="mb-3"><StatusBadge status={lead.status} /></div>
            <select id="lead-status" name="status" defaultValue={lead.status} className="field-input">
              {LEAD_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
            <button className="btn-secondary mt-3 w-full">Save status</button>
          </form>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {shown.length > 0 && (
            <Section title={shown.length > 1 ? "Estimates they sent" : "Estimate they sent"}>
              {shown.map((e, i) => (
                <div key={`${e.ref}-${i}`} className="border-b border-line py-3 first:pt-0 last:border-0">
                  <p className="text-xl font-bold text-ink">
                    {e.project}: {usd(e.low)}–{usd(e.high)}
                    {e.kind === "visit" && <span className="block text-[#8f1f18]">Asked for a visit</span>}
                    {e.outsideServiceArea && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-base font-medium text-amber-900">Outside service area</span>}
                  </p>
                  <p className="text-base text-soft">
                    {formatDateTime(e.at, tz)}. Ref {e.ref}{e.timeline ? `. Timeline: ${e.timeline}` : ""}{e.zip ? `. ZIP ${e.zip}` : ""}
                  </p>
                  {e.summary && i === 0 && (
                    <details className="mt-2" open>
                      <summary className="cursor-pointer text-base font-medium text-link">What they chose</summary>
                      <pre className="mt-2 whitespace-pre-wrap rounded-box bg-tint p-3 font-sans text-base text-ink">{e.summary}</pre>
                    </details>
                  )}
                </div>
              ))}
            </Section>
          )}

          {systems.length > 0 && (
            <Section title="Septic system">
              {systems.map((sy) => (
                <div key={sy.id} className="border-b border-line py-2 last:border-0">
                  <Row k="Type" v={SYSTEM_LABELS[sy.systemType]} />
                  <Row k="Address" v={`${sy.address || "Not given"}${sy.county ? ` (${sy.county} County)` : ""}`} />
                  <Row k="Service every" v={`${sy.intervalMonths} months`} />
                  <Row k="Last service" v={sy.lastServiceDate ? prettyDate(sy.lastServiceDate) : "Unknown"} />
                  <Row k="Next due" v={sy.nextDueDate ? prettyDate(sy.nextDueDate) : "Not given"} />
                  {sy.openReports.map((r) => <Row key={r.id} k="Health dept. report" v={`Not filed yet. Due ${prettyDate(r.dueDate)}`} />)}
                  <Link href="/agent/systems" className="mt-2 inline-block text-base link">Open the systems board</Link>
                </div>
              ))}
            </Section>
          )}

          {cfg.features.insurance && !lead.intake && lead.calc.length > 0 && (
            <div className="card text-soft">No intake form yet. They used a calculator. Call them, or send them to <a href="/intake" className="link">the questions page</a>.</div>
          )}

          {lead.intake && (
            <>
              <Section title="About">
                <Row k="Date of birth" v={intake.contact?.dateOfBirth ? `${formatDate(intake.contact.dateOfBirth + "T12:00:00Z", "UTC")}${age(intake.contact.dateOfBirth)}` : "Not given"} />
                <Row k="Location" v={`${intake.contact?.state ?? ""} ${intake.contact?.zip ?? ""}`} />
                <Row k="Prefers" v={intake.contact?.contactPreference ?? "Not given"} />
                <Row k="Marital status" v={intake.household?.maritalStatus ?? "Not given"} />
                {intake.household?.spouseName && <Row k="Spouse / partner" v={`${intake.household.spouseName}${age(intake.household.spouseDateOfBirth)}`} />}
                <Row k="Dependents" v={intake.household?.dependents?.map((d) => `${d.firstName} (${d.age})`).join(", ") || "None"} />
                <Row k="Household income" v={intake.household?.householdIncome ? usd(intake.household.householdIncome) : "Not given"} />
                <Row k="Occupation" v={intake.household?.occupation || "Not given"} />
              </Section>

              <Section title="Goals">
                <Row k="Interested in" v={intake.goals?.interests?.map((i) => productLabel[i] ?? i).join(", ") || "Not given"} />
                <Row k="Coverage in mind" v={intake.goals?.desiredCoverage ? usd(intake.goals.desiredCoverage) : "Not given"} />
                <Row k="Monthly budget" v={intake.goals?.monthlyBudget ? usd(intake.goals.monthlyBudget) : "Not given"} />
                <Row k="Timeline" v={TIMELINE[intake.goals?.timeline ?? ""] ?? "Not given"} />
                {intake.goals?.notes && <Row k="Notes" v={intake.goals.notes} />}
              </Section>

              <Section title="Current coverage">
                {intake.existingCoverage?.policies?.length ? (
                  intake.existingCoverage.policies.map((p, i) => (
                    <Row key={i} k={POLICY_TYPES[p.type] ?? p.type} v={`${p.carrier || "Unknown company"}, ${p.faceAmount ? usd(p.faceAmount) : "amount unknown"}${p.throughEmployer ? ", through employer" : ""}`} />
                  ))
                ) : (
                  <p className="text-soft">None reported</p>
                )}
              </Section>

              <Section title="Beneficiaries">
                {intake.beneficiaries?.beneficiaries?.length ? (
                  intake.beneficiaries.beneficiaries.map((b, i) => <Row key={i} k={`${b.name} (${b.relationship})`} v={`${b.percent}%`} />)
                ) : (
                  <p className="text-soft">None listed</p>
                )}
              </Section>

              <Section title="Health">
                {Object.entries(intake.health?.answers ?? {})
                  .filter(([k]) => !k.endsWith("_details"))
                  .map(([k, v]) => (
                    <Row key={k} k={questionLabel[k] ?? k} v={`${v}${intake.health?.answers?.[`${k}_details`] ? `: ${intake.health.answers[`${k}_details`]}` : ""}`} />
                  ))}
                {(intake.health?.heightFeet || intake.health?.weightLbs) && (
                  <Row k="Height / weight" v={`${intake.health?.heightFeet ?? "?"}′${intake.health?.heightInches ?? 0}″, ${intake.health?.weightLbs ?? "?"} lbs`} />
                )}
              </Section>

              <Section title="Consent record">
                <p className="text-base text-soft">Agreed {intake.consents?.at ? formatDateTime(intake.consents.at, tz) : ""}:</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-base text-soft">
                  {intake.consents?.accepted?.map((c) => <li key={c.id}>{c.text}</li>)}
                  {intake.consents?.sms && <li>SMS: {intake.consents.sms.text}</li>}
                </ul>
              </Section>
            </>
          )}

          {lead.calc.length > 0 && (
            <Section title="Calculator results">
              {lead.calc.map((c, i) => (
                <div key={i} className="border-b border-line py-2 last:border-0">
                  <p className="font-medium text-ink">
                    {c.calculator === "life" ? "Life insurance need" : "Retirement gap"} <span className="font-normal text-soft">{formatDateTime(c.at, tz)}</span>
                  </p>
                  {c.calculator === "life" && !!c.result.breakdown && (
                    <div className="my-4"><LifeBars result={c.result as unknown as LifeResult} haveLabel="Insurance and savings they have" /></div>
                  )}
                  <p className="text-base text-soft">
                    {c.calculator === "life"
                      ? `Gap ${usd(Number(c.result.gap))} (income ${usd(c.inputs.annualIncome)}, mortgage ${usd(c.inputs.mortgageBalance)}, ${c.inputs.children} children, existing coverage ${usd(c.inputs.existingCoverage)})`
                      : `Gap ${usd(Number(c.result.monthlyGap))}/mo (age ${c.inputs.currentAge}, retiring at ${c.inputs.retirementAge}, savings ${usd(c.inputs.currentSavings)}, wants ${usd(c.inputs.desiredMonthlyIncome)}/mo)`}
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
              <button className="btn-secondary">Add note</button>
            </form>
            <ul className="mt-4 space-y-3">
              {notes.map((n) => (
                <li key={n.id} className="rounded-box bg-tint p-3 text-base">
                  <p className="whitespace-pre-wrap text-ink">{n.body}</p>
                  <p className="mt-1 text-base text-soft">{n.agentName ?? "Automatic"}, {formatDateTime(n.createdAt, tz)}</p>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Contact details">
            <details>
              <summary className="cursor-pointer text-base font-medium text-link">Edit name, phone or address</summary>
              <form key={`${lead.firstName}|${lead.lastName}|${lead.phone}|${lead.address}`} action={updateContactAction} className="mt-3 space-y-3">
                <input type="hidden" name="leadId" value={lead.id} />
                {([["firstName", "First name", lead.firstName], ["lastName", "Last name", lead.lastName], ["phone", "Phone", lead.phone], ["address", "Address", lead.address]] as const).map(([name, label, value]) => (
                  <label key={name} className="field-label">
                    {label}
                    <input name={name} type={name === "phone" ? "tel" : "text"} defaultValue={value} required={name === "firstName"} className="field-input mt-1 font-normal" />
                  </label>
                ))}
                <p className="text-base text-soft">A new phone number won&apos;t get texts until they agree to texts for it.</p>
                <button className="btn-secondary">Save contact details</button>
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
                <p className="text-base text-soft">
                  Used in your monthly report. Left blank, the report uses the estimate midpoint.
                  {cfg.reviews && ` Marking this lead "${cfg.labels.won}" sends a review request ${cfg.reviews.delayHours} hours later.`}
                </p>
                <button className="btn-secondary">Save</button>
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
              <p className="text-base text-soft">Reminders go out each year once the status is &quot;{cfg.labels.won}&quot;.</p>
              <button className="btn-secondary">Save dates</button>
            </form>
          </Section>
          )}

          <Section title="Messages">
            <p className="mb-2 text-base text-soft">
              Email: {lead.emailOptOut ? "opted out" : "on"}. Texts: {lead.smsOptOut ? "opted out" : lead.smsConsent ? "agreed" : "not agreed"}.
            </p>
            {consents.length > 0 && (
              <details className="mb-3 text-base text-soft">
                <summary className="cursor-pointer">Text consent record</summary>
                <ul className="mt-1 space-y-1">
                  {consents.map((c, i) => <li key={i}>{formatDateTime(c.at, tz)}, {SOURCE_LABELS[c.source]}: “{c.wording}”</li>)}
                </ul>
              </details>
            )}
            {messages.length === 0 ? (
              <p className="text-base text-soft">No automated messages.</p>
            ) : (
              <ul className="space-y-2 text-base">
                {messages.map((m) => (
                  <li key={m.id} className="flex justify-between gap-3">
                    <span className="text-ink">{m.template.replace(/_/g, " ")} <span className="text-soft">({m.channel})</span></span>
                    <span className="text-right text-soft" title={m.detail ?? ""}>
                      {m.status}, {formatDate(m.sent_at ?? m.send_at, tz)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {!(lead.emailOptOut && lead.smsOptOut) && (
              <form action={stopMessagesAction} className="mt-3">
                <input type="hidden" name="leadId" value={lead.id} />
                <button className="text-base font-medium text-red-800 hover:underline">Stop all automated messages</button>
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
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid gap-1 border-b border-line py-2 text-base last:border-0 sm:grid-cols-[200px_1fr] sm:gap-4">
      <span className="text-soft">{k}</span>
      <span className="text-ink">{v}</span>
    </div>
  );
}
