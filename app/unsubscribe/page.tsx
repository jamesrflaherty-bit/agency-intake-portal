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
      <div className="max-w-xl text-lg">
        {done ? (
          <>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">You&apos;re unsubscribed</h1>
            <p className="mt-4 text-soft">You won&apos;t get any more follow-up messages from {cfg.agency.name}.</p>
          </>
        ) : lead ? (
          <form method="post" action="/api/unsubscribe" className="space-y-6">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Stop messages from {cfg.agency.name}?</h1>
            <p className="text-soft">You&apos;ll stop getting follow-ups and reminders. You can still call or email us any time.</p>
            <input type="hidden" name="t" value={t} />
            <label className="flex items-center gap-3 text-ink">
              <input type="checkbox" name="sms" value="1" defaultChecked className="size-5" /> Also stop text messages
            </label>
            <button className="btn-primary w-full px-7 sm:w-auto">Unsubscribe</button>
          </form>
        ) : (
          <>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">This link didn&apos;t work</h1>
            <p className="mt-4 text-soft">
              Reply to any of our emails with &quot;unsubscribe&quot;, or call {cfg.agency.phone}, and we&apos;ll take you off the list.
            </p>
          </>
        )}
      </div>
    </PublicPage>
  );
}
