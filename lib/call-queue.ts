import { OFFICE_SOURCES, type Lead } from "@/lib/leads";
import { usd } from "@/lib/format";

/** Who to call first. The first business to respond usually gets the job, so waiting time is what matters. */

/** When this person last asked for something. A past lead who comes back starts waiting again. */
export function waitingSince(l: Lead): Date {
  const times = [l.createdAt.getTime(), l.intakeSubmittedAt?.getTime() ?? 0];
  for (const e of l.estimates) times.push(Date.parse(e.at) || 0);
  for (const c of l.calc) times.push(Date.parse(c.at) || 0);
  return new Date(Math.max(...times));
}

const askedForVisit = (l: Lead) => l.estimates[l.estimates.length - 1]?.kind === "visit";

/**
 * New leads nobody has called, plus anyone who pressed "request my exact quote" and hasn't been moved on.
 * Visit requests come first, then whoever has waited longest. Someone who only signed up for septic
 * reminders is waiting on a call only when their service is due or its date is unknown (`dueLeadIds`).
 */
export function callQueue(leads: Lead[], dueLeadIds: Set<string> = new Set()): Lead[] {
  const reminderOnly = (l: Lead) => l.source === "septic_signup" && !l.estimates.length && !dueLeadIds.has(l.id);
  return leads
    .filter((l) => !OFFICE_SOURCES.includes(l.source) && !reminderOnly(l) && (l.status === "new" || (l.status === "booked" && askedForVisit(l))))
    .sort((a, b) => Number(askedForVisit(b)) - Number(askedForVisit(a)) || waitingSince(a).getTime() - waitingSince(b).getTime());
}

export type Wait = { amount: string; unit: string; level: "fresh" | "today" | "late" };

export function waitTime(since: Date, now: Date): Wait {
  const min = Math.max(0, Math.floor((now.getTime() - since.getTime()) / 60_000));
  const level = min < 60 ? "fresh" : min < 1440 ? "today" : "late";
  if (min < 1) return { amount: "Now", unit: "", level };
  if (min < 60) return { amount: String(min), unit: "min", level };
  if (min < 1440) return { amount: String(Math.floor(min / 60)), unit: "hr", level };
  const days = Math.floor(min / 1440);
  return { amount: String(days), unit: days === 1 ? "day" : "days", level };
}

/** What they asked about, and the dollar figure they saw, in a few words. */
export function leadAsk(l: Lead, products: Record<string, string> = {}): { what: string; value: string; visit: boolean } {
  const e = l.estimates[l.estimates.length - 1];
  if (e) return { what: e.project, value: `${usd(e.low)}–${usd(e.high)}`, visit: e.kind === "visit" };
  const c = l.calc[l.calc.length - 1];
  const interests = l.interests.map((i) => products[i] ?? i).join(", ");
  if (c?.calculator === "life") return { what: interests || "Life insurance need", value: `${usd(Number(c.result.gap))} gap`, visit: false };
  if (c?.calculator === "retirement") {
    return { what: interests || "Retirement income", value: c.result.onTrack ? "On track" : `${usd(Number(c.result.monthlyGap))} a month short`, visit: false };
  }
  if (l.source === "septic_signup") return { what: "Septic reminders", value: "", visit: false };
  if (l.source === "septic_office") return { what: "Septic system", value: "", visit: false };
  return { what: interests, value: "", visit: false };
}
