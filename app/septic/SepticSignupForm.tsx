"use client";

import { useEffect, useState } from "react";
import { YardModel } from "@/components/YardModel";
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

  const model = <YardModel type={systemType} used={used} />;
  const heading = (
    <div>
      <h1 className="title-1">{title}</h1>
      <p className="mt-5 max-w-prose text-lg leading-relaxed text-soft">{intro}</p>
    </div>
  );

  // Under the model on wide screens, right under the date on phones.
  const nextService = (
    <div aria-live="polite">
      {known ? (
        <>
          <h2 className="text-base font-medium tracking-normal text-soft">{previewDueNow ? "It may be due now" : "Your next service"}</h2>
          <p className="mt-1 text-4xl font-display leading-tight tracking-tight sm:text-5xl">{prettyDate(preview)}</p>
          <p className="mt-3 max-w-prose text-base leading-relaxed">
            That&apos;s {prettyInterval(months) === "year" ? "1 year" : prettyInterval(months)} after {prettyDate(lastDate)}.{" "}
            {previewDueNow ? "Sign up and we'll call to book a visit." : `Sign up and we'll remind you ${remindDays} days before.`}
          </p>
        </>
      ) : (
        <>
          <h2 className="title-3">Your next service</h2>
          <p className="mt-1.5 max-w-prose text-base leading-relaxed text-soft">
            {unknownDate ? "No problem. Sign up and we'll call to work out your schedule." : "Pick your system and the last service date, and the date it's next due shows up here."}
          </p>
        </>
      )}
    </div>
  );
  const page = "grid lg:min-h-[calc(100vh-5.5rem)] lg:grid-cols-2";
  const left = "px-5 pb-16 pt-8 sm:px-8 sm:pt-14 lg:ml-auto lg:w-full lg:max-w-[39rem] lg:pr-14";
  const right = "order-first bg-studio lg:order-none";

  if (state === "done") {
    return (
      <div className={page}>
        <div className={left}>
          <div role="status">
            <h1 className="title-1">You&apos;re signed up.</h1>
            <p className="mt-5 text-lg leading-relaxed">
              {dueNow ? "Your system may be due for service now. We'll call to check your schedule and book a visit." : nextDue ? <>Your next service looks due around <strong className="font-strong">{nextDue}</strong>. We&apos;ll remind you about a month ahead.</> : "We'll be in touch to confirm your schedule."}
            </p>
            <p className="mt-3 leading-relaxed text-soft">We&apos;ll email you a confirmation, unless you&apos;ve unsubscribed from our emails.</p>
          </div>
        </div>
        <div className={right}>{model}</div>
      </div>
    );
  }

  return (
    <div className={page}>
    <div className={left}>
    {heading}
    <form onSubmit={onSubmit} className="mt-10 space-y-6" noValidate={false}>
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
        <div className="mt-6 border-l-2 border-ink pl-5 lg:hidden">{nextService}</div>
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
    </div>
    <div className={right}>
      <div className="lg:sticky lg:top-0 lg:pt-10">
        {model}
        <div className="hidden px-12 pb-14 lg:block">{nextService}</div>
      </div>
    </div>
    </div>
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
