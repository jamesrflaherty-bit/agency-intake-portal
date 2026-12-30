import { one, query } from "@/lib/db";
import { blindIndex } from "@/lib/crypto";

/**
 * Abuse limits for the public forms. Counters live in the database because serverless
 * instances don't share memory.
 */

/** Count one event. True while still within `max` for the current window. */
export async function withinLimit(key: string, max: number, windowSeconds: number, now = new Date()): Promise<boolean> {
  const windowStart = new Date(Math.floor(now.getTime() / 1000 / windowSeconds) * windowSeconds * 1000);
  const row = await one<{ n: number }>(
    `insert into rate_limits (key, window_start, n) values ($1, $2, 1)
     on conflict (key, window_start) do update set n = rate_limits.n + 1 returning n`,
    [blindIndex(`limit:${key}`), windowStart],
  );
  return Number(row?.n ?? 1) <= max;
}

/** The host sets these headers itself, so a visitor can't fake them on Vercel. */
function clientIp(req: Request) {
  return req.headers.get("x-vercel-forwarded-for") ?? req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}

/** 20 form submissions an hour per visitor: plenty for a person, not for a script. */
export function visitorWithinLimit(req: Request) {
  return withinLimit(`ip:${clientIp(req)}`, 20, 3600);
}

export async function pruneLimits() {
  await query("delete from rate_limits where window_start < now() - interval '2 days'");
}
