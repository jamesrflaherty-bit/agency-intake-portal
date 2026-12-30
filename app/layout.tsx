import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import "@fontsource-variable/overpass/wght.css";
import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import "./globals.css";
import { getConfig } from "@/config";
import { FONTS } from "@/lib/fonts";
import { readableOn, textOn } from "@/lib/color";

export function generateMetadata(): Metadata {
  const cfg = getConfig();
  return {
    title: { default: cfg.agency.name, template: `%s | ${cfg.agency.name}` },
    description: cfg.agency.tagline ?? cfg.copy.heroBody,
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const { branding: b, features } = getConfig();
  const style = {
    "--brand": b.primary,
    "--on-brand": textOn(b.primary),
    "--brand-dark": b.primaryDark,
    "--on-brand-dark": textOn(b.primaryDark),
    "--accent": b.accent,
    "--on-accent": textOn(b.accent),
    // The darkest plain background text links sit on, so they pass on every lighter one too.
    "--link": readableOn(b.primary, "#e9ecea"),
    "--font-body": FONTS[b.font ?? (features.insurance ? "atkinson" : "overpass")],
  } as CSSProperties;
  return (
    <html lang="en" style={style}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
