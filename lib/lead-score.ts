/**
 * How good a lead is, out of 100, with the reasons. No database access.
 * It never looks at age, health, marital status, income or ZIP code.
 */
import { clientGap, keyDateText, worthACall, type PolicyKind } from "@/lib/crm-rules";
import type { Lead } from "@/lib/leads";
import { addDays, daysBetween } from "@/lib/septic-dates";

export const RATINGS = ["exceptional", "great", "good", "normal"] as const;
export type Rating = (typeof RATINGS)[number];
export const RATING_LABELS: Record<Rating, string> = { exceptional: "Exceptional", great: "Great", good: "Good", normal: "Normal" };
export const RATING_DO: Record<Rating, string> = { exceptional: "Call today", great: "Call this week", good: "Call this month", normal: "Keep in touch" };
/** The lowest score for each level. */
export const RATING_FROM: Record<Rating, number> = { exceptional: 75, great: 55, good: 35, normal: 0 };
export const ratingFor = (score: number): Rating => RATINGS.find((r) => score >= RATING_FROM[r])!;

export const RESULTS = ["no_answer", "message", "talked", "meeting", "not_interested"] as const;
export type Result = (typeof RESULTS)[number];
export const RESULT_LABELS: Record<Result, string> = { no_answer: "No answer", message: "Left a message", talked: "Talked", meeting: "Set a meeting", not_interested: "Not interested" };

/** Tries in a row before a letter is a better use of time. */
export const MAX_TRIES = 6;

export type ScorePolicy = { kind: PolicyKind; amount: number | null; keyDate: string | null; handled: boolean };
export type Reason = { why: string; points: number };
export type Score = { score: number; rating: Rating; auto: Rating; reasons: Reason[] };
type Facts = Pick<Lead, "status" | "source" | "partnerId" | "createdAt" | "intake" | "intakeSubmittedAt" | "calc" | "reviewDate" | "doNotCall" | "rating">;

/** What each part can add. Only the best match in each group counts. */
export const SCORE_GUIDE: { part: string; rows: [string, number][] }[] = [
  { part: "How they know you", rows: [["Sent by someone", 30], ["Already a client", 25], ["Used your website", 10], ["Added by hand", 5]] },
  { part: "Timing", rows: [["Guarantee or term ends within 45 days", 35], ["They want it as soon as possible", 30], ["Guarantee or term date in calling range", 28], ["They want it in 1 to 3 months", 20], ["Annual review within 30 days", 15], ["New in the last 2 weeks", 10]] },
  { part: "Interest", rows: [["Meeting set or quote given", 30], ["Filled in your questions", 25], ["Used a calculator", 15], ["You've talked", 10]] },
  { part: "What's at stake", rows: [["Annuity of $100,000 or more", 15], ["Wants $250,000 or more in coverage", 10], ["Annuity of $25,000 or more", 10], ["Missing life insurance or an annuity", 10]] },
];

const DAY = 86400_000;

/** Nobody is rated once they're closed. */
export function scoreLead(l: Facts, policies: ScorePolicy[], tries: number, now: Date, todayIso: string): Score | null {
  if (l.status === "closed_lost") return null;
  const best = (all: (Reason | false | null | undefined)[]) => all.filter((r): r is Reason => !!r).sort((a, b) => b.points - a.points)[0];
  const open = policies.filter((p): p is ScorePolicy & { keyDate: string } => !!p.keyDate && worthACall(p, todayIso)).sort((a, b) => a.keyDate.localeCompare(b.keyDate));
  const goals = ((l.intake as { goals?: { timeline?: string; desiredCoverage?: number | null } } | null)?.goals ?? {});
  // Something they did online counts half once it's three months old.
  const asked = l.intakeSubmittedAt ? l.intakeSubmittedAt.getTime() : 0;
  const calc = Math.max(0, ...l.calc.map((c) => Date.parse(c.at) || 0));
  const aged = (at: number, points: number) => (now.getTime() - at > 90 * DAY ? Math.round(points / 2) : points);
  const fresh = asked > 0 && now.getTime() - asked <= 90 * DAY;
  const biggest = Math.max(0, ...policies.filter((p) => p.kind === "annuity").map((p) => p.amount ?? 0));
  const gap = l.status === "client" ? clientGap(policies.map((p) => p.kind)) : null;
  const web = !["manual", "import", "referral", "septic_office"].includes(l.source);

  const reasons = [
    best([
      (!!l.partnerId || l.source === "referral") && { why: "Sent by someone who knows you", points: 30 },
      l.status === "client" && { why: "Already your client", points: 25 },
      web && { why: "Found you online", points: 10 },
      { why: "You added them", points: 5 },
    ]),
    best([
      ...open.map((p) => {
        const d = daysBetween(todayIso, p.keyDate);
        // A date that passed half a year ago has most likely been settled somewhere else.
        return { why: keyDateText(p, todayIso), points: d < -180 ? 10 : d <= 45 ? 35 : 28 };
      }),
      fresh && goals.timeline === "asap" && { why: "Wants it as soon as possible", points: 30 },
      fresh && goals.timeline === "1_3_months" && { why: "Wants it in 1 to 3 months", points: 20 },
      !!l.reviewDate && l.reviewDate >= todayIso && l.reviewDate <= addDays(todayIso, 30) && { why: "Annual review is coming up", points: 15 },
      l.status !== "client" && now.getTime() - l.createdAt.getTime() <= 14 * DAY && { why: "New in the last 2 weeks", points: 10 },
    ]),
    best([
      l.status === "booked" && { why: "Meeting set", points: 30 },
      l.status === "quoted" && { why: "You gave them a quote", points: 30 },
      asked > 0 && { why: "Filled in your questions", points: aged(asked, 25) },
      calc > 0 && { why: "Used a calculator", points: aged(calc, 15) },
      l.status === "contacted" && tries === 0 && { why: "You've been in touch", points: 10 },
    ]),
    best([
      biggest >= 100_000 && { why: "Annuity of $100,000 or more", points: 15 },
      biggest >= 25_000 && { why: "Annuity of $25,000 or more", points: 10 },
      Number(goals.desiredCoverage) >= 250_000 && { why: "Wants $250,000 or more in coverage", points: 10 },
      gap === "life_no_annuity" && { why: "Has life insurance, no annuity", points: 10 },
      gap === "annuity_no_life" && { why: "Has an annuity, no life insurance", points: 10 },
    ]),
    tries >= MAX_TRIES && { why: `No answer ${tries} times in a row`, points: -20 },
    l.doNotCall && { why: "Asked not to be called", points: -20 },
  ].filter((r): r is Reason => !!r);

  const score = Math.max(0, Math.min(100, reasons.reduce((a, r) => a + r.points, 0)));
  const auto = ratingFor(score);
  return { score, auto, rating: l.rating ?? auto, reasons };
}

/** Best first: by level, then by score, then whoever is newest. */
export const byRating = (a: { score: Score | null; at: number }, b: { score: Score | null; at: number }) => {
  const rank = (s: Score | null) => (s ? RATINGS.indexOf(s.rating) : RATINGS.length);
  return rank(a.score) - rank(b.score) || (b.score?.score ?? 0) - (a.score?.score ?? 0) || b.at - a.at;
};

/** Days until the next call. Tries spread out over about three weeks, then a letter. After a talk, better leads hear back sooner. */
const TRY_DAYS = [1, 2, 4, 7, 7];
const TALK_DAYS: Record<Rating, number> = { exceptional: 7, great: 14, good: 30, normal: 90 };
const CLIENT_TALK_DAYS: Record<Rating, number> = { exceptional: 30, great: 90, good: 180, normal: 365 };

/** What to do next after a call, or nothing when they said no. `tries` includes this one. */
export function nextStep(result: Exclude<Result, "meeting">, tries: number, rating: Rating, client: boolean): { days: number; title: string } | null {
  if (result === "not_interested") return client ? { days: 365, title: "Yearly check-in" } : null;
  if (result === "talked") return { days: (client ? CLIENT_TALK_DAYS : TALK_DAYS)[rating], title: "Check in again" };
  if (tries >= MAX_TRIES) return { days: 7, title: `Send a letter. ${tries} calls, no answer` };
  return { days: TRY_DAYS[Math.min(tries, TRY_DAYS.length) - 1], title: `Try again, call ${tries + 1} of ${MAX_TRIES}` };
}

/** A client goes quiet when it's been longer than their level calls for. Never means nothing is written down. */
export function isQuiet(rating: Rating, last: Date | null, now: Date): boolean {
  return !last || now.getTime() - last.getTime() >= CLIENT_TALK_DAYS[rating] * DAY;
}

/** How each level has turned out: people called at that level, and how many became clients. */
export type LevelResult = { rating: Rating; called: number; won: number };
export const CHECK_CALLED = 30, CHECK_WON = 5;

/** Whether better scores really turn into clients more often. Says so plainly when it's too early to tell. */
export function checkScores(all: LevelResult[]): string {
  const called = all.reduce((a, r) => a + r.called, 0), won = all.reduce((a, r) => a + r.won, 0);
  if (called < CHECK_CALLED || won < CHECK_WON) return `Too early to tell. It takes about ${CHECK_CALLED} people called and ${CHECK_WON} new clients to mean much. So far it's ${called} and ${won}.`;
  // A level with only a handful of people says nothing either way.
  const rows = RATINGS.flatMap((r) => all.filter((x) => x.rating === r && x.called >= 5)).map((r) => ({ ...r, rate: r.won / r.called }));
  if (rows.length < 2) return "Nearly everyone you've called was at the same level, so there's nothing to compare yet.";
  for (let i = 1; i < rows.length; i++)
    if (rows[i].rate > rows[i - 1].rate) return `${RATING_LABELS[rows[i].rating]} leads are becoming clients more often than ${RATING_LABELS[rows[i - 1].rating].toLowerCase()} ones, so the points may need changing.`;
  return rows[0].rate > rows[rows.length - 1].rate ? "Better scores are turning into clients more often, so the points are working." : "Every level is turning into clients about as often, so the points may need changing.";
}

// ---------- referral partners ----------

/** Which businesses to see first. Someone who already sends people beats everyone else. */
const KIND_POINTS: [RegExp, number, string][] = [
  [/account|cpa|tax/i, 30, "Sees savings and new retirees"],
  [/attorney|law/i, 30, "Sees wills and estates"],
  [/funeral/i, 20, "Families ask about costs"],
  [/insurance/i, 20, "Clients ask about life insurance"],
  [/payroll|\bhr\b/i, 20, "Knows who is retiring"],
  [/mortgage|real estate|bank|credit/i, 15, "Sees new mortgages"],
];
export function scorePartner(p: { kind: string; stage: string; referrals: number; phone: string; contact: string; doNotCall: boolean }): Score | null {
  if (p.stage === "not_now") return null;
  const k = KIND_POINTS.find(([re]) => re.test(p.kind));
  const reasons = [
    k ? { why: k[2], points: k[1] } : { why: "Local business", points: 10 },
    p.referrals > 0 && { why: `Sent you ${p.referrals} ${p.referrals === 1 ? "person" : "people"}`, points: Math.min(50, 35 + p.referrals * 5) },
    p.stage === "referring" && !p.referrals && { why: "Agreed to send people", points: 30 },
    p.stage === "met" && !p.referrals && { why: "You've met", points: 25 },
    p.stage === "contacted" && !p.referrals && { why: "They've heard from you", points: 10 },
    p.contact && { why: "You know who to ask for", points: 10 },
    p.phone && !p.doNotCall && { why: "Phone number on file", points: 5 },
    p.doNotCall && { why: "Asked not to be called", points: -20 },
  ].filter((r): r is Reason => !!r);
  const score = Math.max(0, Math.min(100, reasons.reduce((a, r) => a + r.points, 0)));
  return { score, auto: ratingFor(score), rating: ratingFor(score), reasons };
}
