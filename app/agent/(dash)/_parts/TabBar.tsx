"use client";

import Link, { Pressed } from "@/app/agent/AppLink";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { isOn, type NavItem } from "./NavLinks";

const ICONS: Record<string, React.ReactNode> = {
  "/agent": <><circle cx="9" cy="8" r="3.25" /><path d="M2.75 19.500c.4-3.400 2.900-5.500 6.250-5.500s5.850 2.100 6.250 5.500" /><path d="M15.500 5.100a3.250 3.250 0 0 1 0 5.800M17.750 14.400c2 .8 3.250 2.600 3.500 5.100" /></>,
  "/agent/coming-up": <><rect x="3.500" y="5" width="17" height="15.500" rx="1.500" /><path d="M3.500 9.750h17M8 2.750V6.500M16 2.750V6.500M12 13v3.250l2 1.250" /></>,
  "/agent/find": <><circle cx="10.500" cy="10.500" r="6.500" /><path d="m15.500 15.500 5 5M10.500 7.750v5.500M7.750 10.500h5.500" /></>,
  "/agent/partners": <><path d="M4 20.500V9.250L12 3.500l8 5.750V20.500" /><path d="M2.500 20.500h19M9.500 20.500v-6h5v6" /></>,
};

/** On a phone the sections sit along the bottom, in reach of a thumb. Bigger screens use the links at the top. */
export function TabBar({ links }: { links: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-page pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
      <ul className="grid auto-cols-fr grid-flow-col">
        {links.map((l) => {
          const on = isOn(l, path);
          return (
            <li key={l.href}>
              <Link href={l.href} aria-current={on ? "page" : undefined} className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-[0.8125rem] leading-none ${on ? "font-strong text-ink" : "text-soft"}`}>
                {on && <span aria-hidden="true" className="absolute inset-x-5 top-0 h-[3px] bg-accent" />}
                <Pressed className="absolute inset-x-5 top-0 h-[3px] bg-accent" />
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round]" strokeWidth={on ? 1.9 : 1.6}>{ICONS[l.href]}</svg>
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** An app opened from the home screen can sit for hours. Coming back to it loads today's list again. */
export function RefreshOnReturn({ refresh }: { refresh: () => Promise<void> }) {
  const left = useRef(0);
  useEffect(() => {
    const on = () => {
      if (document.hidden) left.current = Date.now();
      // Never while something is being typed.
      else if (left.current && Date.now() - left.current > 15 * 60_000 && !document.activeElement?.matches("input, textarea, select")) void refresh();
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [refresh]);
  return null;
}
