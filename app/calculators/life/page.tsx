import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { Disclaimer, PublicPage } from "@/components/SiteChrome";
import { LifeCalculator } from "./LifeCalculator";

export const metadata = { title: "Life insurance needs calculator" };

export default function LifePage() {
  const cfg = getConfig();
  const life = cfg.calculators.life;
  if (!cfg.features.insurance || !life.enabled) notFound();
  return (
    <PublicPage>
      <h1 className="text-3xl font-bold text-slate-900 sm:text-4xl">How much life insurance do I need?</h1>
      <p className="mt-3 max-w-2xl text-slate-600">
        This uses the DIME method: Debt, Income, Mortgage and Education. Fill in what you know. The estimate updates as you go.
      </p>
      <div className="my-6">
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
