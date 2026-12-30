import Link from "next/link";
import { usd } from "@/lib/format";
import type { Lead } from "@/lib/leads";
import type { FollowUp, Partner, Policy } from "@/lib/crm";
import { keyDateText, POLICY_KINDS, POLICY_LABELS, worthACall } from "@/lib/crm-rules";
import { addDays, prettyDate } from "@/lib/septic-dates";
import { addFollowUpAction, addPolicyAction, deletePolicyAction, doNotCallAction, handledPolicyAction, referredByAction } from "../crm-actions";
import { FollowUps } from "./FollowUps";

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
      <details open={!!error || policies.length === 0}>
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
        <label className="field-label">When<input type="date" name="due" required defaultValue={addDays(todayIso, 7)} min={todayIso} className="field-input mt-1 font-normal" /></label>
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
