import Link from "@/app/agent/AppLink";
import type { CSSProperties } from "react";
import { getConfig } from "@/config";
import { logout, requireAgent } from "@/lib/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { FONTS } from "@/lib/fonts";
import { NavLinks } from "./_parts/NavLinks";
import { RefreshOnReturn, TabBar } from "./_parts/TabBar";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

async function signOut() {
  "use server";
  await logout();
  redirect("/agent/login");
}

async function refresh() {
  "use server";
  await requireAgent();
  revalidatePath("/agent", "layout");
}

export default async function AgentLayout({ children }: { children: React.ReactNode }) {
  const agent = await requireAgent();
  const cfg = getConfig();
  if (cfg.features.crm) return <CrmShell name={agent.name}>{children}</CrmShell>;
  const links = [
    { href: "/agent", label: "Leads" },
    ...(cfg.features.septic ? [{ href: "/agent/systems", label: "Systems" }] : []),
    { href: "/agent/report", label: "Report" },
  ];
  return (
    <div className="min-h-screen font-sans" style={{ "--font-body": FONTS.mona, "--font-head": FONTS.mona } as CSSProperties}>
      <header className="border-b border-line bg-page">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-10 pt-3 md:pt-0">
          <Link href="/agent" className="min-w-0 grow basis-0 text-lg font-strong leading-tight tracking-[-0.015em] md:grow-0 md:basis-auto">{cfg.agency.name}</Link>
          <div className="order-2 flex items-center gap-5 text-base text-soft md:order-3">
            <span className="hidden lg:inline">{agent.name}</span>
            <form action={signOut}>
              <button className="min-h-11 underline-offset-4 hover:underline">Sign out</button>
            </form>
          </div>
          <nav aria-label="Dashboard" className="order-3 flex w-full items-center gap-2.5 min-[360px]:gap-4 sm:gap-6 md:order-2 md:w-auto md:grow">
            <NavLinks links={links} />
            <a href="/agent/export" className="ml-auto flex min-h-14 whitespace-nowrap items-center border-b-2 border-transparent pt-0.5 text-base text-soft underline-offset-4 hover:underline md:ml-0">Export CSV</a>
          </nav>
        </div>
      </header>
      <main className="wrap pb-20 pt-9 sm:pb-28 sm:pt-14">{children}</main>
    </div>
  );
}

/** The client book. It carries the business's own logo and typefaces, and works like an app on a phone. */
function CrmShell({ name, children }: { name: string; children: React.ReactNode }) {
  const { agency, branding } = getConfig();
  const tabs = [
    { href: "/agent", label: "People" },
    { href: "/agent/coming-up", label: "Coming up" },
    { href: "/agent/find", label: "Find leads" },
    { href: "/agent/partners", label: "Partners" },
  ];
  return (
    <div className="min-h-screen pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] font-sans">
      {/* It sits behind a login, so the request has to carry it. */}
      {branding.mark && <link rel="manifest" href="/agent/app.webmanifest" crossOrigin="use-credentials" />}
      <RefreshOnReturn refresh={refresh} />
      <header className="border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="wrap flex items-center justify-between gap-8 py-3 md:py-0">
          <Link href="/agent" className="flex min-w-0 items-center gap-3 md:py-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {branding.mark && <img src={`${branding.mark}/mark.webp`} alt="" width={48} height={48} className="size-11 shrink-0 md:size-12" />}
            <span className="min-w-0">
              <span className="figure block truncate text-xl leading-tight text-brand">{agency.name}</span>
              {agency.tagline && <span className="block truncate text-[0.9375rem] leading-snug text-soft">{agency.tagline}</span>}
            </span>
          </Link>
          <nav aria-label="Dashboard" className="hidden items-stretch gap-5 self-stretch md:flex lg:gap-8 [&>a]:min-h-20">
            <NavLinks links={[...tabs, { href: "/agent/report", label: "Report" }]} />
          </nav>
          <form action={signOut} className="shrink-0">
            <button className="min-h-11 text-base text-soft underline-offset-4 hover:underline" aria-label={`Sign out ${name}`}>Sign out</button>
          </form>
        </div>
      </header>
      <main className="wrap pb-36 pt-9 sm:pt-14 md:pb-28">{children}</main>
      <TabBar links={tabs} />
    </div>
  );
}
