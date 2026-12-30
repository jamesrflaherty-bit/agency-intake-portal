import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import { preload } from "react-dom";
import "@fontsource-variable/mona-sans/wght.css";
import "@fontsource-variable/overpass/wght.css";
import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import "./globals.css";
import { getConfig } from "@/config";
import { FONTS, HEADING_FONTS, PRELOAD } from "@/lib/fonts";
import { readableOn, textOn } from "@/lib/color";

export function generateMetadata(): Metadata {
  const cfg = getConfig();
  return {
    title: { default: cfg.agency.name, template: `%s | ${cfg.agency.name}` },
    description: cfg.agency.tagline ?? cfg.copy.heroBody,
    ...(cfg.publicSite ? {} : { robots: { index: false, follow: false } }),
    ...(cfg.branding.mark && {
      icons: { icon: `${cfg.branding.mark}/icon-48.png`, apple: `${cfg.branding.mark}/icon-180.png` },
      appleWebApp: { capable: true, title: cfg.branding.shortName ?? cfg.agency.name, statusBarStyle: "default" as const },
    }),
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const { branding: b } = getConfig();
  // Asked for with the page itself, so text doesn't shift when the typeface arrives.
  for (const f of [b.font, b.headingFont]) if (f && f in PRELOAD) preload(PRELOAD[f as keyof typeof PRELOAD], { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  const style = {
    "--brand": b.primary,
    "--on-brand": textOn(b.primary),
    "--brand-dark": b.primaryDark,
    "--on-brand-dark": textOn(b.primaryDark),
    "--accent": b.accent,
    "--on-accent": textOn(b.accent),
    // The darkest plain background text links sit on, so they pass on every lighter one too.
    "--link": readableOn(b.primary, b.neutrals?.tint ?? "#e4e5e2"),
    "--font-body": FONTS[b.font ?? "mona"],
    ...(b.headingFont && { "--font-head": HEADING_FONTS[b.headingFont] }),
    ...Object.fromEntries(Object.entries(b.neutrals ?? {}).map(([k, v]) => [`--${k}`, v])),
  } as CSSProperties;
  return (
    <html lang="en" style={style} data-heading={b.headingFont}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
