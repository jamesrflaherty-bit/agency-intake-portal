import Link from "next/link";
import { getConfig } from "@/config";
import { PublicPage } from "@/components/SiteChrome";

export default function Home() {
  const cfg = getConfig();
  const { life, retirement } = cfg.calculators;
  const ins = cfg.features.insurance;
  return (
    <PublicPage>
      <section className="max-w-2xl">
        {cfg.agency.tagline && <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-brand">{cfg.agency.tagline}</p>}
        <h1 className="text-3xl font-bold leading-tight text-slate-900 sm:text-5xl">{cfg.copy.heroTitle}</h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">{cfg.copy.heroBody}</p>
      </section>

      {cfg.features.estimator && cfg.estimator?.publicUrl && (
        <section className="mt-10">
          <div className="card overflow-hidden p-0 sm:p-0">
            <iframe src={cfg.estimator.publicUrl} title={`${cfg.agency.name} cost estimator`} className="h-[900px] w-full border-0" loading="lazy" />
          </div>
          <p className="mt-3 text-sm text-slate-500">
            Prefer a full page? <a className="font-medium text-brand underline" href={cfg.estimator.publicUrl}>Open the estimator</a>
          </p>
        </section>
      )}

      {cfg.features.septic && (
        <section className="card mt-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{cfg.septic?.signupTitle}</h2>
            <p className="mt-1 text-slate-600">Tell us about your system once. We&apos;ll remind you before it&apos;s due and file the inspection report for you.</p>
          </div>
          <Link href="/septic" className="btn-primary w-full sm:w-auto">Sign up for reminders</Link>
        </section>
      )}

      {ins && (
      <section className="mt-10 grid gap-4 sm:grid-cols-2">
        {life.enabled && (
          <ToolCard
            href="/calculators/life"
            title="How much life insurance do I need?"
            body="Add up debts, income, mortgage and education costs to see the coverage your family would need."
            cta="Start the life calculator"
          />
        )}
        {retirement.enabled && (
          <ToolCard
            href="/calculators/retirement"
            title="Will my savings last in retirement?"
            body="Compare the income you want with Social Security, pensions and your savings to find any gap."
            cta="Start the retirement calculator"
          />
        )}
      </section>
      )}

      {ins && (
      <section className="card mt-6 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Ready to talk options?</h2>
          <p className="mt-1 text-slate-600">Share a few details ahead of time so your call is quick and useful. About 5 minutes.</p>
        </div>
        <Link href="/intake" className="btn-primary w-full sm:w-auto">
          Get started
        </Link>
      </section>
      )}

      {!ins && (
        <section className="mt-6 text-slate-600">
          Questions? Call <a className="font-semibold text-brand" href={`tel:${cfg.agency.phone.replace(/[^\d+]/g, "")}`}>{cfg.agency.phone}</a> or{" "}
          <Link className="font-semibold text-brand underline" href="/book">book a time</Link>.
        </section>
      )}
    </PublicPage>
  );
}

function ToolCard({ href, title, body, cta }: { href: string; title: string; body: string; cta: string }) {
  return (
    <Link href={href} className="card group block transition hover:border-brand/40 hover:shadow-md">
      <h2 className="text-xl font-bold text-slate-900">{title}</h2>
      <p className="mt-2 text-slate-600">{body}</p>
      <span className="mt-4 inline-block font-semibold text-brand group-hover:underline">{cta} →</span>
    </Link>
  );
}
