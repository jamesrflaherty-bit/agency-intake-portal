"use client";

import { useEffect, useState } from "react";
import type { SystemType } from "@/lib/septic-dates";

/** Pictures in public/models, rendered by the estimator project's tools/photos.html. The number is how full the tank looks. */
const LEVELS = [5, 35, 65, 95];
const DRAWN: Record<SystemType, "tank_leach" | "aerobic" | "mound" | "sand_filter"> = {
  tank_leach: "tank_leach",
  aerobic: "aerobic",
  mound: "mound",
  sand_filter: "sand_filter",
  other: "tank_leach",
  not_sure: "tank_leach",
};
const FIELD = { tank_leach: "Leach field", aerobic: "Drain area", mound: "Mound", sand_filter: "Sand filter" };

/**
 * A scale model of a septic system, cut open. `used` is how far through the service interval it is:
 * 0 just pumped, 1 due. A guide to the idea, not a measurement.
 */
export function YardModel({ type = "tank_leach", used = 0.35, className = "" }: { type?: SystemType; used?: number; className?: string }) {
  const kind = DRAWN[type];
  const pct = Math.min(100, Math.max(0, used * 100));
  const level = LEVELS.reduce((a, b) => (Math.abs(b - pct) < Math.abs(a - pct) ? b : a));
  const src = `/models/yard-${kind}-${level}.webp`;
  const [shown, setShown] = useState(src);
  const [ready, setReady] = useState("");
  // Dissolve from the last picture to the next one once it has arrived.
  useEffect(() => {
    if (ready !== src || shown === src) return;
    const t = setTimeout(() => setShown(src), 500);
    return () => clearTimeout(t);
  }, [ready, src, shown]);
  const label = "absolute -translate-x-1/2 whitespace-nowrap text-base font-medium text-white";
  return (
    <div
      role="img"
      aria-label={`Scale model of a septic system, cut open: the house, a buried tank with sludge at the bottom, and the ${FIELD[kind].toLowerCase()}.`}
      className={`overflow-hidden ${className}`}
    >
      <div className="melt relative -ml-[36%] aspect-[1200/660] w-[172%] sm:ml-0 sm:w-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shown} alt="" width={1800} height={990} className="absolute inset-0 size-full" />
        {src !== shown && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={src}
            alt=""
            onLoad={() => setReady(src)}
            className={`absolute inset-0 size-full transition-opacity duration-500 ${ready === src ? "opacity-100" : "opacity-0"}`}
          />
        )}
        <span className={`${label} left-[48.5%] top-[85%]`}>Tank</span>
        <span className={`${label} left-[70%] ${kind === "mound" ? "top-[66%] sm:left-[80%] sm:top-[64%]" : kind === "sand_filter" ? "top-[84%] sm:left-[74.5%] sm:top-[83%]" : "top-[79%] sm:left-[74.5%] sm:top-[78%]"}`}>{FIELD[kind]}</span>
      </div>
    </div>
  );
}
