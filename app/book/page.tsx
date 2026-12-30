import { getConfig } from "@/config";
import { PageTitle, PublicPage } from "@/components/SiteChrome";

export const metadata = { title: "Book a call" };

export default async function BookPage({ searchParams }: { searchParams: Promise<{ submitted?: string }> }) {
  const cfg = getConfig();
  const { submitted } = await searchParams;
  const tel = cfg.agency.phone.replace(/[^\d+]/g, "");
  return (
    <PublicPage>
      <div className="max-w-3xl">
        {submitted && (
          <div className="card mb-8 border-l-8 border-l-[#0f7a5f] text-lg" role="status">
            <p className="font-bold">Got it. Your information was sent securely.</p>
            <p className="mt-1">{cfg.intake.thankYou}</p>
          </div>
        )}
        <PageTitle title="Pick a time to talk">
          Choose a time that suits you and {cfg.agent.name} will call. No obligation.
        </PageTitle>

        {cfg.booking.mode === "embed" ? (
          <div className="card mt-6 overflow-hidden p-0 sm:p-0">
            <iframe src={cfg.booking.url} title={`Book a call with ${cfg.agency.name}`} className="h-[720px] w-full border-0" loading="lazy" />
          </div>
        ) : (
          <a href={cfg.booking.url} target="_blank" rel="noopener noreferrer" className="btn-primary mt-8 w-full px-7 text-lg sm:w-auto">
            Open the calendar
          </a>
        )}

        <p className="mt-6 text-lg text-soft">
          Prefer to talk now? Call{" "}
          <a href={`tel:${tel}`} className="font-semibold text-link underline">
            {cfg.agency.phone}
          </a>
          .
        </p>
      </div>
    </PublicPage>
  );
}
