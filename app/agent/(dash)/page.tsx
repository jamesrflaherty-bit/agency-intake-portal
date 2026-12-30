import Link from "next/link";
import { getConfig } from "@/config";
import { LEAD_STATUSES, SOURCE_LABELS, statusLabel, listLeads, statusCounts, type LeadStatus } from "@/lib/leads";
import { formatDate, formatPhone, usd } from "@/lib/format";
import { addLeadAction } from "./actions";
import { StatusBadge } from "@/components/StatusBadge";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; error?: string }> }) {
  const cfg = getConfig();
  const sp = await searchParams;
  const status = (LEAD_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as LeadStatus) : undefined;
  const [leads, counts] = await Promise.all([listLeads({ status, search: sp.q }), statusCounts()]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const productLabel = Object.fromEntries(cfg.products.map((p) => [p.id, p.label]));
  const tab = (s?: LeadStatus) => {
    const qs = new URLSearchParams();
    if (s) qs.set("status", s);
    if (sp.q) qs.set("q", sp.q);
    return `/agent${qs.size ? `?${qs}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Leads</h1>
        <form className="flex gap-2" action="/agent">
          {status && <input type="hidden" name="status" value={status} />}
          <input name="q" defaultValue={sp.q} placeholder="Search name, email, phone" className="field-input w-full sm:w-72" />
          <button className="btn-secondary px-4 py-2">Search</button>
        </form>
      </div>

      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 text-sm" aria-label="Filter by status">
        <Tab href={tab()} active={!status} label="All" count={total} />
        {LEAD_STATUSES.map((s) => (
          <Tab key={s} href={tab(s)} active={status === s} label={statusLabel(s)} count={counts[s] ?? 0} />
        ))}
      </nav>

      {leads.length === 0 ? (
        <div className="card text-center text-slate-600">
          {total === 0
            ? cfg.features.estimator
              ? "No leads yet. Share your estimator link or add it to your website to get started."
              : cfg.features.septic
                ? "No sign-ups yet. Share your reminder sign-up page (/septic) or add existing customers below."
                : "No leads yet. Share your calculator links to get started."
            : "No leads match this filter."}
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {leads.map((l) => (
            <li key={l.id}>
              <Link href={`/agent/leads/${l.id}`} className="grid gap-1 px-4 py-3 hover:bg-slate-50 sm:grid-cols-[1.5fr_1fr_1fr_120px] sm:items-center sm:gap-4">
                <div>
                  <p className="font-semibold text-slate-900">
                    {l.firstName} {l.lastName}
                    {l.intakeSubmittedAt && <span className="ml-2 rounded bg-green-100 px-1.5 py-0.5 text-xs font-medium text-green-800">Intake done</span>}
                  </p>
                  <p className="text-sm text-slate-500">{l.email}{l.phone && ` · ${formatPhone(l.phone)}`}</p>
                </div>
                <p className="text-sm text-slate-600">
                  {SOURCE_LABELS[l.source]}
                  {l.interests.length > 0 && ` · ${l.interests.map((i) => productLabel[i] ?? i).join(", ")}`}
                  {l.estimates.length > 0 && (() => {
                    const e = l.estimates[l.estimates.length - 1];
                    return ` · ${e.project} ${usd(e.low)}–${usd(e.high)}`;
                  })()}
                </p>
                <p><StatusBadge status={l.status} /></p>
                <p className="text-sm text-slate-500 sm:text-right">{formatDate(l.createdAt, cfg.agency.timezone)}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <details className="card">
        <summary className="cursor-pointer font-semibold text-slate-900">+ Add a lead{cfg.features.insurance && " or existing client"}</summary>
        <p className="mt-2 text-sm text-slate-600">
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
          <div className="sm:col-span-2"><button className="btn-primary">Add</button></div>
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

function Tab({ href, active, label, count }: { href: string; active: boolean; label: string; count: number }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`whitespace-nowrap rounded-full border px-3 py-1.5 font-medium ${active ? "border-brand bg-brand text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
    >
      {label} <span className={active ? "opacity-80" : "text-slate-400"}>{count}</span>
    </Link>
  );
}
