import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { PublicPage } from "@/components/SiteChrome";
import { SYSTEM_LABELS, SYSTEM_TYPES } from "@/lib/septic";
import { SepticSignupForm } from "./SepticSignupForm";

export const metadata = { title: "Septic inspection reminders" };

export default function SepticPage() {
  const cfg = getConfig();
  if (!cfg.features.septic || !cfg.septic) notFound();
  const s = cfg.septic;
  return (
    <PublicPage>
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold text-slate-900 sm:text-4xl">{s.signupTitle}</h1>
        <p className="mt-3 text-slate-600">{s.signupIntro}</p>
        <div className="mt-6">
          <SepticSignupForm
            counties={s.counties}
            systemTypes={SYSTEM_TYPES.map((t) => ({ id: t, label: SYSTEM_LABELS[t] }))}
            smsConsentText={cfg.copy.smsConsent}
            permitNote={s.permitNote}
          />
        </div>
      </div>
    </PublicPage>
  );
}
