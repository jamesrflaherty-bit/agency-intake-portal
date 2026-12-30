import Link from "@/app/agent/AppLink";
import { usd } from "@/lib/format";
import type { Lead } from "@/lib/leads";
import type { FollowUp, LeadTouch, Partner, Policy } from "@/lib/crm";
import { formatDate } from "@/lib/format";
import { RESULT_LABELS, RESULTS } from "@/lib/lead-score";
import { getConfig } from "@/config";
import { keyDateText, openDay, POLICY_KINDS, POLICY_LABELS, worthACall } from "@/lib/crm-rules";
import { addDays, prettyDate } from "@/lib/septic-dates";
import { addFollowUpAction, addPolicyAction, deletePolicyAction, doNotCallAction, handledPolicyAction, logCallAction, referredByAction } from "../crm-actions";
import { FollowUps } from "./FollowUps";

/** Tap how the call went. The next one is set from that, so nobody is forgotten. */
export function Calls({ lead, touches, next, todayIso, tz, error, logged }: { lead: Lead; touches: LeadTouch[]; next?: FollowUp; todayIso: string; tz: string; error?: string; logged: boolean }) {
  return (
    <section id="calls" className="mt-9 max-w-3xl scroll-mt-6">
      <h2 className="title-3">How did the call go?</h2>
      <p className="mt-1 text-base text-soft">Tap one after each call. Your next reminder sets itself.</p>
      {logged && !error && (
        <p role="status" className="mt-3 text-lg text-good">
          Saved.{next ? ` Next: ${next.title.charAt(0).toLowerCase()}${next.title.slice(1)}, ${next.due === todayIso ? "today" : prettyDate(next.due)}.` : " No reminder set."}
        </p>
      )}
      {error && <p role="alert" className="field-error mt-3">{error}</p>}
      <form key={touches.length} action={logCallAction} className="mt-4">
        <input type="hidden" name="leadId" value={lead.id} />
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {RESULTS.map((r) => <button key={r} name="result" value={r} className={`btn-secondary ${r === "not_interested" ? "max-sm:col-span-2" : ""}`}>{RESULT_LABELS[r]}</button>)}
        </div>
        <details className="mt-1" open={!!error}>
          <summary className="link flex min-h-11 w-fit cursor-pointer items-center">Add a note or pick the next date</summary>
          <div className="mt-2 grid gap-4 sm:grid-cols-[1fr_12rem]">
            <label className="field-label">Note<input name="body" maxLength={2000} className="field-input mt-1 font-normal" /></label>
            <label className="field-label">Next date<input type="date" name="on" min={todayIso} className="field-input mt-1 font-normal" /></label>
          </div>
          <p className="mt-2 text-base text-soft">Fill these in first, then tap how it went. A meeting needs a date.</p>
        </details>
      </form>
      {touches.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-y border-line text-base">
          {touches.slice(0, 5).map((t) => <Touched key={t.id} t={t} tz={tz} />)}
        </ul>
      )}
      {touches.length > 5 && (
        <details className="mt-1">
          <summary className="link flex min-h-11 w-fit cursor-pointer items-center">Show {touches.length - 5} earlier</summary>
          <ul className="divide-y divide-line border-y border-line text-base">{touches.slice(5).map((t) => <Touched key={t.id} t={t} tz={tz} />)}</ul>
        </details>
      )}
    </section>
  );
}

function Touched({ t, tz }: { t: LeadTouch; tz: string }) {
  return (
    <li className="py-2.5">
      <span className="flex justify-between gap-4"><span className="font-strong">{RESULT_LABELS[t.result]}</span><span className="text-soft">{formatDate(t.at, tz)}</span></span>
      {t.body && <span className="block whitespace-pre-wrap">{t.body}</span>}
    </li>
  );
}

export function Policies({ lead, policies, todayIso, error }: { lead: Lead; policies: Policy[]; todayIso: string; error?: string }) {
  return (
    <section id="policies" className="scroll-mt-6 border-b border-line py-9">
      <h2 className="title-3 mb-4">Policies and annuities</h2>
      {policies.length > 0 && (
        <ul className="mb-5 divide-y divide-line border-y border-line">
          {policies.map((p) => {
            const hot = worthACall(p, todayIso);
            return (
              <li key={p.id} className="py-4">
                <p className="text-lg font-strong">{POLICY_LABELS[p.kind]}{p.amount != null && <span className="ml-2">{usd(p.amount)}</span>}</p>
                <p className="text-base text-soft">{[p.carrier, p.issueDate && `issued ${prettyDate(p.issueDate)}`].filter(Boolean).join(", ")}</p>
                {p.keyDate && (
                  <p className={`text-base ${!hot ? "text-soft" : p.keyDate < todayIso ? "text-late" : "text-soon"}`}>
                    {keyDateText({ kind: p.kind, keyDate: p.keyDate }, todayIso)}, {prettyDate(p.keyDate)}{p.handled && ". Taken care of"}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-x-5">
                  {p.keyDate && (
                    <form action={handledPolicyAction}>
                      <input type="hidden" name="policyId" value={p.id} />
                      <input type="hidden" name="on" value={p.handled ? "0" : "1"} />
                      <button className="link min-h-11 text-base">{p.handled ? "Put back on the list" : "Mark taken care of"}</button>
                    </form>
                  )}
                  <details className="text-base">
                    <summary className="flex min-h-11 cursor-pointer items-center text-soft">Remove</summary>
                    <form action={deletePolicyAction}>
                      <input type="hidden" name="policyId" value={p.id} />
                      <button className="min-h-11 font-medium text-late underline">Yes, remove it</button>
                    </form>
                  </details>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <details open={!!error || (policies.length === 0 && lead.status === "client")}>
        <summary className="link flex min-h-11 w-fit cursor-pointer items-center">Add a policy or annuity</summary>
        <form action={addPolicyAction} className="mt-3 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="leadId" value={lead.id} />
          <label className="field-label">Type<select name="kind" className="field-input mt-1 font-normal">{POLICY_KINDS.map((k) => <option key={k} value={k}>{POLICY_LABELS[k]}</option>)}</select></label>
          <label className="field-label">Company<input name="carrier" maxLength={120} className="field-input mt-1 font-normal" /></label>
          <label className="field-label">Coverage or deposit<input name="amount" inputMode="decimal" placeholder="$" className="field-input mt-1 font-normal" /></label>
          <label className="field-label">Issue date<input type="date" name="issueDate" className="field-input mt-1 font-normal" /></label>
          <label className="field-label sm:col-span-2">Guarantee or term ends<input type="date" name="keyDate" className="field-input mt-1 font-normal sm:max-w-xs" /></label>
          {error && <p role="alert" className="field-error sm:col-span-2">{error}</p>}
          <p className="text-base text-soft sm:col-span-2">Leave out policy numbers and Social Security numbers.</p>
          <div className="sm:col-span-2"><button className="btn-secondary">Save</button></div>
        </form>
      </details>
    </section>
  );
}

export function LeadFollowUps({ lead, items, todayIso, error }: { lead: Lead; items: FollowUp[]; todayIso: string; error?: string }) {
  return (
    <section id="follow-ups" className="scroll-mt-6 border-b border-line py-9">
      <h2 className="title-3 mb-4">Follow up</h2>
      {items.length > 0 && <div className="mb-5"><FollowUps items={items} todayIso={todayIso} showWho={false} /></div>}
      <form action={addFollowUpAction} className="space-y-3">
        <input type="hidden" name="leadId" value={lead.id} />
        <label className="field-label">When<input type="date" name="due" required defaultValue={openDay(addDays(todayIso, 7), getConfig().openDays)} min={todayIso} className="field-input mt-1 font-normal" /></label>
        <label className="field-label">What<input name="title" maxLength={200} placeholder="Call about the renewal rate" className="field-input mt-1 font-normal" /></label>
        {error && <p role="alert" className="field-error">{error}</p>}
        <button className="btn-secondary">Remind me</button>
      </form>
    </section>
  );
}

export function CallsAndReferral({ lead, partners }: { lead: Lead; partners: Partner[] }) {
  return (
    <section className="border-b border-line py-9">
      <h2 className="title-3 mb-4">Calls and referral</h2>
      <form action={doNotCallAction}>
        <input type="hidden" name="leadId" value={lead.id} />
        <input type="hidden" name="on" value={lead.doNotCall ? "0" : "1"} />
        <p className="text-base text-soft">{lead.doNotCall ? "They asked not to be called." : "If they ask you to stop calling, mark it here."}</p>
        <button className="btn-secondary mt-2">{lead.doNotCall ? "Allow calls again" : "Mark do not call"}</button>
      </form>
      {partners.length > 0 ? (
        <form key={lead.partnerId ?? "none"} action={referredByAction} className="mt-6 space-y-3">
          <input type="hidden" name="leadId" value={lead.id} />
          <label className="field-label">Referred by
            <select name="partnerId" defaultValue={lead.partnerId ?? ""} className="field-input mt-1 font-normal">
              <option value="">Nobody</option>
              {[...partners].sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <button className="btn-secondary">Save</button>
        </form>
      ) : <p className="mt-5 text-base text-soft">Add <Link href="/agent/partners" className="link">referral partners</Link> to record who sent them.</p>}
    </section>
  );
}

/** Ohio's paperwork for life insurance and annuities, in the order it comes up. Checked against the state's rules in December 2026. */
export function OhioSteps() {
  const Rule = ({ n, children }: { n: string; children: string }) => <a className="link whitespace-nowrap" target="_blank" rel="noopener noreferrer" href={`https://codes.ohio.gov/ohio-administrative-code/rule-${n}`} aria-label={`${children}, opens in a new tab`}>{children}</a>;
  return (
    <section className="border-b border-line py-9">
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-6 [&::-webkit-details-marker]:hidden">
          <h2 className="title-3">Ohio steps before you write it</h2>
          <span className="link shrink-0 text-base"><span className="group-open:hidden">Show</span><span className="hidden group-open:inline">Hide</span></span>
        </summary>
        <ol className="mt-4 max-w-prose list-decimal space-y-4 pl-6 text-base marker:text-soft">
          <li><strong className="font-strong">Ask what they already have.</strong> You both sign whether they have any life insurance or annuities now. If they do, read them the replacement notice, both sign it, and leave them a copy. If they do replace one, they generally get 30 days to change their mind. <Rule n="3901-6-05">Rule 3901-6-05</Rule></li>
          <li><strong className="font-strong">For an annuity, get their full picture first.</strong> Age, income, debts, savings, experience with money, and when they&apos;ll need it. Write down why this one fits them. <Rule n="3901-6-13">Rule 3901-6-13</Rule></li>
          <li><strong className="font-strong">If they want one you didn&apos;t recommend,</strong> or won&apos;t answer the questions, have them sign the state&apos;s form that says so.</li>
          <li><strong className="font-strong">Hand over the buyer&apos;s guide and disclosure</strong> by the time they apply. <Rule n="3901-6-14">Rule 3901-6-14</Rule></li>
          <li><strong className="font-strong">If it&apos;s a fraternal company, say so.</strong> Buying makes them a member, and fraternals generally aren&apos;t covered by the state&apos;s guaranty association.</li>
        </ol>
        <p className="mt-4 max-w-prose text-base text-soft">A reminder, not legal advice. Use the insurance company&apos;s own forms, and don&apos;t put health or bank details in the notes here.</p>
      </details>
    </section>
  );
}
