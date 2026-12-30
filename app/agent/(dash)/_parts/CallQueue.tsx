import Link from "@/app/agent/AppLink";
import { PhoneIcon } from "@/components/SiteChrome";
import { leadAsk, waitingSince, waitTime, type Wait } from "@/lib/call-queue";
import { SOURCE_LABELS, statusLabel, type Lead } from "@/lib/leads";
import { getConfig } from "@/config";
import { formatPhone } from "@/lib/format";
import { updateStatusAction } from "../actions";

const LEVEL: Record<Wait["level"], string> = {
  fresh: "text-good",
  today: "text-soon",
  late: "text-late",
};

const SHOWN = 5;

/** The leads page opens here: who to ring next, how long they've waited, and the button to do it. */
export function CallQueue({ queue, now, products }: { queue: Lead[]; now: Date; products: Record<string, string> }) {
  if (!queue.length) {
    return (
      <section>
        <h1 className="title-2">Nobody is waiting on a call</h1>
        <p className="mt-2 text-lg text-soft">New leads show up here first, with how long they&apos;ve been waiting.</p>
      </section>
    );
  }
  const rest = queue.length - SHOWN;
  const crm = getConfig().features.crm, H = crm ? "h2" : "h1";
  return (
    <section id="waiting" className="scroll-mt-6">
      <H className="title-2">
        {queue.length === 1 ? "1 person is waiting to hear from you" : `${queue.length} people are waiting to hear from you`}
      </H>
      <p className="mt-2 text-lg text-soft">The first {crm ? "agent" : "business"} to call back usually wins the {crm ? "client" : "customer"}. Start at the top.</p>
      <ol className="mt-8 divide-y divide-line border-y border-line">
        {queue.slice(0, SHOWN).map((l, i) => <Row key={l.id} l={l} first={i === 0} now={now} products={products} />)}
      </ol>
      {rest > 0 && (
        <details className="mt-3">
          <summary className="link w-fit cursor-pointer">Show {rest} more waiting</summary>
          <ol className="mt-3 divide-y divide-line border-y border-line">
            {queue.slice(SHOWN).map((l) => <Row key={l.id} l={l} first={false} now={now} products={products} />)}
          </ol>
        </details>
      )}
    </section>
  );
}

function Row({ l, first, now, products }: { l: Lead; first: boolean; now: Date; products: Record<string, string> }) {
  const reminder = l.source === "septic_signup" && !l.estimates.length;
  const w = waitTime(waitingSince(l), now);
  const ask = leadAsk(l, products);
  return (
    <li className="grid grid-cols-[5.5rem_1fr] md:grid-cols-[8rem_1fr_auto]">
      <p className={`flex items-baseline gap-1.5 pt-5 leading-none ${LEVEL[w.level]}`}>
        <span className="sr-only">Waiting </span>
        <span className={`figure ${!first ? "text-3xl" : w.amount.length > 2 ? "text-4xl md:text-5xl" : "text-5xl"}`}>{w.amount}</span>
        {w.unit && <span className="text-base">{w.unit}</span>}
      </p>
      <div className="min-w-0 py-5">
        <Link href={`/agent/leads/${l.id}`} className={`-my-2 inline-block py-2 underline-offset-4 hover:underline ${first ? "lead-name" : "text-xl font-strong tracking-[-0.015em]"}`}>
          {l.firstName} {l.lastName}
        </Link>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-3 text-base text-soft">
          <span>{reminder ? "Signed up for reminders, service may be due" : ask.what || SOURCE_LABELS[l.source]}</span>
          {ask.value && <span className="font-strong text-ink">{ask.value}</span>}
        </p>
        {ask.visit && <p className="mt-0.5 text-base font-strong text-late">Asked for a visit</p>}
      </div>
      <div className="col-span-2 flex items-center gap-2 pb-5 md:col-span-1 md:py-5">
        {l.doNotCall ? <span className="grow text-base font-strong text-late md:grow-0">Do not call</span> : l.phone ? (
          <a href={`tel:+1${l.phone}`} className={`${first ? "btn-primary" : "btn-secondary"} grow whitespace-nowrap md:grow-0`} aria-label={`Call ${l.firstName} at ${formatPhone(l.phone)}`}>
            <PhoneIcon /> Call <span className="hidden md:inline">{formatPhone(l.phone)}</span>
          </a>
        ) : (
          <a href={`mailto:${l.email}`} className={`${first ? "btn-primary" : "btn-secondary"} grow md:grow-0`} aria-label={`Email ${l.firstName}`}>Email {l.firstName}</a>
        )}
        <form action={updateStatusAction} className="grow md:grow-0">
          <input type="hidden" name="leadId" value={l.id} />
          <input type="hidden" name="status" value="contacted" />
          <button className="btn-secondary w-full whitespace-nowrap" aria-label={`Mark ${l.firstName} ${l.lastName} as ${statusLabel("contacted").toLowerCase()}`}>
            Mark {statusLabel("contacted").toLowerCase()}
          </button>
        </form>
      </div>
    </li>
  );
}
