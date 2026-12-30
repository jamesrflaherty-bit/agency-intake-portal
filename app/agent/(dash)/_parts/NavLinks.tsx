"use client";

import Link, { Pressed } from "@/app/agent/AppLink";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string };
export const isOn = ({ href }: NavItem, path: string) => (href === "/agent" ? path === "/agent" || path.startsWith("/agent/leads") || path === "/agent/keep-in-touch" : path.startsWith(href));

export function NavLinks({ links }: { links: NavItem[] }) {
  const path = usePathname();
  return (
    <>
      {links.map((l) => {
        const on = isOn(l, path);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={on ? "page" : undefined}
            className={`relative flex min-h-14 items-center border-b-2 pt-0.5 text-base ${on ? "border-ink font-strong" : "border-transparent text-soft underline-offset-4 hover:underline"}`}
          >
            {l.label}
            <Pressed className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-ink" />
          </Link>
        );
      })}
    </>
  );
}
