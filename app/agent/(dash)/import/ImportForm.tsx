"use client";

import Link from "@/app/agent/AppLink";
import { useMemo, useState } from "react";
import { importChunks, planImport, POLICY_LABELS } from "@/lib/crm-rules";
import { formatPhone, usd } from "@/lib/format";
import { prettyDate } from "@/lib/septic-dates";
import { importClientsAction, type ImportSum } from "../crm-actions";

const SAMPLE = "First name,Last name,Phone,Email,Address,Product,Company,Amount,Issue date,Guarantee ends,Review date\r\nPat,Example,330-555-0100,pat@example.com,\"1 Main St, Wadsworth\",Fixed annuity,Sample Life,50000,3/9/2022,3/9/2027,3/1/2027\r\n";

export function ImportForm() {
  const [list, setList] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<ImportSum | null>(null);
  const plan = useMemo(() => (list.trim() ? planImport(list) : null), [list]);
  const busy = progress !== null;

  async function save() {
    if (!plan?.rows.length || busy) return;
    const parts = importChunks(plan.rows), sum = { added: 0, matched: 0, policies: 0 };
    setError("");
    try {
      for (let i = 0; i < parts.length; i++) {
        setProgress(Math.round((i / parts.length) * 100));
        const r = await importClientsAction(parts[i]);
        if (!r) throw new Error("refused");
        sum.added += r.added; sum.matched += r.matched; sum.policies += r.policies;
      }
      setDone(sum);
    } catch {
      setError(`Saving stopped after ${sum.added + sum.matched} of ${plan.rows.length} clients. Check your connection and press Save again. Nobody is added twice.`);
    }
    setProgress(null);
  }

  if (done) {
    return (
      <section className="mt-10 border-t border-line pt-10" role="status">
        <h2 className="title-2">{done.added} {done.added === 1 ? "client" : "clients"} added</h2>
        <p className="mt-3 text-lg text-soft">
          {done.policies} {done.policies === 1 ? "policy" : "policies"} saved.{done.matched > 0 && ` ${done.matched} already in your book.`}{plan && plan.problems.length > 0 && ` ${plan.problems.length} left out.`}
        </p>
        <div className="mt-6 flex flex-wrap gap-2"><Link href="/agent/coming-up" className="btn-primary">See who to call</Link><Link href="/agent" className="btn-secondary">All leads</Link></div>
      </section>
    );
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="mt-10 space-y-8 border-t border-line pt-10">
      <div className="grid gap-6 lg:grid-cols-2">
        <label className="field-label">Choose a CSV file
          <input type="file" accept=".csv,.txt,.tsv,text/csv" className="field-input mt-1 font-normal" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setList(await f.text()); }} />
        </label>
        <p className="self-end text-base text-soft">
          The only column you need is Name, plus a phone or email. <a className="link" download="client-list-sample.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`}>Get a sample file</a> with every column it understands.
        </p>
      </div>
      <label className="field-label">Or paste from your spreadsheet
        <textarea value={list} onChange={(e) => setList(e.target.value)} className="field-input mt-1 min-h-40 font-normal" />
      </label>

      {plan && (
        <section aria-live="polite">
          <h2 className="title-2">{plan.rows.length} ready to save{plan.problems.length > 0 && `, ${plan.problems.length} to fix`}</h2>
          {plan.ignored.length > 0 && <p className="mt-3 max-w-prose text-base text-soft">These columns won&apos;t be saved: {plan.ignored.join(", ")}.</p>}
          {plan.problems.length > 0 && (
            <ul className="mt-4 space-y-1 text-base text-late">
              {plan.problems.slice(0, 8).map((p) => <li key={`${p.line}${p.why}`}>Row {p.line}: {p.why}</li>)}
              {plan.problems.length > 8 && <li>And {plan.problems.length - 8} more. Rows with problems are left out.</li>}
            </ul>
          )}
          {plan.rows.length > 0 && (
            <ul className="mt-6 divide-y divide-line border-y border-line">
              {plan.rows.slice(0, 5).map((r) => (
                <li key={r.line} className="flex flex-wrap items-baseline justify-between gap-x-6 py-3.5">
                  <span><strong className="font-strong">{r.firstName} {r.lastName}</strong> <span className="text-soft">{r.phone ? formatPhone(r.phone) : r.email}</span></span>
                  <span className="text-soft">{[r.kind && POLICY_LABELS[r.kind], r.amount != null && usd(r.amount), r.keyDate && `ends ${prettyDate(r.keyDate)}`].filter(Boolean).join(", ")}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {error && <p role="alert" className="text-lg font-strong text-late">{error}</p>}
      <button className="btn-primary" disabled={busy || !plan?.rows.length}>{busy ? `Saving, ${progress}%` : plan?.rows.length ? `Save ${plan.rows.length} ${plan.rows.length === 1 ? "client" : "clients"}` : "Save clients"}</button>
    </form>
  );
}
