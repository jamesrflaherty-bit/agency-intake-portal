"use client";

import { useSyncExternalStore } from "react";

type Prompt = Event & { prompt: () => Promise<{ outcome: string }> };
let waiting: Prompt | null = null;
const listeners = new Set<() => void>();
const set = (p: Prompt | null) => { waiting = p; listeners.forEach((f) => f()); };

// Chrome, Edge and Samsung Internet offer this once, early, so it's caught as soon as the page's code loads.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); set(e as Prompt); });
  window.addEventListener("appinstalled", () => set(null));
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** One tap to put the app on this phone or computer. Shows only where the browser can do it and it isn't there yet. */
export function InstallApp({ className = "btn-primary" }: { className?: string }) {
  const p = useSyncExternalStore(subscribe, () => waiting, () => null);
  if (!p) return null;
  return <button type="button" className={className} onClick={async () => { await p.prompt(); set(null); }}>Install the app</button>;
}
