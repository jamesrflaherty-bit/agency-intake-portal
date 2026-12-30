import Link from "next/link";
import type { CSSProperties } from "react";
import { getConfig } from "@/config";
import { logout, requireAgent } from "@/lib/auth";
import { redirect } from "next/navigation";
import { FONTS } from "@/lib/fonts";
import { NavLinks } from "./_parts/NavLinks";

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
  const links = [
    { href: "/agent", label: "Leads" },
    ...(cfg.features.septic ? [{ href: "/agent/systems", label: "Systems" }] : []),
    { href: "/agent/report", label: "Report" },
  ];
  return (
    <div className="min-h-screen font-sans" style={{ "--font-body": FONTS.overpass } as CSSProperties}>
      <header className="on-dark bg-brand-dark text-on-brand-dark">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-8 pt-3 md:pt-0">
          <Link href="/agent" className="min-w-0 grow basis-0 text-lg font-extrabold leading-tight md:grow-0 md:basis-auto">{cfg.agency.name}</Link>
          <div className="order-2 flex items-center gap-4 text-base md:order-3">
            <span className="hidden lg:inline">{agent.name}</span>
            <form action={signOut}>
              <button className="min-h-11 font-semibold underline-offset-4 hover:underline">Sign out</button>
            </form>
          </div>
          <nav aria-label="Dashboard" className="order-3 flex w-full items-center gap-4 sm:gap-6 md:order-2 md:w-auto md:grow">
            <NavLinks links={links} />
            <a href="/agent/export" className="ml-auto flex min-h-12 whitespace-nowrap items-center border-b-4 border-transparent pt-1 text-base font-semibold underline-offset-4 hover:underline md:ml-0">Export CSV</a>
          </nav>
        </div>
      </header>
      <main className="wrap py-7 sm:py-10">{children}</main>
    </div>
  );
}
