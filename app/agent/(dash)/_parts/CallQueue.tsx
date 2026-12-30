import Link from "next/link";
import { PhoneIcon } from "@/components/SiteChrome";
import { leadAsk, waitingSince, waitTime, type Wait } from "@/lib/call-queue";
import { SOURCE_LABELS, statusLabel, type Lead } from "@/lib/leads";
import { formatPhone } from "@/lib/format";
import { updateStatusAction } from "../actions";

const LEVEL: Record<Wait["level"], string> = {
  fresh: "bg-[#2e7d4f] text-white",
  today: "bg-[#f0c14b] text-ink",
  late: "bg-[#b3261e] text-white",
};

const SHOWN = 5;

/** The leads page opens here: who to ring next, how long they've waited, and the button to do it. */
export function CallQueue({ queue, now, products }: { queue: Lead[]; now: Date; products: Record<string, string> }) {
  if (!queue.length) {
    return (
      <section className="rounded-box border border-line bg-white p-6">
        <h1 className="text-3xl font-extrabold tracking-tight">Nobody is waiting on a call</h1>
        <p className="mt-2 text-lg text-soft">New leads show up here first, with how long they&apos;ve been waiting.</p>
      </section>
    );
  }
  const rest = queue.length - SHOWN;
  return (
    <section>
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
        {queue.length === 1 ? "1 person is waiting to hear from you" : `${queue.length} people are waiting to hear from you`}
      </h1>
      <p className="mt-2 text-lg text-soft">The first business to call back usually wins the customer. Start at the top.</p>
      <ol className="mt-5 divide-y divide-line overflow-hidden rounded-box border border-line bg-white">
        {queue.slice(0, SHOWN).map((l, i) => <Row key={l.id} l={l} first={i === 0} now={now} products={products} />)}
      </ol>
      {rest > 0 && (
        <details className="mt-3">
          <summary className="link w-fit cursor-pointer">Show {rest} more waiting</summary>
          <ol className="mt-3 divide-y divide-line overflow-hidden rounded-box border border-line bg-white">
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
    <li className="grid grid-cols-[84px_1fr] md:grid-cols-[112px_1fr_auto]">
      <p className={`flex flex-col items-center justify-center px-2 py-4 text-center leading-none ${LEVEL[w.level]}`}>
        <span className="sr-only">Waiting </span>
        <span className={`font-extrabold tabular-nums ${first ? "text-4xl" : "text-3xl"}`}>{w.amount}</span>
        {w.unit && <span className="mt-1 text-base font-semibold">{w.unit}</span>}
      </p>
      <div className="min-w-0 px-4 py-4">
        <Link href={`/agent/leads/${l.id}`} className={`font-bold underline-offset-4 hover:underline ${first ? "text-2xl" : "text-xl"}`}>
          {l.firstName} {l.lastName}
        </Link>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-3 text-lg">
          <span>{reminder ? "Signed up for reminders, service may be due" : ask.what || SOURCE_LABELS[l.source]}</span>
          {ask.value && <span className="font-bold tabular-nums">{ask.value}</span>}
        </p>
        {ask.visit && <p className="mt-0.5 text-base font-semibold text-[#8f1f18]">Asked for a visit</p>}
      </div>
      <div className="col-span-2 flex items-center gap-2 px-4 pb-4 pt-3 md:col-span-1 md:py-4 md:pl-0">
        {l.phone ? (
          <a href={`tel:+1${l.phone}`} className="btn-primary grow whitespace-nowrap md:grow-0" aria-label={`Call ${l.firstName} at ${formatPhone(l.phone)}`}>
            <PhoneIcon /> Call <span className="hidden tabular-nums md:inline">{formatPhone(l.phone)}</span>
          </a>
        ) : (
          <a href={`mailto:${l.email}`} className="btn-primary grow md:grow-0" aria-label={`Email ${l.firstName}`}>Email {l.firstName}</a>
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
