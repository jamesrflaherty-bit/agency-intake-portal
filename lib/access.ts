/** What a private deployment (publicSite: false) does with a request, before any page runs. */
export type Access = "allow" | "sign-in" | "closed";

const starts = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

export function privateAccess(path: string): Access {
  // The dashboard checks the login itself. Unsubscribe links need their private token, the daily job its secret.
  if (["/agent", "/unsubscribe", "/api/unsubscribe", "/api/cron"].some((p) => starts(path, p))) return "allow";
  return starts(path, "/api") ? "closed" : "sign-in";
}
