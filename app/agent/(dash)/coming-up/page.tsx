import Link from "@/app/agent/AppLink";
import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { comingUp, type Opportunity } from "@/lib/crm";
import { CALL_DAYS, keyDateText, POLICY_LABELS } from "@/lib/crm-rules";
import { formatPhone, usd } from "@/lib/format";
import { daysBetween, prettyDate, today } from "@/lib/septic-dates";
import { PhoneIcon } from "@/components/SiteChrome";
import { handledPolicyAction } from "../crm-actions";

export const metadata = { title: "Coming up" };

const SHOWN = 50;

export default async function ComingUpPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  await requireAgent();
  const cfg = getConfig();
  if (!cfg.features.crm) notFound();
  const todayIso = today(new Date(), cfg.agency.timezone);
  const { now, later } = await comingUp(todayIso);
  const list = (await searchParams).all ? now : now.slice(0, SHOWN);
  const money = now.filter((o) => o.policy.kind === "annuity").reduce((a, o) => a + (o.policy.amount ?? 0), 0);

  return (
    <div className="space-y-14 md:space-y-20">
      <section>
        <h1 className="title-1">
          {now.length === 0 ? "No dates to call about yet" : `${now.length} ${now.length === 1 ? "client has" : "clients have"} a decision coming`}
        </h1>
        <p className="mt-5 max-w-prose text-lg text-soft">
          {now.length === 0 && later.length === 0
            ? "Add the date each annuity guarantee or term policy ends, and clients show up here in time to call them."
            : `Annuities show up ${CALL_DAYS.annuity! / 30} months before the guarantee ends, term life a year before it runs out.`}
          {money > 0 && <> These annuities hold <strong className="font-strong text-ink">{usd(money)}</strong>.</>}
        </p>
        {now.length > 0 && (
          <p className="mt-3 max-w-prose text-base text-soft">
            If someone hasn&apos;t bought or asked about anything in the last 18 months, check the national Do Not Call list before you call, or send a letter instead.
          </p>
        )}
        {now.length === 0 && later.length === 0 && <Link href="/agent/import" className="btn-primary mt-7">Bring in your client list</Link>}
        {now.length > 0 && (
          <ol className="mt-10 divide-y divide-line border-y border-line">
            {list.map((o, i) => <Row key={o.policy.id} o={o} first={i === 0} todayIso={todayIso} />)}
          </ol>
        )}
        {list.length < now.length && <Link href="/agent/coming-up?all=1" className="btn-secondary mt-6">Show {now.length - list.length} more</Link>}
      </section>

      {later.length > 0 && (
        <section>
          <h2 className="title-2">Later</h2>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {later.slice(0, 40).map(({ policy: p, lead }) => (
              <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-6 py-3.5">
                <span><Link href={`/agent/leads/${lead.id}`} className="-my-2.5 inline-block py-2.5 font-strong underline-offset-4 hover:underline">{lead.firstName} {lead.lastName}</Link> <span className="text-soft">{POLICY_LABELS[p.kind]}{p.amount != null && `, ${usd(p.amount)}`}</span></span>
                <span className="text-soft">{prettyDate(p.keyDate)}</span>
              </li>
            ))}
          </ul>
          {later.length > 40 && <p className="mt-3 text-base text-soft">And {later.length - 40} more after that.</p>}
        </section>
      )}
    </div>
  );
}

function Row({ o: { policy: p, lead }, first, todayIso }: { o: Opportunity; first: boolean; todayIso: string }) {
  const d = daysBetween(todayIso, p.keyDate), n = Math.abs(d);
  const months = n >= 90, tone = d < 0 ? "text-late" : d <= 45 ? "text-soon" : "text-good";
  return (
    <li className="grid grid-cols-[6.5rem_1fr] md:grid-cols-[9rem_1fr_auto]">
      <p className={`pt-5 leading-none ${tone}`} aria-label={keyDateText(p, todayIso)}>
        <span className={`figure ${first ? "text-5xl" : "text-3xl"}`}>{months ? Math.round(n / 30.4) : n}</span>
        <span className="mt-1.5 block text-base">{months ? "months" : n === 1 ? "day" : "days"}{d < 0 ? " ago" : ""}</span>
      </p>
      <div className="min-w-0 py-5">
        <Link href={`/agent/leads/${lead.id}`} className={`-my-2.5 inline-block py-2.5 underline-offset-4 hover:underline ${first ? "lead-name" : "text-xl font-strong"}`}>{lead.firstName} {lead.lastName}</Link>
        <p className="mt-0.5 text-base"><span className="font-strong">{p.amount != null && usd(p.amount)}</span> {POLICY_LABELS[p.kind]}{p.carrier && `, ${p.carrier}`}</p>
        <p className="text-base text-soft">{p.kind === "annuity" ? "Guarantee" : "Term"} {d < 0 ? "ended" : "ends"} {prettyDate(p.keyDate)}</p>
      </div>
      <div className="col-span-2 flex items-center gap-2 pb-5 md:col-span-1 md:py-5">
        {lead.doNotCall ? <span className="grow text-base text-late md:grow-0">Do not call</span>
          : lead.phone ? <a href={`tel:+1${lead.phone}`} className={`${first ? "btn-primary" : "btn-secondary"} grow whitespace-nowrap md:grow-0`} aria-label={`Call ${lead.firstName} ${lead.lastName}`}><PhoneIcon /> Call <span className="hidden md:inline">{formatPhone(lead.phone)}</span></a>
          : lead.email ? <a href={`mailto:${lead.email}`} className={`${first ? "btn-primary" : "btn-secondary"} grow md:grow-0`}>Email {lead.firstName}</a> : null}
        <form action={handledPolicyAction} className="grow md:grow-0">
          <input type="hidden" name="policyId" value={p.id} />
          <button className="btn-secondary w-full whitespace-nowrap" aria-label={`Mark ${lead.firstName} ${lead.lastName}'s ${POLICY_LABELS[p.kind].toLowerCase()} as taken care of`}>Taken care of</button>
        </form>
      </div>
    </li>
  );
}
