import { getConfig } from "@/config";
import { PublicPage } from "@/components/SiteChrome";
import { getLeadByUnsubscribeToken } from "@/lib/leads";

export const metadata = { title: "Unsubscribe", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string; done?: string }> }) {
  const cfg = getConfig();
  const { t, done } = await searchParams;
  const lead = t ? await getLeadByUnsubscribeToken(t) : null;
  return (
    <PublicPage>
      <div className="card mx-auto max-w-lg">
        {done ? (
          <>
            <h1 className="text-2xl font-bold text-slate-900">You&apos;re unsubscribed</h1>
            <p className="mt-2 text-slate-600">You won&apos;t get any more follow-up messages from {cfg.agency.name}.</p>
          </>
        ) : lead ? (
          <form method="post" action="/api/unsubscribe" className="space-y-4">
            <h1 className="text-2xl font-bold text-slate-900">Stop messages from {cfg.agency.name}?</h1>
            <input type="hidden" name="t" value={t} />
            <label className="flex items-center gap-3 text-slate-700">
              <input type="checkbox" name="sms" value="1" defaultChecked className="size-4" /> Also stop text messages
            </label>
            <button className="btn-primary w-full">Unsubscribe</button>
          </form>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-slate-900">Link not recognised</h1>
            <p className="mt-2 text-slate-600">
              Reply to any of our emails with &quot;unsubscribe&quot;, or call {cfg.agency.phone}, and we&apos;ll take you off the list.
            </p>
          </>
        )}
      </div>
    </PublicPage>
  );
}
