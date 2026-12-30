import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { PublicPage } from "@/components/SiteChrome";
import { IntakeForm } from "./IntakeForm";

export const metadata = { title: "Get started" };

export default function IntakePage() {
  const cfg = getConfig();
  if (!cfg.features.insurance) notFound();
  return (
    <PublicPage>
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold text-slate-900 sm:text-4xl">Let&apos;s get you some options</h1>
        <p className="mt-3 text-slate-600">{cfg.intake.intro}</p>
        <p className="mt-2 flex items-center gap-2 text-sm text-slate-500">
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 fill-current"><path d="M10 1a4 4 0 0 0-4 4v3H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1V5a4 4 0 0 0-4-4Zm-2 7V5a2 2 0 1 1 4 0v3H8Z" /></svg>
          Sent over an encrypted connection and stored encrypted.
        </p>
        <div className="mt-6">
          <IntakeForm config={{ products: cfg.products, intake: cfg.intake }} smsConsentText={cfg.copy.smsConsent} defaultState={cfg.agency.defaultState} />
        </div>
      </div>
    </PublicPage>
  );
}
