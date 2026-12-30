import { notFound } from "next/navigation";
import Link from "@/app/agent/AppLink";
import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { listPartners, openFollowUps, type Partner } from "@/lib/crm";
import { openDay, PARTNER_LABELS, PARTNER_STAGES, TOUCH_LABELS, TOUCHES, type PartnerStage } from "@/lib/crm-rules";
import { byRating, RATING_LABELS, scorePartner, type Score } from "@/lib/lead-score";
import { RatingBars } from "../_parts/Rating";
import { formatDate, formatPhone } from "@/lib/format";
import { addDays, prettyDate, today } from "@/lib/septic-dates";
import { PhoneIcon } from "@/components/SiteChrome";
import { addPartnersAction, doNotCallAction, logTouchAction } from "../crm-actions";

export const metadata = { title: "Referral partners" };

export default async function PartnersPage({ searchParams }: { searchParams: Promise<{ stage?: string; error?: string; added?: string; skipped?: string }> }) {
  await requireAgent();
  const cfg = getConfig();
  if (!cfg.features.crm) notFound();
  const sp = await searchParams;
  const [all, follow] = await Promise.all([listPartners(), openFollowUps()]);
  const todayIso = today(new Date(), cfg.agency.timezone);
  const next = new Map(follow.filter((f) => f.partnerId).map((f) => [f.partnerId!, f.due]));
  const count = (s: PartnerStage) => all.filter((p) => p.stage === s).length;
  const stage = PARTNER_STAGES.find((s) => s === sp.stage);
  const order = (p: Partner) => (next.has(p.id) && next.get(p.id)! <= todayIso ? 0 : p.stage === "to_contact" ? 1 : p.stage === "not_now" ? 3 : 2);
  const shown = all.filter((p) => !stage || p.stage === stage).map((p, i) => ({ p, score: scorePartner(p), at: -i })).sort((a, b) => order(a.p) - order(b.p) || byRating(a, b));
  const sent = all.reduce((a, p) => a + p.referrals, 0), fresh = count("to_contact");

  return (
    <div className="space-y-16">
      <section>
        <h1 className="title-1">{all.length === 0 ? "Who could send you clients?" : fresh > 0 ? `${fresh} ${fresh === 1 ? "business" : "businesses"} to introduce yourself to` : "Everyone here has heard from you"}</h1>
        <p className="mt-5 max-w-prose text-lg text-soft">
          Accountants, attorneys and funeral homes meet people right when they need an annuity or life insurance.
          {sent > 0 && ` Partners have sent you ${sent} ${sent === 1 ? "person" : "people"} so far.`}
        </p>
        {sp.added !== undefined && <p role="status" className="mt-4 text-lg text-good">Added {Number(sp.added) || 0}.{Number(sp.skipped) > 0 && ` ${Number(sp.skipped)} already on your list.`}</p>}
        {sp.error && <p role="alert" className="mt-4 text-lg font-strong text-late">{sp.error}</p>}
      </section>

      {all.length > 0 && (
        <section>
          <nav aria-label="Which partners to list" className="flex flex-wrap gap-2">
            <Link href="/agent/partners" aria-current={!stage ? "page" : undefined} className={stage ? "btn-secondary" : "btn bg-ink text-white"}>All <span className="font-medium">({all.length})</span></Link>
            {PARTNER_STAGES.filter(count).map((s) => (
              <Link key={s} href={`/agent/partners?stage=${s}`} aria-current={stage === s ? "page" : undefined} className={stage === s ? "btn bg-ink text-white" : "btn-secondary"}>{PARTNER_LABELS[s]} <span className="font-medium">({count(s)})</span></Link>
            ))}
          </nav>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {shown.map(({ p, score }) => <PartnerItem key={p.id} p={p} score={score} due={next.get(p.id)} todayIso={todayIso} tz={cfg.agency.timezone} />)}
          </ul>
        </section>
      )}

      <section className="grid gap-5 lg:grid-cols-2">
        <details className="card" open={all.length === 0}>
          <summary className="-my-2 cursor-pointer py-2 text-lg font-strong">Add a business</summary>
          <form action={addPartnersAction} className="mt-4 grid gap-4 sm:grid-cols-2">
            <In name="name" label="Business name" required /><In name="kind" label="Type" placeholder="Accountant" /><In name="city" label="City" /><In name="phone" label="Phone" type="tel" />
            <div className="sm:col-span-2"><In name="website" label="Website" type="url" placeholder="https://" /></div>
            <div className="sm:col-span-2"><button className="btn-secondary">Add business</button></div>
          </form>
        </details>
        <details className="card">
          <summary className="-my-2 cursor-pointer py-2 text-lg font-strong">Add a whole list</summary>
          <p className="mt-2 text-base text-soft">A CSV file with these columns: name, type, city, phone, website, why. Businesses you already have are skipped.</p>
          <form action={addPartnersAction} className="mt-4 space-y-4">
            <label className="field-label">File<input type="file" name="file" accept=".csv,text/csv" required className="field-input mt-1 font-normal" /></label>
            <button className="btn-secondary">Add list</button>
          </form>
        </details>
      </section>
    </div>
  );
}

function PartnerItem({ p, score, due, todayIso, tz }: { p: Partner; score: Score | null; due?: string; todayIso: string; tz: string }) {
  const last = p.touches[0], late = due && due <= todayIso;
  return (
    <li id={`p-${p.id}`} className="scroll-mt-6 py-6">
      <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-start">
        <div className="min-w-0">
          <h2 className="text-xl font-strong">{p.name}</h2>
          <p className="text-base text-soft">{[p.kind, p.city].filter(Boolean).join(", ")}</p>
          {score && (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 text-base">
              <RatingBars rating={score.rating} /> {RATING_LABELS[score.rating]} <span className="text-soft">{[...score.reasons].sort((a, b) => b.points - a.points)[0].why}</span>
            </p>
          )}
          {p.why && <p className="mt-1.5 max-w-prose text-base">{p.why}</p>}
          <p className="mt-1.5 text-base text-soft">
            {PARTNER_LABELS[p.stage]}{last && `. ${TOUCH_LABELS[last.how]} ${formatDate(last.at, tz)}`}{p.contact && `. Ask for ${p.contact}`}{p.referrals > 0 && `. Sent you ${p.referrals}`}
            {due && <span className={late ? "text-late" : ""}>. Follow up {due === todayIso ? "today" : prettyDate(due)}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {p.doNotCall ? <span className="text-base text-late">Do not call</span> : p.phone && <a href={`tel:+1${p.phone}`} className="btn-secondary whitespace-nowrap" aria-label={`Call ${p.name}`}><PhoneIcon /> {formatPhone(p.phone)}</a>}
          {p.website && <a href={p.website} target="_blank" rel="noopener noreferrer" className="btn-secondary" aria-label={`${p.name} website, opens in a new tab`}>Website</a>}
        </div>
      </div>
      <details className="mt-2">
        <summary className="link flex min-h-11 w-fit cursor-pointer items-center" aria-label={`Write down a call or visit with ${p.name}`}>Write down a call or visit</summary>
        <form key={`${p.stage}${p.touches.length}`} action={logTouchAction} className="mt-2 grid gap-4 rounded-box bg-tint p-5 sm:grid-cols-2 lg:grid-cols-4">
          <input type="hidden" name="partnerId" value={p.id} />
          <label className="field-label">What you did<select name="how" className="field-input mt-1 font-normal">{TOUCHES.map((t) => <option key={t} value={t}>{TOUCH_LABELS[t]}</option>)}</select></label>
          <label className="field-label">Where it stands<select name="stage" defaultValue={p.stage === "to_contact" ? "contacted" : p.stage} className="field-input mt-1 font-normal">{PARTNER_STAGES.map((s) => <option key={s} value={s}>{PARTNER_LABELS[s]}</option>)}</select></label>
          <In name="contact" label="Who to ask for" defaultValue={p.contact} maxLength={120} />
          <In name="next" label="Follow up on" type="date" defaultValue={openDay(addDays(todayIso, 14), getConfig().openDays)} min={todayIso} />
          <label className="field-label sm:col-span-2 lg:col-span-4">Notes<textarea name="body" maxLength={2000} className="field-input mt-1 min-h-20 font-normal" /></label>
          <div className="sm:col-span-2 lg:col-span-4"><button className="btn-secondary">Save</button></div>
        </form>
        {p.touches.length > 0 && (
          <ul className="mt-4 space-y-2 text-base">
            {p.touches.slice(0, 10).map((t, i) => <li key={i}><span className="text-soft">{TOUCH_LABELS[t.how]} {formatDate(t.at, tz)}</span>{t.body && <span className="block whitespace-pre-wrap">{t.body}</span>}</li>)}
          </ul>
        )}
        <form action={doNotCallAction} className="mt-2">
          <input type="hidden" name="partnerId" value={p.id} /><input type="hidden" name="on" value={p.doNotCall ? "0" : "1"} />
          <button className="min-h-11 text-base text-soft underline underline-offset-4">{p.doNotCall ? "Allow calls again" : "They asked not to be called"}</button>
        </form>
      </details>
    </li>
  );
}

function In({ label, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="field-label">{label}<input className="field-input mt-1 font-normal" {...rest} /></label>;
}
