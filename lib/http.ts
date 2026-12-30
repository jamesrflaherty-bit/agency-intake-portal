import { NextResponse } from "next/server";

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Reject cross-site form posts to public JSON endpoints. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser clients; payload validation still applies
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

export async function readJson(req: Request, maxBytes = 64_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new Error("Payload too large");
  return JSON.parse(text);
}

/**
 * CORS for endpoints that other sites (the estimator widget) post to.
 * Returns the headers to send when the request's Origin is on the allowlist, or null.
 */
export function corsHeaders(req: Request, allowed: string[]): Record<string, string> | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  const norm = (u: string) => u.replace(/\/$/, "").toLowerCase();
  if (!allowed.map(norm).includes(norm(origin))) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}
