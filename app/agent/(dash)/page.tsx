import Link from "@/app/agent/AppLink";
import { getConfig } from "@/config";
import { LEAD_STATUSES, SOURCE_LABELS, statusLabel, listLeads, stageTotals, type LeadStatus } from "@/lib/leads";
import { callQueue, leadAsk } from "@/lib/call-queue";
import { listSystems, needsCall } from "@/lib/septic";
import { formatDate, formatPhone } from "@/lib/format";
import { Pipeline } from "@/components/Pipeline";
import { CallQueue } from "./_parts/CallQueue";
import { FollowUps } from "./_parts/FollowUps";
import { InstallApp } from "./_parts/InstallApp";
import { NextDate, Today } from "./_parts/Today";
import { QuietClients } from "./_parts/QuietClients";
import { comingUp, heldProducts, listPartners, openFollowUps, openTries, policyFacts, quietClients, scoreAll } from "@/lib/crm";
import { byRating, RATING_DO, RATING_LABELS, RATINGS } from "@/lib/lead-score";
import { RatingBadge, RatingBars, ScoreGuide } from "./_parts/Rating";
import { today } from "@/lib/septic-dates";
import { addLeadAction } from "./actions";
import { StatusBadge } from "@/components/StatusBadge";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ status?: string; rating?: string; sort?: string; q?: string; error?: string }> }) {
  const cfg = getConfig();
  const sp = await searchParams;
  const status = (LEAD_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as LeadStatus) : undefined;
  const [leads, totals] = await Promise.all([listLeads({ status, search: sp.q }), stageTotals()]);
  const now = new Date();
  const crm = cfg.features.crm;
  const rating = crm ? RATINGS.find((r) => r === sp.rating) : undefined;
  const newest = !crm || sp.sort === "new";
  const systems = cfg.features.septic ? await listSystems() : [];
  const due = new Set(systems.filter((s) => needsCall(s, now, cfg)).map((s) => s.leadId));
  const total = LEAD_STATUSES.reduce((a, s) => a + totals[s].n, 0);
  const productLabel = Object.fromEntries(cfg.products.map((p) => [p.id, p.label]));
  const tab = (s?: LeadStatus) => {
    const qs = new URLSearchParams();
    if (s) qs.set("status", s);
    if (rating) qs.set("rating", rating);
    if (newest) qs.set("sort", "new");
    if (sp.q) qs.set("q", sp.q);
    return `/agent${qs.size ? `?${qs}` : ""}#leads`;
  };

  const todayIso = today(now, cfg.agency.timezone);
  const [follow, partners, held, tries] = crm ? await Promise.all([openFollowUps(), listPartners(), policyFacts(), openTries()]) : [[], [], new Map(), new Map()];
  const scores = crm ? scoreAll(leads, held, tries, now, todayIso) : new Map();
  const dates = crm && !status && !sp.q && !rating ? (await comingUp(todayIso, leads)).now : [];
  const quiet = crm && !status && !sp.q && !rating ? await quietClients(leads, held, scores, now, todayIso) : [];
  const queue = callQueue(leads, due);
  const dueNow = follow.filter((f) => f.due <= todayIso);

  const filtered = !!status || !!sp.q || !!rating;
  const count = (r: (typeof RATINGS)[number]) => leads.filter((l) => scores.get(l.id)?.rating === r).length;
  const matching = rating ? leads.filter((l) => scores.get(l.id)?.rating === rating) : leads;
  // Best first, a few under each level so a big book still opens fast. Any other view is one plain list.
  const sorted = newest ? matching : matching.map((l) => ({ l, score: scores.get(l.id) ?? null, at: l.createdAt.getTime() })).sort(byRating).map((x) => x.l);
  const most = !crm ? 200 : newest || rating || sp.q ? 100 : 12;
  const groups = (newest ? [{ key: "all", title: "", todo: "", all: sorted }] : [
    ...RATINGS.map((r) => ({ key: r as string, title: RATING_LABELS[r], todo: RATING_DO[r], all: sorted.filter((l) => scores.get(l.id)?.rating === r) })),
    { key: "closed", title: "Closed", todo: "", all: sorted.filter((l) => !scores.get(l.id)) },
  ]).filter((g) => g.all.length).map((g) => ({ ...g, rows: g.all.slice(0, most) }));
  const seeAll = (g: (typeof groups)[number]) => g.title && !rating && g.all.length > g.rows.length
    ? <Link href={g.key === "closed" ? "/agent?status=closed_lost#leads" : link({ rating: g.key })} className="link inline-flex min-h-11 items-center">See all {g.all.length} {g.title.toLowerCase()}</Link> : null;
  const link = (o: { rating?: string; sort?: string }) => {
    const qs = new URLSearchParams();
    if (status) qs.set("status", status);
    if (o.rating) qs.set("rating", o.rating);
    if (o.sort) qs.set("sort", o.sort);
    if (sp.q) qs.set("q", sp.q);
    return `/agent${qs.size ? `?${qs}` : ""}#leads`;
  };
  const share = cfg.features.estimator && cfg.estimator?.publicUrl
    ? { href: cfg.estimator.publicUrl, label: "Open your estimator", text: "They show up here the moment someone sends an estimate. Put the estimator link on your website, Google listing and truck." }
    : cfg.features.septic
      ? { href: "/septic", label: "Open your sign-up page", text: "They show up here the moment someone signs up for reminders. You can also add existing customers on the systems board." }
      : !cfg.publicSite
        ? { href: "/agent/import", label: "Bring in your client list", text: "Start with the clients you already have, or add one person below." }
        : { href: "/", label: "Open your website", text: "They show up here the moment someone sends calculator results or fills in the questions. Share the link by email or on your Google listing." };

  return (
    <div className={cfg.features.crm ? "space-y-12 md:space-y-20" : "space-y-20"}>
      {!filtered && total > 0 && (cfg.features.crm ? (
        <>
          <Today date={now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: cfg.agency.timezone })} waiting={queue.length} due={dueNow.length} dates={dates.length} best={count("exceptional")} />
          {dates.length > 0 && <NextDate o={dates[0]} more={dates.length - 1} todayIso={todayIso} />}
          {queue.length > 0 && <CallQueue queue={queue} now={now} products={productLabel} />}
        </>
      ) : <CallQueue queue={queue} now={now} products={productLabel} />)}

      {!filtered && dueNow.length > 0 && (
        <section id="due" className="scroll-mt-6">
          <h2 className="title-2">{dueNow.length === 1 ? "1 follow-up due" : `${dueNow.length} follow-ups due`}</h2>
          <div className="mt-6"><FollowUps items={dueNow} todayIso={todayIso} /></div>
        </section>
      )}

      {quiet.length > 0 && (
        <section id="quiet" className="scroll-mt-6">
          <h2 className="title-2">Clients who haven&apos;t heard from you</h2>
          <p className="mt-2 text-lg text-soft">{quiet.length > 3 ? "Start with these three. More come up as you go." : "A quick call keeps them with you."}</p>
          <div className="mt-6"><QuietClients items={quiet.slice(0, 3)} held={held} now={now} todayIso={todayIso} /></div>
          {quiet.length > 3 && <Link href="/agent/keep-in-touch" className="link mt-2 inline-flex min-h-11 items-center">See all {quiet.length}</Link>}
        </section>
      )}

      {total === 0 ? (
        <section className="rounded-box border border-line bg-white p-6 sm:p-10">
          <h1 className="title-2">{cfg.publicSite ? "No leads yet" : "Nobody in here yet"}</h1>
          <p className="mt-3 max-w-prose text-lg text-soft">{share.text}</p>
          <a href={share.href} className="btn-primary mt-6">{share.label}</a>
        </section>
      ) : (
        <section id="leads" className="scroll-mt-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            {filtered ? <h1 className="title-2">{cfg.features.crm ? "People" : "Leads"}</h1> : <h2 className="title-2">{cfg.features.crm ? "Everyone" : "All leads"}</h2>}
            <form className="flex gap-2" action="/agent" role="search">
              {status && <input type="hidden" name="status" value={status} />}
              {rating && <input type="hidden" name="rating" value={rating} />}
              <input name="q" defaultValue={sp.q} placeholder="Name, email or phone" aria-label="Search leads by name, email or phone" className="field-input w-full sm:w-72" />
              <button className="btn-secondary">Search</button>
            </form>
          </div>
          <div className="mt-5"><Pipeline totals={totals} showValue={cfg.features.estimator} hrefFor={tab} active={status} /></div>

          {crm && (
              <nav aria-label="How good a lead" className="mt-7 grid gap-2 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap">
                {RATINGS.map((r) => (
                  <Link key={r} href={link({ rating: rating === r ? undefined : r, sort: newest ? "new" : undefined })} aria-current={rating === r ? "true" : undefined}
                    className={`btn-secondary max-sm:justify-start max-sm:gap-1.5 max-sm:px-2.5 ${rating === r ? "border-brand ring-1 ring-brand" : ""}`}>
                    <RatingBars rating={r} /> {RATING_LABELS[r]} <span className="font-medium text-soft">{count(r)}</span>
                  </Link>
                ))}
              </nav>
          )}

          {filtered && (
            <p className="mt-5 text-lg">
              Showing {matching.length} {rating ? <strong>{RATING_LABELS[rating].toLowerCase()} </strong> : null}{status ? <strong>{statusLabel(status)}</strong> : null} {matching.length === 1 ? "lead" : "leads"}
              {sp.q ? <> matching &ldquo;{sp.q}&rdquo;</> : null}. <Link href="/agent#leads" className="link">Show all</Link>
            </p>
          )}

          {matching.length === 0 ? (
            <p className="mt-5 rounded-box border border-line bg-white p-6 text-lg text-soft">
              {sp.q ? "Check the spelling, or search by phone number or email instead." : rating ? "Nobody is at this level right now." : "Leads move here when you change their status."}
            </p>
          ) : (
            <>
              {crm && (
                <p className="mt-6 text-base text-soft">
                  {newest ? "Newest first. " : "Best leads first. "}
                  <Link href={link({ rating, sort: newest ? undefined : "new" })} className="link">{newest ? "Show the best first" : "Show the newest first"}</Link>
                </p>
              )}
              <table className={`${crm ? "mt-3" : "mt-8"} hidden w-full border-collapse border-y border-line text-left text-base md:table`}>
                <thead className="border-b border-line text-soft">
                  <tr>
                    {["Name", ...(crm ? ["Rating"] : []), cfg.features.crm ? "Product" : "Asked about", "Status", "Came from", "Came in"].map((h) => <th key={h} scope="col" className="py-3 pr-6 font-normal">{h}</th>)}
                  </tr>
                </thead>
                {groups.map((g) => (
                <tbody key={g.key} className="divide-y divide-line border-t border-line first-of-type:border-t-0">
                  {g.title && <tr><th scope="rowgroup" colSpan={6} className="pb-2 pt-7 font-normal"><span className="text-xl font-strong">{g.title}</span>{g.todo && <span className="ml-3 text-soft">{g.todo}</span>}</th></tr>}
                  {g.rows.map((l) => {
                    const score = scores.get(l.id);
                    const ask = leadAsk(l, productLabel);
                    return (
                      <tr key={l.id} className="align-top hover:bg-tint">
                        <td className="py-4 pr-6">
                          <Link href={`/agent/leads/${l.id}`} className="-my-2 inline-block py-2 font-strong underline-offset-4 hover:underline">{l.firstName} {l.lastName}</Link>
                          <span className="block text-soft">{l.phone ? formatPhone(l.phone) : l.email}</span>
                        </td>
                        {crm && <td className="py-4 pr-6">{score ? <RatingBadge score={score} own={!!l.rating} /> : <span className="text-soft">Closed</span>}</td>}
                        <td className="py-4 pr-6">
                          {ask.what || heldProducts(held.get(l.id)) || <span className="text-soft">Not said</span>}
                          {ask.value && <span className="block font-strong">{ask.value}</span>}
                        </td>
                        <td className="py-4 pr-6">
                          <StatusBadge status={l.status} />
                          {l.intakeSubmittedAt && <span className="block text-soft">Intake form done</span>}
                        </td>
                        <td className="py-4 pr-6">{SOURCE_LABELS[l.source]}</td>
                        <td className="whitespace-nowrap py-4 pr-6">{formatDate(l.createdAt, cfg.agency.timezone)}</td>
                      </tr>
                    );
                  })}
                  {seeAll(g) && <tr><td colSpan={6} className="py-2">{seeAll(g)}</td></tr>}
                </tbody>
                ))}
              </table>
              {groups.map((g) => (
              <div key={g.key} className="md:hidden">
              {g.title && <h3 className="mt-8 text-xl font-strong">{g.title}{g.todo && <span className="ml-3 text-base font-normal text-soft">{g.todo}</span>}</h3>}
              <ul className={`${g.title ? "mt-2" : "mt-6"} divide-y divide-line border-y border-line`}>
                {g.rows.map((l) => {
                  const score = scores.get(l.id);
                  const ask = leadAsk(l, productLabel);
                  return (
                    <li key={l.id}>
                      <Link href={`/agent/leads/${l.id}`} className="block py-4">
                        <span className="flex items-start justify-between gap-3">
                          <span className="min-w-0 text-lg font-strong leading-snug">{l.firstName} {l.lastName}</span>
                          <StatusBadge status={l.status} />
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3 text-base">
                          <span className={crm ? "w-full" : ""}>{ask.what || heldProducts(held.get(l.id)) || SOURCE_LABELS[l.source]}{ask.value && <strong className="ml-2">{ask.value}</strong>}</span>
                          {score ? <RatingBadge score={score} own={!!l.rating} /> : <span className="text-soft">{formatDate(l.createdAt, cfg.agency.timezone)}</span>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {seeAll(g)}
              </div>
              ))}
              {(newest || rating) && matching.length > most && <p className="mt-4 text-base text-soft">These are the {newest ? "newest" : "best"} {most} of {matching.length}. Search by name, email or phone to find anyone.</p>}
              {crm && <ScoreGuide />}
            </>
          )}
        </section>
      )}

      {cfg.features.crm && (
        <p className="flex flex-wrap gap-2">
          {(total > 0 || cfg.publicSite) && <Link href="/agent/import" className="btn-secondary">Bring in your client list</Link>}
          {total > 0 && <a href="/agent/export" className="btn-secondary">Export to a spreadsheet</a>}
          <Link href="/agent/report" className="btn-secondary md:hidden">This month</Link>
          <Link href="/agent/logins" className="btn-secondary">Logins and phone app</Link>
          <InstallApp className="btn-secondary" />
        </p>
      )}

      <details className="card" open={!!sp.error}>
        <summary className="-my-2 cursor-pointer py-2 text-lg font-strong">{cfg.features.crm ? "Add a person" : <>Add a lead{cfg.features.insurance && " or existing client"}</>}</summary>
        <p className="mt-2 max-w-prose text-base text-soft">
          {!cfg.publicSite ? "Someone who called, stopped in, or was sent to you." : (
            <>
              {cfg.features.insurance
                ? "Add clients from your book to get annual review and policy anniversary reminders. "
                : "Add phone or walk-in leads so everything is in one place. "}
              Contacts you add here only get email (no SMS consent on file), and don&apos;t get the new-lead follow-up sequence.
              {cfg.features.septic && " To add an existing septic customer with their system, use the systems board."}
            </>
          )}
        </p>
        {sp.error && <p className="field-error">{sp.error}</p>}
        <form action={addLeadAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input name="firstName" label="First name" required />
          <Input name="lastName" label="Last name" />
          <Input name="email" label={cfg.features.crm ? "Email (or phone)" : "Email"} type="email" required={!cfg.features.crm} />
          <Input name="phone" label="Phone" type="tel" />
          <label className="field-label">
            Status
            <select name="status" defaultValue={cfg.features.crm ? "new" : "client"} className="field-input mt-1 font-normal">
              {LEAD_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
          </label>
          {partners.length > 0 ? (
            <label className="field-label">
              Referred by
              <select name="partnerId" className="field-input mt-1 font-normal">
                <option value="">Nobody</option>
                {[...partners].sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          ) : <span />}
          {cfg.features.insurance && (
            <>
              <Input name="reviewDate" label="Annual review date" type="date" />
              <Input name="policyAnniversary" label="Policy anniversary" type="date" />
            </>
          )}
          <div className="sm:col-span-2"><button className="btn-primary">{cfg.features.crm ? "Add person" : "Add lead"}</button></div>
        </form>
      </details>
    </div>
  );
}

function Input({ label, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="field-label">
      {label}
      <input className="field-input mt-1 font-normal" {...rest} />
    </label>
  );
}
