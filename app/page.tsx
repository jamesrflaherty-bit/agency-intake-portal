import Link from "next/link";
import { getConfig } from "@/config";
import type { ClientConfig } from "@/config/schema";
import { PublicPage } from "@/components/SiteChrome";
import { EstimatorEmbed } from "@/components/EstimatorEmbed";
import { HeroCalculator } from "@/components/HeroCalculator";
import { ServiceCycle } from "@/components/ServiceCycle";
import { YardModel } from "@/components/YardModel";

export default function Home() {
  const cfg = getConfig();
  const estimator = cfg.features.estimator && cfg.estimator?.publicUrl;
  const other = cfg.features.insurance || cfg.features.septic;
  return (
    <PublicPage bare>
      {cfg.features.insurance ? <InsuranceHome cfg={cfg} /> : cfg.features.septic && cfg.septic ? <SepticHome cfg={cfg} estimator={!!estimator} /> : <ContractorHero cfg={cfg} />}
      {estimator && (
        <section id="estimate" className={`wrap scroll-mt-4 ${other ? "pt-20 sm:pt-32" : ""}`}>
          {other && <h2 className="title-2 mb-8 max-w-2xl sm:mb-10">See a ballpark price before you call</h2>}
          <EstimatorEmbed url={cfg.estimator!.publicUrl!} title={`${cfg.agency.name} cost estimator`} />
        </section>
      )}
      {estimator && <AfterYouSend cfg={cfg} />}
      {!estimator && <div className="h-20 sm:h-32" />}
    </PublicPage>
  );
}

function ContractorHero({ cfg }: { cfg: ClientConfig }) {
  return (
    <section className="wrap grid gap-x-16 gap-y-5 pb-10 pt-8 sm:pb-14 sm:pt-16 lg:grid-cols-[1.5fr_1fr] lg:items-end">
      <h1 className="title-1">{cfg.copy.heroTitle}</h1>
      <p className="max-w-prose text-lg leading-relaxed text-soft lg:pb-2">{cfg.copy.heroBody}</p>
    </section>
  );
}

/** A real sequence, so it's numbered. Only says what the software and the business actually do. */
function AfterYouSend({ cfg }: { cfg: ClientConfig }) {
  const steps = [
    { t: "You get a copy", d: "We email you the price range you saw, so you have it in writing." },
    { t: `${cfg.agent.name} gets in touch`, d: "To ask about anything the estimator can't see, and to set a time to come out." },
    { t: "You get an exact price", d: "Once we've seen the job in person. The range online is a ballpark, not a quote." },
  ];
  return (
    <section className="wrap grid gap-10 py-20 sm:py-32 lg:grid-cols-[1fr_1.5fr] lg:gap-16">
      <h2 className="title-2 max-w-md">What happens after you send it</h2>
      <ol>
        {steps.map((s, i) => (
          <li key={s.t} className="grid gap-x-8 gap-y-2 border-t border-line py-6 last:border-b sm:grid-cols-[1fr_1.3fr] sm:py-8">
            <h3 className="title-3">{i + 1}. {s.t}</h3>
            <p className="leading-relaxed text-soft">{s.d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function SepticHome({ cfg, estimator }: { cfg: ClientConfig; estimator: boolean }) {
  const s = cfg.septic!;
  return (
    <>
      <section className="bg-studio">
        <div className="wrap grid gap-x-16 gap-y-6 pt-10 sm:pt-16 lg:grid-cols-[1.35fr_1fr] lg:items-end">
          <h1 className="title-1">{cfg.copy.heroTitle}</h1>
          <div className="lg:pb-2">
            <p className="max-w-prose text-lg leading-relaxed">{cfg.copy.heroBody}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3">
              <Link href="/septic" className="btn-primary px-6">Sign up for reminders</Link>
              {estimator && <a href="#estimate" className="link inline-flex min-h-12 items-center">See a ballpark price</a>}
            </div>
          </div>
        </div>
        <YardModel className="mx-auto max-w-[78rem]" />
      </section>
      <section className="wrap pt-20 sm:pt-32">
        <h2 className="title-2 max-w-2xl">Every service starts two clocks. We watch both.</h2>
        <ServiceCycle reportDays={s.reportDeadlineDays} remindDays={s.reminderDaysBefore} intervals={s.intervalMonths} />
      </section>
    </>
  );
}

function InsuranceHome({ cfg }: { cfg: ClientConfig }) {
  const { life, retirement } = cfg.calculators;
  return (
    <>
      <section className="overflow-hidden bg-studio">
        <div className="wrap grid items-center gap-x-10 gap-y-4 lg:grid-cols-[1fr_1.05fr]">
          <div className="pt-10 sm:pt-16 lg:py-16">
            <h1 className="title-1">{cfg.copy.heroTitle}</h1>
            <p className="mt-6 max-w-[34rem] text-lg leading-relaxed">{cfg.copy.heroBody}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/models/home.webp" alt="" width={1350} height={960} className="melt mx-auto w-full max-w-xl lg:max-w-none" />
        </div>
      </section>
      {life.enabled && (
        <HeroCalculator
          disclaimer={cfg.copy.calculatorDisclaimer ?? ""}
          defaults={{ incomeYears: life.defaultIncomeYears, educationPerChild: life.educationPerChild, finalExpenses: life.finalExpenses }}
        />
      )}
      <section className="wrap pt-20 sm:pt-28">
        {retirement.enabled && (
          <Next title="Will my savings last in retirement?" action={<Link href="/calculators/retirement" className="btn-secondary px-6">Check my retirement income</Link>}>
            Put the income you&apos;d like next to Social Security, any pension and your savings, and see whether they add up.
          </Next>
        )}
        <Next title="Ready to talk it over?" action={<Link href="/intake" className="btn-primary px-6">Start the questions</Link>}>
          Answer a few questions first, so {cfg.agent.name} can use the call to go through your options. It takes about 5 minutes. What you send is stored
          encrypted, and we never ask for your Social Security number here.
        </Next>
      </section>
    </>
  );
}

function Next({ title, action, children }: { title: string; action: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-16 gap-y-6 border-t border-line py-10 sm:py-14 lg:grid-cols-[1fr_1.1fr]">
      <h2 className="title-2 max-w-md">{title}</h2>
      <div>
        <p className="max-w-prose text-lg leading-relaxed text-soft">{children}</p>
        <div className="mt-7 [&>a]:w-full sm:[&>a]:w-auto">{action}</div>
      </div>
    </div>
  );
}
