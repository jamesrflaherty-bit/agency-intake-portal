import Link from "next/link";
import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { formatPhone } from "@/lib/format";
import { dueState, addDays, listSystems, prettyDate, SYSTEM_LABELS, SYSTEM_TYPES, today, type SepticSystem } from "@/lib/septic";
import { addSystemAction, deleteSystemAction, logServiceAction, markFiledAction, updateSystemAction } from "./actions";

export const metadata = { title: "Septic systems" };

const DUE_BADGE = {
  overdue: "bg-red-100 text-red-800",
  due_soon: "bg-amber-100 text-amber-900",
  ok: "bg-green-100 text-green-800",
  unknown: "bg-slate-100 text-slate-600",
} as const;
const DUE_LABEL = { overdue: "Overdue", due_soon: "Due soon", ok: "On schedule", unknown: "No date" } as const;

export default async function SystemsPage({ searchParams }: { searchParams: Promise<{ view?: string; error?: string }> }) {
  await requireAgent();
  const cfg = getConfig();
  if (!cfg.features.septic || !cfg.septic) notFound();
  const sp = await searchParams;
  const todayIso = today(new Date(), cfg.agency.timezone);
  const all = await listSystems();
  const reportsOpen = all.flatMap((s) => s.openReports.map((r) => ({ s, r, late: r.dueDate < todayIso }))).sort((a, b) => a.r.dueDate.localeCompare(b.r.dueDate));
  const due90 = all.filter((s) => !s.nextDueDate || s.nextDueDate <= addDays(todayIso, 90));
  const view = sp.view === "all" ? "all" : "due";
  const shown = view === "all" ? all : due90;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Septic systems</h1>
          <p className="text-sm text-slate-600">
            {all.length} systems · {due90.length} due within 90 days or no date · {reportsOpen.filter((x) => x.late).length} reports late
          </p>
        </div>
        <nav className="flex gap-2 text-sm">
          <Link href="/agent/systems" aria-current={view === "due" ? "page" : undefined} className={`rounded-full border px-3 py-1.5 font-medium ${view === "due" ? "border-brand bg-brand text-white" : "border-slate-300 bg-white text-slate-700"}`}>Due in 90 days</Link>
          <Link href="/agent/systems?view=all" aria-current={view === "all" ? "page" : undefined} className={`rounded-full border px-3 py-1.5 font-medium ${view === "all" ? "border-brand bg-brand text-white" : "border-slate-300 bg-white text-slate-700"}`}>All systems</Link>
        </nav>
      </div>

      {sp.error && <p role="alert" className="field-error">{sp.error}</p>}

      <section className="card">
        <h2 className="text-lg font-bold text-slate-900">Health department reports</h2>
        <p className="mt-1 text-sm text-slate-600">
          Each inspection record is due to the board of health within {cfg.septic.reportDeadlineDays} days of the service. You get an email {cfg.septic.reportAlertDaysBefore} days before the deadline.
        </p>
        {reportsOpen.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Nothing waiting to be filed.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {reportsOpen.map(({ s, r, late }) => {
              return (
                <li key={r.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <Link href={`/agent/leads/${s.leadId}`} className="font-semibold text-slate-900 hover:underline">{s.firstName} {s.lastName}</Link>
                    <p className="text-sm text-slate-600">{s.address} · serviced {prettyDate(r.serviceDate)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${late ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>
                      {late ? "Late: was due" : "Due"} {prettyDate(r.dueDate)}
                    </span>
                    <form action={markFiledAction}>
                      <input type="hidden" name="reportId" value={r.id} />
                      <button className="btn-secondary px-3 py-1.5 text-sm">Mark filed</button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {shown.length === 0 ? (
        <div className="card text-center text-slate-600">{view === "due" ? "Nothing due in the next 90 days." : "No systems yet. Share your sign-up page (/septic) or add customers below."}</div>
      ) : (
        <ul className="space-y-3">
          {shown.map((s) => <SystemRow key={s.id} s={s} todayIso={todayIso} />)}
        </ul>
      )}

      <details className="card">
        <summary className="cursor-pointer font-semibold text-slate-900">+ Add an existing customer&apos;s system</summary>
        <p className="mt-2 text-sm text-slate-600">
          No welcome message is sent. If you enter a last service date and it&apos;s already due, they get a reminder the next morning. Leave the date blank to hold reminders until you set one.
        </p>
        <form action={addSystemAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <In name="firstName" label="First name" required />
          <In name="lastName" label="Last name" />
          <In name="email" label="Email" type="email" required />
          <In name="phone" label="Phone" type="tel" />
          <div className="sm:col-span-2"><In name="address" label="Property address" required /></div>
          <label className="field-label">
            County
            <select name="county" className="field-input mt-1 font-normal">{cfg.septic.counties.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          <label className="field-label">
            System type
            <select name="systemType" className="field-input mt-1 font-normal">{SYSTEM_TYPES.map((t) => <option key={t} value={t}>{SYSTEM_LABELS[t]}</option>)}</select>
          </label>
          <In name="lastServiceDate" label="Last service (blank if unknown)" type="date" />
          <div className="sm:col-span-2"><button className="btn-primary">Add system</button></div>
        </form>
      </details>
    </div>
  );
}

function SystemRow({ s, todayIso }: { s: SepticSystem; todayIso: string }) {
  const state = dueState(s, todayIso);
  return (
    <li className="card">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href={`/agent/leads/${s.leadId}`} className="text-lg font-semibold text-slate-900 hover:underline">{s.firstName} {s.lastName}</Link>
          <p className="text-sm text-slate-600">{s.address}{s.county ? ` · ${s.county} County` : ""}{s.phone ? ` · ${formatPhone(s.phone)}` : ""}</p>
          <p className="mt-1 text-sm text-slate-600">
            {SYSTEM_LABELS[s.systemType]} · every {s.intervalMonths} months · last service {s.lastServiceDate ? prettyDate(s.lastServiceDate) : "unknown"}
            {s.permitNumber && ` · permit ${s.permitNumber}`}
          </p>
        </div>
        <span className={`self-start rounded-full px-2.5 py-0.5 text-xs font-semibold ${DUE_BADGE[state]}`}>
          {DUE_LABEL[state]}{s.nextDueDate ? `: ${prettyDate(s.nextDueDate)}` : ""}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-4 border-t border-slate-100 pt-3">
        <form action={logServiceAction} className="flex items-end gap-2">
          <input type="hidden" name="systemId" value={s.id} />
          <label className="field-label text-sm">
            Serviced on
            <input type="date" name="serviceDate" required defaultValue={todayIso} max={todayIso} className="field-input mt-1 py-1.5 font-normal" />
          </label>
          <button className="btn-primary px-3 py-2 text-sm">Log service</button>
        </form>
        <details>
          <summary className="cursor-pointer text-sm font-medium text-brand">Edit schedule</summary>
          <form action={updateSystemAction} className="mt-2 flex flex-wrap items-end gap-2">
            <input type="hidden" name="systemId" value={s.id} />
            <label className="field-label text-sm">Every (months)<input name="intervalMonths" type="number" min={1} max={120} defaultValue={s.intervalMonths} className="field-input mt-1 w-24 py-1.5 font-normal" /></label>
            <label className="field-label text-sm">Next due<input name="nextDueDate" type="date" defaultValue={s.nextDueDate ?? ""} className="field-input mt-1 py-1.5 font-normal" /></label>
            <label className="field-label text-sm">Permit #<input name="permitNumber" defaultValue={s.permitNumber} maxLength={60} className="field-input mt-1 w-36 py-1.5 font-normal" /></label>
            <button className="btn-secondary px-3 py-2 text-sm">Save</button>
          </form>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-slate-600">Remove this system</summary>
            <form action={deleteSystemAction} className="mt-2">
              <input type="hidden" name="systemId" value={s.id} />
              <button className="font-medium text-red-700 underline">Yes, remove it and its report history</button>
            </form>
          </details>
        </details>
      </div>
    </li>
  );
}

function In({ label, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="field-label">
      {label}
      <input className="field-input mt-1 font-normal" {...rest} />
    </label>
  );
}
