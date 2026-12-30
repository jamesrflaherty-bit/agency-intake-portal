import Link from "@/app/agent/AppLink";
import { PhoneIcon } from "@/components/SiteChrome";
import type { Opportunity } from "@/lib/crm";
import { keyDateText, POLICY_LABELS } from "@/lib/crm-rules";
import { formatPhone, usd } from "@/lib/format";
import { daysBetween, prettyDate } from "@/lib/septic-dates";

/** The day at a glance: the date, and what's on it. */
export function Today({ date, waiting, due, dates, best }: { date: string; waiting: number; due: number; dates: number; best: number }) {
  const parts = [
    dates > 0 && <Link key="d" href="/agent/coming-up" className="link inline-flex min-h-11 items-center">{dates} {dates === 1 ? "client has a date" : "clients have dates"} coming up</Link>,
    waiting > 0 && <a key="w" href="#waiting" className="link inline-flex min-h-11 items-center">{waiting} waiting to hear from you</a>,
    due > 0 && <a key="f" href="#due" className="link inline-flex min-h-11 items-center">{due} {due === 1 ? "follow-up" : "follow-ups"} due</a>,
    best > 0 && <Link key="b" href="/agent?rating=exceptional#leads" className="link inline-flex min-h-11 items-center">{best} exceptional {best === 1 ? "lead" : "leads"}</Link>,
  ].filter(Boolean);
  return (
    <section>
      <h1 className="title-1">{date}</h1>
      {parts.length > 0
        ? <ul className="mt-4 flex flex-wrap gap-x-7 gap-y-1 text-lg">{parts.map((p, i) => <li key={i} className="flex min-h-11 items-center">{p}</li>)}</ul>
        : <p className="mt-4 max-w-prose text-lg text-soft">Nothing is due. A good day to <Link href="/agent/find" className="link">find a new client</Link>.</p>}
    </section>
  );
}

/** The one client whose money or coverage needs a decision soonest. */
export function NextDate({ o: { policy: p, lead }, more, todayIso }: { o: Opportunity; more: number; todayIso: string }) {
  const d = daysBetween(todayIso, p.keyDate), n = Math.abs(d), months = n >= 90;
  const what = p.kind === "annuity" ? "The guarantee" : p.kind === "term" ? "The coverage" : "It";
  return (
    <section aria-labelledby="next-date" className="on-dark -mx-5 bg-panel px-5 py-9 text-white sm:mx-0 sm:rounded-box sm:px-10 sm:py-12">
      <div className="grid gap-x-12 gap-y-7 md:grid-cols-[auto_1fr_auto] md:items-center">
        <p className="flex items-baseline gap-3 text-accent md:block" aria-label={keyDateText(p, todayIso)}>
          <span className="figure block text-7xl leading-none sm:text-8xl">{months ? Math.round(n / 30.4) : n}</span>
          <span className="block text-lg md:mt-2">{months ? "months" : n === 1 ? "day" : "days"}{d < 0 ? " ago" : ""}</span>
        </p>
        <div className="min-w-0">
          <h2 id="next-date"><Link href={`/agent/leads/${lead.id}`} className="lead-name underline-offset-[6px] hover:underline">{lead.firstName} {lead.lastName}</Link></h2>
          <p className="mt-2 text-lg">{POLICY_LABELS[p.kind]}{p.amount != null && `, ${usd(p.amount)}`}{p.carrier && `, ${p.carrier}`}</p>
          <p className="text-lg opacity-80">{what} {d < 0 ? "ended" : "ends"} {prettyDate(p.keyDate)}.</p>
        </div>
        <div className="flex flex-col gap-3 md:items-stretch">
          {lead.doNotCall ? <span className="text-lg">Do not call</span>
            : lead.phone ? <a href={`tel:+1${lead.phone}`} className="btn whitespace-nowrap bg-white text-brand hover:bg-tint" aria-label={`Call ${lead.firstName} ${lead.lastName}`}><PhoneIcon /> Call {formatPhone(lead.phone)}</a>
            : lead.email ? <a href={`mailto:${lead.email}`} className="btn bg-white text-brand hover:bg-tint">Email {lead.firstName}</a> : null}
          {more > 0 && <Link href="/agent/coming-up" className="flex min-h-11 items-center justify-center text-base underline underline-offset-4">See {more} more</Link>}
        </div>
      </div>
    </section>
  );
}
