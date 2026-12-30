import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { PublicPage } from "@/components/SiteChrome";
import { SYSTEM_LABELS, SYSTEM_TYPES } from "@/lib/septic-dates";
import { SepticSignupForm } from "./SepticSignupForm";

export const metadata = { title: "Septic inspection reminders" };

export default function SepticPage() {
  const cfg = getConfig();
  if (!cfg.features.septic || !cfg.septic) notFound();
  const s = cfg.septic;
  return (
    <PublicPage bare>
      <SepticSignupForm
        title={s.signupTitle}
        intro={s.signupIntro}
        counties={s.counties}
        systemTypes={SYSTEM_TYPES.map((t) => ({ id: t, label: SYSTEM_LABELS[t] }))}
        intervalMonths={s.intervalMonths}
        remindDays={s.reminderDaysBefore}
        timeZone={cfg.agency.timezone}
        smsConsentText={cfg.copy.smsConsent}
        permitNote={s.permitNote}
      />
    </PublicPage>
  );
}
