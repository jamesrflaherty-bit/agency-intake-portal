import Link from "next/link";
import { getConfig } from "@/config";
import { logout, requireAgent } from "@/lib/auth";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

async function signOut() {
  "use server";
  await logout();
  redirect("/agent/login");
}

export default async function AgentLayout({ children }: { children: React.ReactNode }) {
  const agent = await requireAgent();
  const cfg = getConfig();
  return (
    <div className="min-h-screen">
      <header className="bg-brand text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/agent" className="font-bold">
            {cfg.agency.name} <span className="font-normal opacity-80">· Leads</span>
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/agent" className="underline-offset-2 hover:underline">Leads</Link>
            {cfg.features.septic && <Link href="/agent/systems" className="underline-offset-2 hover:underline">Systems</Link>}
            <Link href="/agent/report" className="underline-offset-2 hover:underline">Report</Link>
            <a href="/agent/export" className="hidden underline-offset-2 hover:underline sm:inline">Export CSV</a>
            <span className="hidden opacity-80 sm:inline">{agent.name}</span>
            <form action={signOut}>
              <button className="rounded-md bg-white/15 px-3 py-1.5 font-medium hover:bg-white/25">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
