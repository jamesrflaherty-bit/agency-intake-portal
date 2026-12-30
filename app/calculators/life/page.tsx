import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { Disclaimer, PageTitle, PublicPage } from "@/components/SiteChrome";
import { LifeCalculator } from "./LifeCalculator";

export const metadata = { title: "Life insurance needs calculator" };

export default function LifePage() {
  const cfg = getConfig();
  const life = cfg.calculators.life;
  if (!cfg.features.insurance || !life.enabled) notFound();
  return (
    <PublicPage>
      <PageTitle title="How much life insurance do I need?">
        Add up what your family would have to pay for, then take off what you already have. Fill in what you know. The picture updates as you go.
      </PageTitle>
      <div className="mb-8 mt-5">
        <Disclaimer text={cfg.copy.calculatorDisclaimer} />
      </div>
      <LifeCalculator
        defaults={{ incomeYears: life.defaultIncomeYears, educationPerChild: life.educationPerChild, finalExpenses: life.finalExpenses }}
        smsConsentText={cfg.copy.smsConsent}
        agencyName={cfg.agency.name}
      />
    </PublicPage>
  );
}
