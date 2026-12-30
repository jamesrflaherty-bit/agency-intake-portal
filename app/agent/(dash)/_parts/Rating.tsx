import { RATING_DO, RATING_FROM, RATING_LABELS, RATINGS, SCORE_GUIDE, type Rating, type Score } from "@/lib/lead-score";
import { rateAction } from "../crm-actions";

/** Four bars, filled to the level. Always next to the word. */
export function RatingBars({ rating }: { rating: Rating }) {
  const on = RATINGS.length - RATINGS.indexOf(rating);
  return (
    <span aria-hidden="true" className="inline-flex items-end gap-[2px]">
      {[1, 2, 3, 4].map((i) => <span key={i} className={`w-1 rounded-[1px] ${i <= on ? "bg-brand" : "bg-line"}`} style={{ height: 4 + i * 3 }} />)}
    </span>
  );
}

/** In a list: the bars, the score, and the main reason for it. */
export function RatingBadge({ score, own = false }: { score: Score; own?: boolean }) {
  // How they know you comes first in the list, and says the least. Anything more useful goes ahead of it.
  const [known, ...rest] = score.reasons, top = rest.filter((r) => r.points > 0).sort((a, b) => b.points - a.points)[0] ?? known;
  return (
    <span className="flex items-baseline gap-2.5 text-base">
      <RatingBars rating={score.rating} />
      <span><span className="font-strong"><span className="sr-only">{RATING_LABELS[score.rating]}, score </span>{score.score}</span> <span className="ml-1 text-soft">{own ? "Your own rating" : top?.why}</span></span>
    </span>
  );
}

/** The score, what to do about it, and exactly where it came from. */
export function ScorePanel({ leadId, score: s, own, doNotCall }: { leadId: string; score: Score; own: Rating | null; doNotCall: boolean }) {
  return (
    <div className="mb-5 border-b border-line pb-5">
      <h2 className="sr-only">Score</h2>
      <div className="flex items-end justify-between gap-4">
        <p className="figure text-6xl leading-none text-brand">{s.score}<span className="sr-only"> out of 100</span></p>
        <p className="text-right"><span className="flex items-center justify-end gap-2.5 text-lg font-strong"><RatingBars rating={s.rating} />{RATING_LABELS[s.rating]}</span><span className="block text-base text-soft">{doNotCall ? "Write, don't call" : RATING_DO[s.rating]}</span></p>
      </div>
      {own && <p className="mt-3 text-base">You rated them {RATING_LABELS[own].toLowerCase()}. The score alone says {RATING_LABELS[s.auto].toLowerCase()}.</p>}
      <ul className="mt-4 space-y-1.5 text-base">
        {s.reasons.map((r) => <li key={r.why} className="flex justify-between gap-4"><span>{r.why}</span><span className={`shrink-0 ${r.points < 0 ? "text-late" : "text-soft"}`}>{r.points > 0 ? "+" : "\u2212"}{Math.abs(r.points)}</span></li>)}
      </ul>
      <details className="mt-2">
        <summary className="link flex min-h-11 w-fit cursor-pointer items-center">Rate them yourself</summary>
        <form key={own ?? "auto"} action={rateAction} className="mt-1 space-y-3">
          <input type="hidden" name="leadId" value={leadId} />
          <label className="field-label">Rating
            <select name="rating" defaultValue={own ?? ""} className="field-input mt-1 font-normal">
              <option value="">Use the score</option>
              {RATINGS.map((r) => <option key={r} value={r}>{RATING_LABELS[r]}</option>)}
            </select>
          </label>
          <button className="btn-secondary w-full">Save rating</button>
        </form>
      </details>
    </div>
  );
}

/** The whole points table, so nobody has to guess. */
export function ScoreGuide() {
  return (
    <details className="mt-6">
      <summary className="link flex min-h-11 w-fit cursor-pointer items-center">How the score works</summary>
      <div className="mt-2 rounded-box border border-line bg-white p-5 sm:p-8">
        <p className="max-w-prose text-base">Up to 100 points from four questions. Only the best match in each group counts. It never looks at age, health, income or where someone lives.</p>
        <div className="mt-5 grid gap-x-12 gap-y-6 md:grid-cols-2">
          {SCORE_GUIDE.map((g) => (
            <div key={g.part}>
              <h3 className="font-strong">{g.part}</h3>
              <ul className="mt-1 divide-y divide-line text-base">{g.rows.map(([k, n]) => <li key={k} className="flex justify-between gap-4 py-1.5"><span>{k}</span><span className="text-soft">+{n}</span></li>)}</ul>
            </div>
          ))}
        </div>
        <p className="mt-5 max-w-prose text-base text-soft">
          {RATINGS.map((r) => `${RATING_LABELS[r]} is ${RATING_FROM[r] ? `${RATING_FROM[r]} or more` : `under ${RATING_FROM.good}`}`).join(". ")}. Six calls in a row with no answer, or asking not to be called, takes off 20. These points are a starting guess. Rate someone yourself whenever you know better.
        </p>
      </div>
    </details>
  );
}
