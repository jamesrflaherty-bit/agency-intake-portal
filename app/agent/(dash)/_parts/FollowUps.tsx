import Link from "@/app/agent/AppLink";
import { PhoneIcon } from "@/components/SiteChrome";
import { formatPhone } from "@/lib/format";
import type { FollowUp } from "@/lib/crm";
import { daysBetween, prettyDate } from "@/lib/septic-dates";
import { followUpAction } from "../crm-actions";

/** Promised calls and visits that are due, oldest first. */
export function FollowUps({ items, todayIso, showWho = true }: { items: FollowUp[]; todayIso: string; showWho?: boolean }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((f) => {
        const d = daysBetween(f.due, todayIso);
        return (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
            <div className="min-w-0 grow basis-60">
              {showWho && (
                <Link href={f.leadId ? `/agent/leads/${f.leadId}#calls` : `/agent/partners#p-${f.partnerId}`} className="-my-2 inline-block py-2 text-lg font-strong underline-offset-4 hover:underline">{f.who}</Link>
              )}
              <p className={showWho ? "text-base" : "text-lg"}>{f.title}</p>
              {f.why === "referral" && <p className="max-w-prose text-base text-soft">Ask: &ldquo;Who do you know with a CD coming due, a new house, or a new baby?&rdquo;</p>}
              <p className={`text-base ${d > 0 ? "text-late" : d === 0 ? "text-soon" : "text-soft"}`}>
                {d > 0 ? `${d} ${d === 1 ? "day" : "days"} late` : d === 0 ? "Today" : prettyDate(f.due)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {showWho && f.phone && <a href={`tel:+1${f.phone}`} className="btn-secondary whitespace-nowrap" aria-label={`Call ${f.who}`}><PhoneIcon /> {formatPhone(f.phone)}</a>}
              <form action={followUpAction} className="flex gap-2">
                <input type="hidden" name="followUpId" value={f.id} />
                <button className="btn-secondary" name="do" value="done" aria-label={`Done: ${f.title}${showWho ? `, ${f.who}` : ""}`}>Done</button>
                {d >= 0 && <button className="btn-secondary whitespace-nowrap" name="do" value="week" aria-label={`Move to next week: ${f.title}${showWho ? `, ${f.who}` : ""}`}>Next week</button>}
              </form>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
