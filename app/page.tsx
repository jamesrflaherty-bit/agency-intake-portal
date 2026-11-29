import Link from "next/link";
import { getConfig } from "@/config";
import { PublicPage } from "@/components/SiteChrome";

export default function Home() {
  const cfg = getConfig();
  const { life, retirement } = cfg.calculators;
  return (
    <PublicPage>
      <section className="max-w-2xl">
        {cfg.agency.tagline && <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-brand">{cfg.agency.tagline}</p>}
        <h1 className="text-3xl font-bold leading-tight text-slate-900 sm:text-5xl">{cfg.copy.heroTitle}</h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">{cfg.copy.heroBody}</p>
      </section>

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

      <section className="card mt-6 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Ready to talk options?</h2>
          <p className="mt-1 text-slate-600">Share a few details ahead of time so your call is quick and useful. About 5 minutes.</p>
        </div>
        <Link href="/intake" className="btn-primary w-full sm:w-auto">
          Get started
        </Link>
      </section>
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
