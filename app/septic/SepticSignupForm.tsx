"use client";

import { useEffect, useState } from "react";

type Opt = { id: string; label: string };

export function SepticSignupForm({ counties, systemTypes, smsConsentText, permitNote }: { counties: string[]; systemTypes: Opt[]; smsConsentText: string; permitNote: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const [nextDue, setNextDue] = useState("");
  const [dueNow, setDueNow] = useState(false);
  // Set in the browser: this page is built ahead of time, so a date worked out on the server goes stale.
  const [maxDate, setMaxDate] = useState<string>();
  useEffect(() => setMaxDate(new Date().toLocaleDateString("en-CA")), []);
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

  if (state === "done") {
    return (
      <div className="card border-green-200 bg-green-50 text-green-900" role="status">
        <h2 className="text-xl font-bold">You&apos;re signed up.</h2>
        <p className="mt-2">
          {dueNow ? "Your system may be due for service now. We'll call to check your schedule and book a visit." : nextDue ? <>Your next service looks due around <strong>{nextDue}</strong>. We&apos;ll remind you about a month ahead.</> : "We'll be in touch to confirm your schedule."}
        </p>
        <p className="mt-2 text-sm">We&apos;ll email you a confirmation, unless you&apos;ve unsubscribed from our emails.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-5" noValidate={false}>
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
          <select name="systemType" required className="field-input mt-1 font-normal" defaultValue="not_sure">
            {systemTypes.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
      </div>
      <div>
        <label className="field-label">
          Last time it was pumped or inspected
          <input name="lastServiceDate" type="date" disabled={unknownDate} required={!unknownDate} max={maxDate} className="field-input mt-1 font-normal" />
        </label>
        <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={unknownDate} onChange={(e) => setUnknownDate(e.target.checked)} className="size-4" /> I don&apos;t know
        </label>
        <p className="mt-2 text-xs text-slate-500">{permitNote}</p>
      </div>
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" name="smsConsent" className="mt-0.5 size-4" /> <span>{smsConsentText}</span>
      </label>
      <div aria-hidden="true" className="hidden">
        <label>Website <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn-primary w-full sm:w-auto" disabled={state === "sending"}>
        {state === "sending" ? "Signing you up…" : "Remind me when it's due"}
      </button>
      <p className="text-xs text-slate-500">Your details are stored encrypted and only used by us to service your system.</p>
    </form>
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
