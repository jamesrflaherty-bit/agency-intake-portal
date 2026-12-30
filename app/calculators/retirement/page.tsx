import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { Disclaimer, PageTitle, PublicPage } from "@/components/SiteChrome";
import { RetirementCalculator } from "./RetirementCalculator";

export const metadata = { title: "Retirement income gap calculator" };

export default function RetirementPage() {
  const cfg = getConfig();
  const ret = cfg.calculators.retirement;
  if (!cfg.features.insurance || !ret.enabled) notFound();
  return (
    <PublicPage>
      <PageTitle title="Will my savings last in retirement?">
        See how the income you want compares with Social Security, any pension, and what your savings could pay each month.
      </PageTitle>
      <div className="mb-8 mt-5">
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
