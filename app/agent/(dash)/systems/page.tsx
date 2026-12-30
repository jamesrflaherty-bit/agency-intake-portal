import Link from "next/link";
import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { formatPhone } from "@/lib/format";
import { PhoneIcon } from "@/components/SiteChrome";
import { dueColor, DueTimeline } from "../_parts/DueTimeline";
import { addDays, daysBetween, listSystems, prettyDate, SYSTEM_LABELS, SYSTEM_TYPES, today, type SepticSystem } from "@/lib/septic";
import { addSystemAction, deleteSystemAction, logServiceAction, markFiledAction, updateSystemAction } from "./actions";

export const metadata = { title: "Septic systems" };

function dueText(s: SepticSystem, todayIso: string) {
  if (!s.nextDueDate) return "No date yet";
  const d = daysBetween(todayIso, s.nextDueDate);
  if (d === 0) return "Due today";
  const n = Math.abs(d);
  const span = n < 60 ? `${n} ${n === 1 ? "day" : "days"}` : `${Math.round(n / 30.4)} months`;
  return d < 0 ? `${span} overdue` : `Due in ${span}`;
}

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
  // Longest overdue first, then by date. Systems with no date go last; the line above the list counts them.
  const shown = [...(view === "all" ? all : due90)].sort((a, b) => (a.nextDueDate ?? "9999").localeCompare(b.nextDueDate ?? "9999"));

  const lateCount = reportsOpen.filter((x) => x.late).length;
  const noDate = all.filter((s) => !s.nextDueDate).length;

  return (
    <div className="space-y-12">
      {sp.error && <p role="alert" className="rounded-box border-l-8 border-[#b3261e] bg-white p-4 text-lg font-semibold">{sp.error}</p>}

      <section>
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
          {lateCount > 0
            ? `${lateCount} ${lateCount === 1 ? "report is" : "reports are"} late to the health department`
            : reportsOpen.length > 0
              ? `${reportsOpen.length} ${reportsOpen.length === 1 ? "report" : "reports"} to file with the health department`
              : "No health department reports to file"}
        </h1>
        <p className="mt-2 max-w-prose text-lg text-soft">
          Each inspection record is due within {cfg.septic.reportDeadlineDays} days of the service. We email you {cfg.septic.reportAlertDaysBefore} days before the deadline.
        </p>
        {reportsOpen.length > 0 && (
          <ul className="mt-5 divide-y divide-line overflow-hidden rounded-box border border-line bg-white">
            {reportsOpen.map(({ s, r, late }) => {
              const d = Math.abs(daysBetween(todayIso, r.dueDate));
              return (
                <li key={r.id} className="grid grid-cols-[84px_1fr] sm:grid-cols-[112px_1fr_auto]">
                  <p className={`flex flex-col items-center justify-center px-1 py-3 text-center leading-none ${late ? "bg-[#b3261e] text-white" : "bg-[#f0c14b] text-ink"}`}>
                    <span className="text-3xl font-extrabold tabular-nums">{d}</span>
                    <span className="mt-1 text-base font-semibold">{d === 1 ? "day" : "days"} {late ? "late" : "left"}</span>
                  </p>
                  <div className="min-w-0 px-4 py-3">
                    <Link href={`/agent/leads/${s.leadId}`} className="text-lg font-bold underline-offset-4 hover:underline">{s.firstName} {s.lastName}</Link>
                    <p className="text-base">{s.address}</p>
                    <p className="text-base text-soft">Serviced {prettyDate(r.serviceDate)}. Report {late ? "was due" : "due"} {prettyDate(r.dueDate)}.</p>
                  </div>
                  <form action={markFiledAction} className="col-span-2 flex items-center px-4 pb-4 pt-3 sm:col-span-1 sm:py-0">
                    <input type="hidden" name="reportId" value={r.id} />
                    <button className="btn-secondary w-full whitespace-nowrap" aria-label={`Mark the report for ${s.firstName} ${s.lastName} as filed`}>Mark filed</button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight">Service due in the next 90 days</h2>
        {all.length > 0 && <div className="mt-5"><DueTimeline systems={all} todayIso={todayIso} /></div>}
        {noDate > 0 && <p className="mt-2 text-lg">{noDate} {noDate === 1 ? "system has" : "systems have"} no due date. Call to find out when {noDate === 1 ? "it was" : "they were"} last serviced.</p>}

        <nav aria-label="Which systems to list" className="mt-6 flex flex-wrap gap-2">
          {([["due", "/agent/systems", "Due in 90 days", due90.length], ["all", "/agent/systems?view=all", "All systems", all.length]] as const).map(([v, href, label, n]) => (
            <Link key={v} href={href} aria-current={view === v ? "page" : undefined} className={`${view === v ? "btn bg-ink text-white" : "btn-secondary"}`}>
              {label} <span className="font-medium tabular-nums">({n})</span>
            </Link>
          ))}
        </nav>

        {shown.length === 0 ? (
          <div className="mt-4 rounded-box border border-line bg-white p-6 text-lg text-soft">
            {all.length === 0 ? <>No systems yet. Share <Link href="/septic" className="link">your sign-up page</Link>, or add your existing customers below.</> : "Nothing is due in the next 90 days."}
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-line overflow-hidden rounded-box border border-line bg-white">
            {shown.map((s) => <SystemRow key={s.id} s={s} todayIso={todayIso} />)}
          </ul>
        )}
      </section>

      <details className="card" open={!!sp.error}>
        <summary className="cursor-pointer text-lg font-bold">Add an existing customer&apos;s system</summary>
        <p className="mt-2 max-w-prose text-base text-soft">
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
  return (
    <li className="grid gap-4 border-l-8 p-4 sm:p-5 lg:grid-cols-[1fr_auto] lg:items-start" style={{ borderLeftColor: dueColor(s.nextDueDate, todayIso) }}>
      <div className="min-w-0">
        <p className="text-lg font-bold">{dueText(s, todayIso)}{s.nextDueDate && <span className="ml-2 font-normal text-soft">{prettyDate(s.nextDueDate)}</span>}</p>
        <Link href={`/agent/leads/${s.leadId}`} className="text-xl font-bold underline-offset-4 hover:underline">{s.firstName} {s.lastName}</Link>
        <p className="text-base">{s.address}{s.county ? `, ${s.county} County` : ""}</p>
        <p className="text-base text-soft">
          {SYSTEM_LABELS[s.systemType]}, every {s.intervalMonths} months. Last service {s.lastServiceDate ? prettyDate(s.lastServiceDate) : "unknown"}.
          {s.permitNumber && ` Permit ${s.permitNumber}.`}
        </p>
        {s.phone && <a href={`tel:+1${s.phone}`} className="btn-secondary btn-sm mt-3"><PhoneIcon /> Call <span className="tabular-nums">{formatPhone(s.phone)}</span></a>}
      </div>
      <div className="lg:w-80">
        <form action={logServiceAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="systemId" value={s.id} />
          <label className="field-label text-base">
            Serviced on
            <input type="date" name="serviceDate" required defaultValue={todayIso} max={todayIso} className="field-input mt-1 font-normal" />
          </label>
          <button className="btn-secondary min-h-12 whitespace-nowrap">Log service</button>
        </form>
        <details className="mt-3">
          <summary className="link w-fit cursor-pointer">Edit schedule</summary>
          <form action={updateSystemAction} className="mt-2 flex flex-wrap items-end gap-2">
            <input type="hidden" name="systemId" value={s.id} />
            <label className="field-label text-base">Every (months)<input name="intervalMonths" type="number" min={1} max={120} defaultValue={s.intervalMonths} className="field-input mt-1 w-28 font-normal" /></label>
            <label className="field-label text-base">Next due<input name="nextDueDate" type="date" defaultValue={s.nextDueDate ?? ""} className="field-input mt-1 font-normal" /></label>
            <label className="field-label text-base">Permit #<input name="permitNumber" defaultValue={s.permitNumber} maxLength={60} className="field-input mt-1 w-40 font-normal" /></label>
            <button className="btn-secondary">Save</button>
          </form>
          <details className="mt-3 text-base">
            <summary className="cursor-pointer text-soft">Remove this system</summary>
            <form action={deleteSystemAction} className="mt-2">
              <input type="hidden" name="systemId" value={s.id} />
              <button className="font-medium text-red-800 underline">Yes, remove it and its report history</button>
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
