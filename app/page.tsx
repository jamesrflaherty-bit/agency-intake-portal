import Link from "next/link";
import { getConfig } from "@/config";
import type { ClientConfig } from "@/config/schema";
import { PublicPage } from "@/components/SiteChrome";
import { EstimatorEmbed } from "@/components/EstimatorEmbed";
import { HeroCalculator } from "@/components/HeroCalculator";
import { ServiceCycle } from "@/components/ServiceCycle";
import { SKY, YardSection } from "@/components/YardSection";

export default function Home() {
  const cfg = getConfig();
  const estimator = cfg.features.estimator && cfg.estimator?.publicUrl;
  return (
    <PublicPage bare>
      {cfg.features.insurance ? <InsuranceHome cfg={cfg} /> : cfg.features.septic && cfg.septic ? <SepticHome cfg={cfg} estimator={!!estimator} /> : <ContractorHero cfg={cfg} />}
      {estimator && (
        <section id="estimate" className={`wrap scroll-mt-4 ${cfg.features.insurance || cfg.features.septic ? "pt-14 sm:pt-20" : "-mt-24 sm:-mt-28"}`}>
          {(cfg.features.insurance || cfg.features.septic) && (
            <h2 className="mb-6 max-w-2xl text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">See a ballpark price before you call</h2>
          )}
          <EstimatorEmbed url={cfg.estimator!.publicUrl!} title={`${cfg.agency.name} cost estimator`} />
        </section>
      )}
      {estimator && <AfterYouSend cfg={cfg} />}
      {!estimator && <div className="h-16 sm:h-24" />}
    </PublicPage>
  );
}

function ContractorHero({ cfg }: { cfg: ClientConfig }) {
  const embed = cfg.features.estimator && cfg.estimator?.publicUrl;
  return (
    <section className={`on-dark bg-accent text-on-accent ${embed ? "pb-32 sm:pb-40" : "pb-14"}`}>
      <div className="wrap pt-10 sm:pt-16">
        <h1 className="max-w-4xl text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl">{cfg.copy.heroTitle}</h1>
        <p className="mt-5 max-w-2xl text-lg font-medium leading-relaxed sm:text-xl">{cfg.copy.heroBody}</p>
      </div>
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
    <section className="wrap py-16 sm:py-24">
      <h2 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">What happens after you send it</h2>
      <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-10">
        {steps.map((s, i) => (
          <li key={s.t} className="border-t-4 border-accent pt-4">
            <h3 className="text-xl font-bold">{i + 1}. {s.t}</h3>
            <p className="mt-2 text-lg leading-relaxed text-soft">{s.d}</p>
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
      <section style={{ background: SKY }}>
        <div className="wrap pb-6 pt-10 sm:pb-2 sm:pt-16">
          <h1 className="max-w-4xl text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-6xl">{cfg.copy.heroTitle}</h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed sm:text-xl">{cfg.copy.heroBody}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/septic" className="btn-primary px-7 text-lg">Sign up for reminders</Link>
            {estimator && <a href="#estimate" className="btn-secondary px-7 text-lg">See a ballpark price</a>}
          </div>
        </div>
        <YardSection />
      </section>
      <section className="wrap pt-14 sm:pt-20">
        <h2 className="max-w-3xl text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Every service starts two clocks. We watch both.</h2>
        <ServiceCycle reportDays={s.reportDeadlineDays} remindDays={s.reminderDaysBefore} intervals={s.intervalMonths} />
      </section>
    </>
  );
}

function InsuranceHome({ cfg }: { cfg: ClientConfig }) {
  const { life, retirement } = cfg.calculators;
  return (
    <>
      {life.enabled ? (
        <HeroCalculator
          title={cfg.copy.heroTitle}
          body={cfg.copy.heroBody}
          disclaimer={cfg.copy.calculatorDisclaimer ?? ""}
          defaults={{ incomeYears: life.defaultIncomeYears, educationPerChild: life.educationPerChild, finalExpenses: life.finalExpenses }}
        />
      ) : (
        <section className="wrap py-12 sm:py-20">
          <h1 className="max-w-4xl text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">{cfg.copy.heroTitle}</h1>
          <p className="mt-5 max-w-prose text-lg leading-relaxed text-soft">{cfg.copy.heroBody}</p>
        </section>
      )}
      {retirement.enabled && (
        <section className="on-dark bg-brand text-on-brand">
          <div className="wrap grid gap-6 py-14 sm:py-20 md:grid-cols-[1.4fr_1fr] md:items-end">
            <div>
              <h2 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">Will my savings last in retirement?</h2>
              <p className="mt-4 max-w-prose text-lg leading-relaxed">
                Put the income you&apos;d like next to Social Security, any pension and your savings, and see whether they add up.
              </p>
            </div>
            <Link href="/calculators/retirement" className="btn bg-white text-ink hover:bg-tint md:justify-self-end px-7 text-lg">Check my retirement income</Link>
          </div>
        </section>
      )}
      <section className="wrap grid gap-6 pt-14 sm:pt-20 md:grid-cols-[1.4fr_1fr] md:items-end">
        <div>
          <h2 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Ready to talk it over?</h2>
          <p className="mt-4 max-w-prose text-lg leading-relaxed text-soft">
            Answer a few questions first, so {cfg.agent.name} can use the call to go through your options. It takes about 5 minutes. What you send is stored
            encrypted, and we never ask for your Social Security number here.
          </p>
        </div>
        <Link href="/intake" className="btn-primary px-7 text-lg md:justify-self-end">Start the questions</Link>
      </section>
    </>
  );
}
