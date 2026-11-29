import { getConfig } from "@/config";
import { PublicPage } from "@/components/SiteChrome";

export const metadata = { title: "Book a call" };

export default async function BookPage({ searchParams }: { searchParams: Promise<{ submitted?: string }> }) {
  const cfg = getConfig();
  const { submitted } = await searchParams;
  const tel = cfg.agency.phone.replace(/[^\d+]/g, "");
  return (
    <PublicPage>
      <div className="mx-auto max-w-3xl">
        {submitted && (
          <div className="mb-6 rounded-xl border border-green-200 bg-green-50 px-5 py-4 text-green-900" role="status">
            <p className="font-semibold">Got it. Your information was sent securely.</p>
            <p className="mt-1">{cfg.intake.thankYou}</p>
          </div>
        )}
        <h1 className="text-3xl font-bold text-slate-900 sm:text-4xl">Pick a time to talk</h1>
        <p className="mt-3 text-slate-600">
          A quick call with {cfg.agent.name} at {cfg.agency.name}. No pressure, no obligation.
        </p>

        {cfg.booking.mode === "embed" ? (
          <div className="card mt-6 overflow-hidden p-0 sm:p-0">
            <iframe src={cfg.booking.url} title={`Book a call with ${cfg.agency.name}`} className="h-[720px] w-full border-0" loading="lazy" />
          </div>
        ) : (
          <div className="card mt-6 space-y-4">
            <a href={cfg.booking.url} target="_blank" rel="noopener noreferrer" className="btn-primary w-full sm:w-auto">
              Open the scheduling calendar
            </a>
          </div>
        )}

        <p className="mt-6 text-slate-600">
          Prefer to talk now? Call{" "}
          <a href={`tel:${tel}`} className="font-semibold text-brand underline">
            {cfg.agency.phone}
          </a>
          .
        </p>
      </div>
    </PublicPage>
  );
}
