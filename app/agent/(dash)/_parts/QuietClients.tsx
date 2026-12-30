import Link from "@/app/agent/AppLink";
import { PhoneIcon } from "@/components/SiteChrome";
import { heldProducts, type QuietClient } from "@/lib/crm";
import type { ScorePolicy } from "@/lib/lead-score";
import { formatPhone } from "@/lib/format";
import { addDays } from "@/lib/septic-dates";
import { addFollowUpAction } from "../crm-actions";
import { RatingBars } from "./Rating";

function lastText(last: Date | null, now: Date) {
  if (!last) return "No calls written down yet";
  const d = Math.floor((now.getTime() - last.getTime()) / 86400_000), m = Math.round(d / 30.4), y = Math.floor(m / 12);
  return `Last in touch ${d < 60 ? `${d} days` : m < 24 ? `${m} months` : `${y} years`} ago`;
}

/** Clients who are due to hear from the agent. Writing down a call, or asking for a reminder, takes them off. */
export function QuietClients({ items, held, now, todayIso }: { items: QuietClient[]; held: Map<string, ScorePolicy[]>; now: Date; todayIso: string }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map(({ lead: l, score, last }) => {
        const name = `${l.firstName} ${l.lastName}`.trim(), has = heldProducts(held.get(l.id));
        return (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
            <div className="min-w-0 grow basis-60">
              <Link href={`/agent/leads/${l.id}#calls`} className="-my-2 inline-flex items-center gap-2.5 py-2 text-lg font-strong underline-offset-4 hover:underline"><RatingBars rating={score.rating} />{name}</Link>
              {has && <p className="text-base">{has}</p>}
              <p className="text-base text-soft">{lastText(last, now)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {l.doNotCall ? <span className="flex min-h-11 items-center text-base text-late">Write, don&apos;t call</span>
                : l.phone ? <a href={`tel:+1${l.phone}`} className="btn-secondary whitespace-nowrap" aria-label={`Call ${name}`}><PhoneIcon /> {formatPhone(l.phone)}</a>
                : l.email ? <a href={`mailto:${l.email}`} className="btn-secondary">Email {l.firstName}</a> : null}
              <form action={addFollowUpAction}>
                <input type="hidden" name="leadId" value={l.id} />
                <input type="hidden" name="due" value={addDays(todayIso, 30)} />
                <input type="hidden" name="title" value="Check in" />
                <button className="btn-secondary whitespace-nowrap" aria-label={`Remind me about ${name} in a month`}>Remind me in a month</button>
              </form>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
