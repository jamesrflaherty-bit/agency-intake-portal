import Link from "next/link";
import { getConfig } from "@/config";
import { LEAD_STATUSES, SOURCE_LABELS, statusLabel, listLeads, stageTotals, type LeadStatus } from "@/lib/leads";
import { callQueue, leadAsk } from "@/lib/call-queue";
import { listSystems, needsCall } from "@/lib/septic";
import { formatDate, formatPhone } from "@/lib/format";
import { Pipeline } from "@/components/Pipeline";
import { CallQueue } from "./_parts/CallQueue";
import { addLeadAction } from "./actions";
import { StatusBadge } from "@/components/StatusBadge";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; error?: string }> }) {
  const cfg = getConfig();
  const sp = await searchParams;
  const status = (LEAD_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as LeadStatus) : undefined;
  const [leads, totals] = await Promise.all([listLeads({ status, search: sp.q }), stageTotals()]);
  const now = new Date();
  const systems = cfg.features.septic ? await listSystems() : [];
  const due = new Set(systems.filter((s) => needsCall(s, now, cfg)).map((s) => s.leadId));
  const total = LEAD_STATUSES.reduce((a, s) => a + totals[s].n, 0);
  const productLabel = Object.fromEntries(cfg.products.map((p) => [p.id, p.label]));
  const tab = (s?: LeadStatus) => {
    const qs = new URLSearchParams();
    if (s) qs.set("status", s);
    if (sp.q) qs.set("q", sp.q);
    return `/agent${qs.size ? `?${qs}` : ""}#leads`;
  };

  const filtered = !!status || !!sp.q;
  const share = cfg.features.estimator && cfg.estimator?.publicUrl
    ? { href: cfg.estimator.publicUrl, label: "Open your estimator", text: "They show up here the moment someone sends an estimate. Put the estimator link on your website, Google listing and truck." }
    : cfg.features.septic
      ? { href: "/septic", label: "Open your sign-up page", text: "They show up here the moment someone signs up for reminders. You can also add existing customers on the systems board." }
      : { href: "/", label: "Open your website", text: "They show up here the moment someone sends calculator results or fills in the questions. Share the link by email or on your Google listing." };

  return (
    <div className="space-y-10">
      {!filtered && total > 0 && <CallQueue queue={callQueue(leads, due)} now={now} products={productLabel} />}

      {total === 0 ? (
        <section className="rounded-box border border-line bg-white p-6 sm:p-10">
          <h1 className="text-3xl font-extrabold tracking-tight">No leads yet</h1>
          <p className="mt-3 max-w-prose text-lg text-soft">{share.text}</p>
          <a href={share.href} className="btn-primary mt-6">{share.label}</a>
        </section>
      ) : (
        <section id="leads" className="scroll-mt-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            {filtered ? <h1 className="text-2xl font-extrabold tracking-tight">Leads</h1> : <h2 className="text-2xl font-extrabold tracking-tight">All leads</h2>}
            <form className="flex gap-2" action="/agent" role="search">
              {status && <input type="hidden" name="status" value={status} />}
              <input name="q" defaultValue={sp.q} placeholder="Name, email or phone" aria-label="Search leads by name, email or phone" className="field-input w-full sm:w-72" />
              <button className="btn-secondary">Search</button>
            </form>
          </div>
          <div className="mt-5"><Pipeline totals={totals} showValue={cfg.features.estimator} hrefFor={tab} active={status} /></div>

          {filtered && (
            <p className="mt-5 text-lg">
              Showing {leads.length} {status ? <strong>{statusLabel(status)}</strong> : null} {leads.length === 1 ? "lead" : "leads"}
              {sp.q ? <> matching &ldquo;{sp.q}&rdquo;</> : null}. <Link href="/agent#leads" className="link">Show all</Link>
            </p>
          )}

          {leads.length === 0 ? (
            <p className="mt-5 rounded-box border border-line bg-white p-6 text-lg text-soft">
              {sp.q ? "Check the spelling, or search by phone number or email instead." : "Leads move here when you change their status."}
            </p>
          ) : (
            <>
              <table className="mt-5 hidden w-full border-collapse overflow-hidden rounded-box border border-line bg-white text-left text-base md:table">
                <thead className="bg-tint">
                  <tr>
                    {["Name", "Asked about", "Status", "Came from", "Came in"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-semibold">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {leads.map((l) => {
                    const ask = leadAsk(l, productLabel);
                    return (
                      <tr key={l.id} className="align-top hover:bg-page">
                        <td className="px-4 py-3">
                          <Link href={`/agent/leads/${l.id}`} className="text-lg font-bold underline-offset-4 hover:underline">{l.firstName} {l.lastName}</Link>
                          <span className="block text-soft">{l.phone ? formatPhone(l.phone) : l.email}</span>
                        </td>
                        <td className="px-4 py-3">
                          {ask.what || <span className="text-soft">Not said</span>}
                          {ask.value && <span className="block font-semibold tabular-nums">{ask.value}</span>}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={l.status} />
                          {l.intakeSubmittedAt && <span className="block text-soft">Intake form done</span>}
                        </td>
                        <td className="px-4 py-3">{SOURCE_LABELS[l.source]}</td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums">{formatDate(l.createdAt, cfg.agency.timezone)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <ul className="mt-5 divide-y divide-line overflow-hidden rounded-box border border-line bg-white md:hidden">
                {leads.map((l) => {
                  const ask = leadAsk(l, productLabel);
                  return (
                    <li key={l.id}>
                      <Link href={`/agent/leads/${l.id}`} className="block px-4 py-3">
                        <span className="flex items-start justify-between gap-3">
                          <span className="min-w-0 text-lg font-bold leading-snug">{l.firstName} {l.lastName}</span>
                          <StatusBadge status={l.status} />
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3 text-base">
                          <span>{ask.what || SOURCE_LABELS[l.source]}{ask.value && <strong className="ml-2 tabular-nums">{ask.value}</strong>}</span>
                          <span className="text-soft">{formatDate(l.createdAt, cfg.agency.timezone)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}

      <details className="card" open={!!sp.error}>
        <summary className="cursor-pointer text-lg font-bold">Add a lead{cfg.features.insurance && " or existing client"}</summary>
        <p className="mt-2 max-w-prose text-base text-soft">
          {cfg.features.insurance
            ? "Add clients from your book to get annual review and policy anniversary reminders. "
            : "Add phone or walk-in leads so everything is in one place. "}
          Contacts you add here only get email (no SMS consent on file), and don&apos;t get the new-lead follow-up sequence.
          {cfg.features.septic && " To add an existing septic customer with their system, use the systems board."}
        </p>
        {sp.error && <p className="field-error">{sp.error}</p>}
        <form action={addLeadAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input name="firstName" label="First name" required />
          <Input name="lastName" label="Last name" />
          <Input name="email" label="Email" type="email" required />
          <Input name="phone" label="Phone" type="tel" />
          <label className="field-label">
            Status
            <select name="status" defaultValue="client" className="field-input mt-1 font-normal">
              {LEAD_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
          </label>
          <span />
          {cfg.features.insurance && (
            <>
              <Input name="reviewDate" label="Annual review date" type="date" />
              <Input name="policyAnniversary" label="Policy anniversary" type="date" />
            </>
          )}
          <div className="sm:col-span-2"><button className="btn-primary">Add lead</button></div>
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
