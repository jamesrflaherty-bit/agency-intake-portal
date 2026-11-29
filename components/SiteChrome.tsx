import Link from "next/link";
import { getConfig } from "@/config";

export function SiteHeader() {
  const cfg = getConfig();
  const tel = cfg.agency.phone.replace(/[^\d+]/g, "");
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold text-brand">
          {cfg.agency.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cfg.agency.logoUrl} alt={cfg.agency.name} className="h-9 w-auto" />
          ) : (
            <span className="text-lg leading-tight sm:text-xl">{cfg.agency.name}</span>
          )}
        </Link>
        <a href={`tel:${tel}`} className="whitespace-nowrap rounded-lg border border-brand/30 px-3 py-2 text-sm font-semibold text-brand hover:bg-brand/5">
          {cfg.agency.phone}
        </a>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const cfg = getConfig();
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-5xl space-y-3 px-4 py-8 text-sm text-slate-600">
        <p className="font-semibold text-slate-800">{cfg.agency.legalName ?? cfg.agency.name}</p>
        {cfg.agency.address && <p>{cfg.agency.address}</p>}
        <p>
          {cfg.agency.phone} · <a className="underline" href={`mailto:${cfg.agency.email}`}>{cfg.agency.email}</a>
        </p>
        {cfg.agency.licenseLine && <p>{cfg.agency.licenseLine}</p>}
        <p className="text-xs leading-relaxed text-slate-500">{cfg.copy.footerDisclaimer}</p>
      </div>
    </footer>
  );
}

export function PublicPage({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-12">{children}</main>
      <SiteFooter />
    </>
  );
}

export function Disclaimer({ text }: { text: string }) {
  return (
    <p role="note" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900">
      <strong>Illustrative only, not a quote.</strong> {text}
    </p>
  );
}
