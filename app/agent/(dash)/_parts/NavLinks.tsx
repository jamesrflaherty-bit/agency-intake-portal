"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  const isOn = (href: string) => (href === "/agent" ? path === "/agent" || path.startsWith("/agent/leads") : path.startsWith(href));
  return (
    <>
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={isOn(l.href) ? "page" : undefined}
          className={`flex min-h-14 items-center border-b-2 pt-0.5 text-base ${isOn(l.href) ? "border-ink font-strong" : "border-transparent text-soft underline-offset-4 hover:underline"}`}
        >
          {l.label}
        </Link>
      ))}
    </>
  );
}
