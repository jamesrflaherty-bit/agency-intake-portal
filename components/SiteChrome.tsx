import Link from "next/link";
import { getConfig } from "@/config";

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

export function SiteHeader() {
  const cfg = getConfig();
  return (
    <header className="bg-page">
      <div className="wrap flex items-center justify-between gap-4 py-4 sm:py-5">
        <Link href="/" className="min-w-0 text-ink">
          {cfg.agency.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cfg.agency.logoUrl} alt={cfg.agency.name} className="h-10 w-auto" />
          ) : (
            <span className="block text-lg font-strong leading-tight tracking-[-0.015em] sm:text-xl">{cfg.agency.name}</span>
          )}
          {cfg.agency.tagline && <span className="mt-0.5 hidden text-base leading-snug text-soft md:block">{cfg.agency.tagline}</span>}
        </Link>
        <a href={telHref(cfg.agency.phone)} className="flex min-h-11 shrink-0 items-center gap-2.5 whitespace-nowrap font-strong underline-offset-4 hover:underline" aria-label={`Call ${cfg.agency.phone}`}>
          <PhoneIcon /> <span className="max-[359px]:hidden">{cfg.agency.phone}</span>
          <span className="min-[360px]:hidden">Call</span>
        </a>
      </div>
    </header>
  );
}

export function PhoneIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 shrink-0 fill-current">
      <path d="M5.2 1.8 7.6 6 6 8.1c.9 2 2.4 3.6 4.4 4.6l2-1.6 4.4 2.3v2.4c0 1.4-1.1 2.4-2.5 2.3C7.500 17.500 2.300 12.200 1.800 5.400 1.700 4 2.600 2.900 4 2.600z" />
    </svg>
  );
}

/** Closing contact area, on every public page. */
export function SiteFooter() {
  const cfg = getConfig();
  const a = cfg.agency;
  return (
    <footer className="bg-tint">
      <div className="wrap grid gap-12 py-14 sm:py-24 md:grid-cols-[1.4fr_1fr]">
        <div>
          <h2 className="text-lg font-medium tracking-normal">Talk to {cfg.agent.name}</h2>
          <a href={telHref(a.phone)} className="mt-2 block w-fit text-[2.75rem] font-[480] leading-none tracking-[-0.05em] underline-offset-8 hover:underline hover:decoration-2 sm:text-7xl">
            {a.phone}
          </a>
          <p className="mt-7 flex flex-wrap gap-x-7 gap-y-2">
            <Link className="link inline-flex min-h-11 items-center" href="/book">Pick a time to talk</Link>
            <a className="link inline-flex min-h-11 items-center break-all" href={`mailto:${a.email}`}>{a.email}</a>
          </p>
        </div>
        <div className="space-y-4 text-base leading-relaxed text-soft md:pt-1">
          <p>
            <strong className="block font-strong text-ink">{a.legalName ?? a.name}</strong>
            {a.address && <span className="block">{a.address}</span>}
            {a.licenseLine && <span className="block">{a.licenseLine}</span>}
          </p>
          <p className="max-w-prose text-base">{cfg.copy.footerDisclaimer}</p>
        </div>
      </div>
    </footer>
  );
}

/** `bare` leaves width and padding to the page, for full-width drawings. */
export function PublicPage({ children, bare }: { children: React.ReactNode; bare?: boolean }) {
  const cfg = getConfig();
  return (
    <div className={`flex min-h-screen flex-col bg-page`}>
      <SiteHeader />
      <main className={`grow ${bare ? "" : "wrap pb-20 pt-8 sm:pb-32 sm:pt-16"}`}>{children}</main>
      <SiteFooter />
    </div>
  );
}

export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-2xl">
      <h1 className="title-1">{title}</h1>
      {children && <div className="mt-5 max-w-prose text-lg leading-relaxed text-soft">{children}</div>}
    </div>
  );
}

export function Disclaimer({ text }: { text: string }) {
  return (
    <p role="note" className="max-w-prose text-base leading-relaxed text-soft">
      <strong className="text-ink">Illustrative only, not a quote.</strong> {text}
    </p>
  );
}
