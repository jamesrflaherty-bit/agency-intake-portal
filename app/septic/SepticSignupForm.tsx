"use client";

import { useEffect, useState } from "react";
import { SKY, YardSection } from "@/components/YardSection";
import { addDays, addMonths, daysBetween, prettyDate, prettyInterval, today, type SystemType } from "@/lib/septic-dates";

type Opt = { id: SystemType; label: string };

type Props = {
  title: string;
  intro: string;
  counties: string[];
  systemTypes: Opt[];
  intervalMonths: Record<SystemType, number>;
  remindDays: number;
  timeZone: string;
  smsConsentText: string;
  permitNote: string;
};

export function SepticSignupForm({ title, intro, counties, systemTypes, intervalMonths, remindDays, timeZone, smsConsentText, permitNote }: Props) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const [nextDue, setNextDue] = useState("");
  const [dueNow, setDueNow] = useState(false);
  // Set in the browser: this page is built ahead of time, so a date worked out on the server goes stale.
  const [maxDate, setMaxDate] = useState<string>();
  useEffect(() => setMaxDate(today(new Date(), timeZone)), [timeZone]);
  const [systemType, setSystemType] = useState<SystemType>("not_sure");
  const [lastDate, setLastDate] = useState("");
  const [unknownDate, setUnknownDate] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const f = new FormData(e.currentTarget);
    const body = {
      firstName: f.get("firstName"),
      lastName: f.get("lastName"),
      email: f.get("email"),
      phone: f.get("phone"),
      smsConsent: f.get("smsConsent") === "on",
      address: f.get("address"),
      county: f.get("county"),
      systemType: f.get("systemType"),
      lastServiceDate: unknownDate ? "" : f.get("lastServiceDate"),
      website: f.get("website"),
    };
    setState("sending");
    try {
      const res = await fetch("/api/septic-signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json()) as { ok?: boolean; error?: string; nextDue?: string; dueNow?: boolean };
      if (!res.ok || !data.ok) throw new Error(data.error || "Something went wrong. Please call us instead.");
      setNextDue(data.nextDue ?? "");
      setDueNow(!!data.dueNow);
      setState("done");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  }

  // The same rule the server uses: last service plus the usual interval for this kind of system.
  const months = intervalMonths[systemType];
  const known = !unknownDate && !!maxDate && lastDate >= "1950-01-01" && lastDate <= maxDate;
  const preview = known ? addMonths(lastDate, months) : "";
  const previewDueNow = known && preview <= addDays(maxDate, remindDays);
  const used = known ? daysBetween(lastDate, maxDate) / Math.max(1, daysBetween(lastDate, preview)) : 0.35;

  const drawing = (
    <div style={{ background: SKY }}>
      <div className="wrap pb-4 pt-10 sm:pb-0 sm:pt-14">
        <h1 className="max-w-3xl text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">{title}</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed">{intro}</p>
      </div>
      <YardSection type={systemType} used={used} />
    </div>
  );

  // Beside the form on wide screens, right under the date on phones.
  const nextService = (
    <aside className="rounded-box bg-[#4a3527] p-6 text-white" aria-live="polite">
      {known ? (
        <>
          <h2 className="text-lg font-semibold">{previewDueNow ? "It may be due now" : "Your next service"}</h2>
          <p className="mt-1 text-4xl font-extrabold leading-tight tracking-tight">{prettyDate(preview)}</p>
          <p className="mt-3 text-base leading-relaxed">
            That&apos;s {prettyInterval(months) === "year" ? "1 year" : prettyInterval(months)} after {prettyDate(lastDate)}.{" "}
            {previewDueNow ? "Sign up and we'll call to book a visit." : `Sign up and we'll remind you ${remindDays} days before.`}
          </p>
        </>
      ) : (
        <>
          <h2 className="text-lg font-semibold">Your next service</h2>
          <p className="mt-2 text-base leading-relaxed">
            {unknownDate ? "No problem. Sign up and we'll call to work out your schedule." : "Pick your system and the last service date, and the date it's next due shows up here."}
          </p>
        </>
      )}
    </aside>
  );

  if (state === "done") {
    return (
      <>
      {drawing}
      <div className="wrap py-12 sm:py-16">
      <div className="card max-w-2xl border-l-8 border-l-[#2f5d3a] text-lg" role="status">
        <h2 className="text-2xl font-bold">You&apos;re signed up.</h2>
        <p className="mt-2">
          {dueNow ? "Your system may be due for service now. We'll call to check your schedule and book a visit." : nextDue ? <>Your next service looks due around <strong>{nextDue}</strong>. We&apos;ll remind you about a month ahead.</> : "We'll be in touch to confirm your schedule."}
        </p>
        <p className="mt-2 text-soft">We&apos;ll email you a confirmation, unless you&apos;ve unsubscribed from our emails.</p>
      </div>
      </div>
      </>
    );
  }

  return (
    <>
    {drawing}
    <div className="wrap grid gap-8 py-10 sm:py-14 lg:grid-cols-[1fr_340px] lg:items-start">
    <form onSubmit={onSubmit} className="space-y-6" noValidate={false}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="firstName" label="First name" required autoComplete="given-name" />
        <Field name="lastName" label="Last name" autoComplete="family-name" />
        <Field name="email" label="Email" type="email" required autoComplete="email" />
        <Field name="phone" label="Phone" type="tel" autoComplete="tel" />
      </div>
      <Field name="address" label="Property address" required autoComplete="street-address" />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="field-label">
          County
          <select name="county" required className="field-input mt-1 font-normal" defaultValue="">
            <option value="" disabled>Choose…</option>
            {counties.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="field-label">
          Type of system
          <select name="systemType" required className="field-input mt-1 font-normal" value={systemType} onChange={(e) => setSystemType(e.target.value as SystemType)}>
            {systemTypes.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
      </div>
      <div>
        <label className="field-label">
          Last time it was pumped or inspected
          <input name="lastServiceDate" type="date" disabled={unknownDate} required={!unknownDate} max={maxDate} value={lastDate} onChange={(e) => setLastDate(e.target.value)} className="field-input mt-1 font-normal" />
        </label>
        <label className="mt-2 flex min-h-11 items-center gap-3 text-base text-ink">
          <input type="checkbox" checked={unknownDate} onChange={(e) => setUnknownDate(e.target.checked)} className="size-5" /> I don&apos;t know
        </label>
        <p className="mt-2 text-base text-soft">{permitNote}</p>
        <div className="mt-5 lg:hidden">{nextService}</div>
      </div>
      <label className="flex items-start gap-3 text-base text-ink">
        <input type="checkbox" name="smsConsent" className="mt-0.5 size-5 shrink-0" /> <span>{smsConsentText}</span>
      </label>
      <div aria-hidden="true" className="hidden">
        <label>Website <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn-primary w-full sm:w-auto" disabled={state === "sending"}>
        {state === "sending" ? "Signing you up…" : "Remind me when it's due"}
      </button>
      <p className="text-base text-soft">Your details are stored encrypted and only used by us to service your system.</p>
    </form>
    <div className="hidden lg:sticky lg:top-6 lg:block">{nextService}</div>
    </div>
    </>
  );
}

function Field({ label, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="field-label">
      {label}
      <input className="field-input mt-1 font-normal" {...rest} />
    </label>
  );
}
