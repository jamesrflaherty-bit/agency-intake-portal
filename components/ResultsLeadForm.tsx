"use client";

import Link from "next/link";
import { useState } from "react";

type Props = {
  calculator: "life" | "retirement";
  inputs: Record<string, number>;
  smsConsentText: string;
  agencyName: string;
};

/** "Email me my results" — turns an anonymous calculator visit into a lead. */
export function ResultsLeadForm({ calculator, inputs, smsConsentText, agencyName }: Props) {
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [smsConsent, setSmsConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setError("");
    const res = await fetch("/api/calculator-lead", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ calculator, firstName, email, phone, smsConsent: smsConsent && !!phone, inputs, website }),
    }).catch(() => null);
    if (!res?.ok) {
      const body = res ? await res.json().catch(() => ({})) : {};
      setError(body.error ?? "Something went wrong. Please try again or call us.");
      setState("error");
      return;
    }
    try {
      sessionStorage.setItem("intake-prefill", JSON.stringify({ firstName, email, phone }));
    } catch {}
    setState("done");
  }

  if (state === "done") {
    return (
      <div className="card border-green-200 bg-green-50">
        <h3 className="text-lg font-bold text-green-900">Thanks, {firstName}! Your results are on the way.</h3>
        <p className="mt-1 text-green-900">
          Want a real recommendation? Share a few more details and pick a time to talk with {agencyName}.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Link href="/intake" className="btn-primary">Continue to a quick intake</Link>
          <Link href="/book" className="btn-secondary">Just book a call</Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <div>
        <h3 className="text-lg font-bold text-slate-900">Want a copy, and a second opinion?</h3>
        <p className="mt-1 text-sm text-slate-600">We&apos;ll email your numbers and an agent from {agencyName} can follow up. No obligation.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="rl-first">First name</label>
          <input id="rl-first" className="field-input" required autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </div>
        <div>
          <label className="field-label" htmlFor="rl-email">Email</label>
          <input id="rl-email" className="field-input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label" htmlFor="rl-phone">Mobile phone <span className="font-normal text-slate-500">(optional)</span></label>
          <input id="rl-phone" className="field-input" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
      </div>
      {phone && (
        <label className="flex items-start gap-3 text-sm text-slate-700">
          <input type="checkbox" className="mt-1 size-4" checked={smsConsent} onChange={(e) => setSmsConsent(e.target.checked)} />
          <span>{smsConsentText}</span>
        </label>
      )}
      {/* Honeypot for bots; hidden from people and screen readers. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={website} onChange={(e) => setWebsite(e.target.value)} />
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn-primary w-full sm:w-auto" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Email me my results"}
      </button>
    </form>
  );
}
