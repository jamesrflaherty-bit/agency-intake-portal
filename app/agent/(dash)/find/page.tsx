import Link from "@/app/agent/AppLink";
import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { clientGaps, comingUp, listPartners } from "@/lib/crm";
import { GAPS, mapSearch, PARTNER_KINDS, type Gap } from "@/lib/crm-rules";
import { formatPhone } from "@/lib/format";
import type { Lead } from "@/lib/leads";
import { today } from "@/lib/septic-dates";
import { PhoneIcon } from "@/components/SiteChrome";
import { addPartnersAction } from "../crm-actions";

export const metadata = { title: "Find leads" };

const ASK: Record<Gap, { title: (n: number) => string; ask: string }> = {
  life_no_annuity: { title: (n) => `${n} with life insurance and no annuity`, ask: "Do you have a CD coming due, or savings you won't need for several years?" },
  annuity_no_life: { title: (n) => `${n} with an annuity and no life insurance`, ask: "If something happened to you, what would pay the final bills?" },
  nothing_on_file: { title: (n) => `${n} with nothing written down yet`, ask: "What coverage do you have today, and when does it end?" },
};

export default async function FindLeadsPage({ searchParams }: { searchParams: Promise<{ town?: string }> }) {
  await requireAgent();
  const cfg = getConfig();
  if (!cfg.features.crm) notFound();
  const sp = await searchParams;
  const [gaps, partners, coming] = await Promise.all([clientGaps(), listPartners(), comingUp(today(new Date(), cfg.agency.timezone))]);
  const town = cfg.towns.find((t) => t === sp.town) ?? cfg.towns[0] ?? "";
  const people = GAPS.reduce((a, g) => a + gaps[g].length, 0), waiting = partners.filter((p) => p.stage === "to_contact").length;

  return (
    <div className="space-y-14 md:space-y-20">
      <section>
        <h1 className="title-1">{people > 0 ? `${people} ${people === 1 ? "client" : "clients"} you could help with more` : "Find your next client"}</h1>
        <p className="mt-5 max-w-prose text-lg text-soft">
          {people > 0
            ? "They already know you. This only counts what's written down here, so check before you call. Set a reminder on someone and they leave this list for six months."
            : "Once your client list is in, people who have one kind of coverage and not the other show up here."}
        </p>
        <div className="mt-7 flex flex-wrap gap-2">
          {people === 0 && <Link href="/agent/import" className="btn-primary">Bring in your client list</Link>}
          {coming.now.length > 0 && <Link href="/agent/coming-up" className="btn-secondary">See the {coming.now.length === 1 ? "date" : `${coming.now.length} dates`} coming up</Link>}
        </div>
        {people > 0 && (
          <div className="mt-10 divide-y divide-line border-y border-line">
            {GAPS.filter((g) => gaps[g].length).map((g, i) => (
              <details key={g} open={i === 0} className="group">
                <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 py-5 [&::-webkit-details-marker]:hidden">
                  <span><span className="block text-xl font-strong">{ASK[g].title(gaps[g].length)}</span><span className="mt-1 block text-base text-soft">Ask: &ldquo;{ASK[g].ask}&rdquo;</span></span>
                  <span className="link shrink-0 text-base"><span className="group-open:hidden">Show</span><span className="hidden group-open:inline">Hide</span></span>
                </summary>
                <ul className="divide-y divide-line border-t border-line">{gaps[g].slice(0, 25).map((l) => <Person key={l.id} l={l} />)}</ul>
                {gaps[g].length > 25 && <p className="border-t border-line py-4 text-base text-soft">And {gaps[g].length - 25} more. They move up as you work through these.</p>}
              </details>
            ))}
          </div>
        )}
      </section>

      <section id="businesses" className="scroll-mt-6">
        <h2 className="title-2">Businesses that meet them first</h2>
        <p className="mt-3 max-w-prose text-lg text-soft">
          {partners.length > 0 ? <>You have <Link href="/agent/partners" className="link">{partners.length} on your list</Link>{waiting > 0 && `, ${waiting} still to introduce yourself to`}. </> : null}
          Pick a town, look on the map, and add the ones worth a visit.
        </p>
        {cfg.towns.length > 0 && (
          <nav aria-label="Town" className="mt-6 flex flex-wrap gap-2">
            {cfg.towns.map((t) => <Link key={t} href={`/agent/find?town=${encodeURIComponent(t)}#businesses`} aria-current={t === town ? "true" : undefined} className={t === town ? "btn bg-ink text-white" : "btn-secondary"}>{t}</Link>)}
          </nav>
        )}
        <ul className="mt-8 divide-y divide-line border-y border-line">
          {PARTNER_KINDS.map((k) => {
            const have = partners.filter((p) => p.kind === k.kind).length;
            return (
              <li key={k.id} className="grid gap-x-10 gap-y-4 py-6 lg:grid-cols-[1fr_auto] lg:items-start">
                <div className="max-w-prose">
                  <h3 className="text-xl font-strong">{k.label}{have > 0 && <span className="ml-2 text-base font-normal text-soft">{have} on your list</span>}</h3>
                  <p className="mt-1 text-base">{k.why}</p>
                  <p className="mt-1 text-base text-soft">Ask: &ldquo;{k.ask}&rdquo;</p>
                </div>
                <a href={mapSearch(k.search, town, cfg.agency.defaultState)} target="_blank" rel="noopener noreferrer" className="btn-secondary w-fit whitespace-nowrap" aria-label={`Look for ${k.label.toLowerCase()} near ${town} on Google Maps, opens in a new tab`}>Look near {town}</a>
              </li>
            );
          })}
        </ul>
        <form action={addPartnersAction} className="card mt-8 grid gap-4 sm:grid-cols-2">
          <h3 className="text-lg font-strong sm:col-span-2">Found one? Add it</h3>
          <In name="name" label="Business name" required maxLength={160} />
          <label className="field-label">Type<select name="kind" className="field-input mt-1 font-normal">{PARTNER_KINDS.map((k) => <option key={k.id}>{k.kind}</option>)}</select></label>
          <In name="phone" label="Phone" type="tel" />
          <In key={town} name="city" label="Town" defaultValue={town} maxLength={80} />
          <div className="sm:col-span-2"><button className="btn-secondary">Add to your list</button></div>
        </form>
      </section>
    </div>
  );
}

function Person({ l }: { l: Lead }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
      <Link href={`/agent/leads/${l.id}#follow-ups`} className="flex min-h-11 items-center text-lg font-strong underline-offset-4 hover:underline">{l.firstName} {l.lastName}</Link>
      {l.doNotCall ? <span className="text-base text-late">Do not call</span>
        : l.phone ? <a href={`tel:+1${l.phone}`} className="btn-secondary whitespace-nowrap" aria-label={`Call ${l.firstName} ${l.lastName}`}><PhoneIcon /> {formatPhone(l.phone)}</a>
        : l.email ? <a href={`mailto:${l.email}`} className="btn-secondary">Email {l.firstName}</a> : null}
    </li>
  );
}

function In({ label, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="field-label">{label}<input className="field-input mt-1 font-normal" {...rest} /></label>;
}
