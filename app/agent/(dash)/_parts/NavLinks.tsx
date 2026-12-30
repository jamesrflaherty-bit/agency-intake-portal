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
          className={`flex min-h-12 items-center border-b-4 pt-1 text-base font-semibold ${isOn(l.href) ? "border-current" : "border-transparent hover:underline underline-offset-4"}`}
        >
          {l.label}
        </Link>
      ))}
    </>
  );
}
