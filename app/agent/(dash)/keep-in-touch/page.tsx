import Link from "@/app/agent/AppLink";
import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { openTries, policyFacts, quietClients, scoreAll } from "@/lib/crm";
import { listLeads } from "@/lib/leads";
import { today } from "@/lib/septic-dates";
import { QuietClients } from "../_parts/QuietClients";

export const metadata = { title: "Keep in touch" };

const SHOWN = 25;

export default async function KeepInTouchPage() {
  await requireAgent();
  const cfg = getConfig();
  if (!cfg.features.crm) notFound();
  const now = new Date(), todayIso = today(now, cfg.agency.timezone);
  const [leads, held, tries] = await Promise.all([listLeads({ status: "client" }), policyFacts(), openTries()]);
  const quiet = await quietClients(leads, held, scoreAll(leads, held, tries, now, todayIso), now, todayIso);
  return (
    <section>
      <h1 className="title-1">{quiet.length === 0 ? "Every client has heard from you" : `${quiet.length} ${quiet.length === 1 ? "client hasn\u2019t" : "clients haven\u2019t"} heard from you lately`}</h1>
      <p className="mt-5 max-w-prose text-lg text-soft">Exceptional clients come up every month, great ones every 3 months, good ones every 6, and everyone else once a year. Write down a call and they leave this list until next time.</p>
      {quiet.length > 0 && (
        <>
          <p className="mt-3 max-w-prose text-base text-soft">If someone hasn&apos;t bought or asked about anything in the last 18 months, check the national Do Not Call list before you call, or send a letter instead.</p>
          <div className="mt-10"><QuietClients items={quiet.slice(0, SHOWN)} held={held} now={now} todayIso={todayIso} /></div>
          {quiet.length > SHOWN && <p className="mt-4 text-base text-soft">And {quiet.length - SHOWN} more. They move up as you work through these.</p>}
        </>
      )}
      {quiet.length === 0 && <Link href="/agent/find" className="btn-secondary mt-7">Find a new client</Link>}
    </section>
  );
}
