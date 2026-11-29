import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import "./globals.css";
import { getConfig } from "@/config";

export function generateMetadata(): Metadata {
  const cfg = getConfig();
  return {
    title: { default: cfg.agency.name, template: `%s | ${cfg.agency.name}` },
    description: cfg.agency.tagline ?? cfg.copy.heroBody,
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const { branding } = getConfig();
  const style = {
    "--brand": branding.primary,
    "--brand-dark": branding.primaryDark,
    "--accent": branding.accent,
  } as CSSProperties;
  return (
    <html lang="en" style={style}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
