import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { Disclaimer, PublicPage } from "@/components/SiteChrome";
import { RetirementCalculator } from "./RetirementCalculator";

export const metadata = { title: "Retirement income gap calculator" };

export default function RetirementPage() {
  const cfg = getConfig();
  const ret = cfg.calculators.retirement;
  if (!cfg.features.insurance || !ret.enabled) notFound();
  return (
    <PublicPage>
      <h1 className="text-3xl font-bold text-slate-900 sm:text-4xl">Will my savings last in retirement?</h1>
      <p className="mt-3 max-w-2xl text-slate-600">
        See how the income you want compares with Social Security, any pension, and what your savings could pay each month.
      </p>
      <div className="my-6">
        <Disclaimer text={cfg.copy.calculatorDisclaimer} />
      </div>
      <RetirementCalculator
        assumptions={{ expectedReturn: ret.expectedReturn, inflation: ret.inflation, lifeExpectancy: ret.lifeExpectancy }}
        smsConsentText={cfg.copy.smsConsent}
        agencyName={cfg.agency.name}
      />
    </PublicPage>
  );
}
