import { login } from "@/lib/auth";
import { createFirstAgent, needsFirstLogin } from "@/lib/agents";
import { sameOrigin } from "@/lib/http";
import { loginInput } from "@/lib/login-input";

const go = (to: string) => new Response(null, { status: 303, headers: { Location: to, "Cache-Control": "no-store" } });
const fail = (m: string) => go(`/agent/login?error=${encodeURIComponent(m)}`);

/**
 * Signing in is a plain form post, not a server action. When an action redirects, Next fetches the next page from its own
 * public address and folds it into the reply. On the hosted site that reply reached the browser without the login cookie,
 * so the first page opened and every click after it went back to sign-in.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Not allowed", { status: 403 });
  const f = await req.formData();
  const text = (k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
  const keep = text("keep") === "1";
  if (f.has("name") && (await needsFirstLogin())) {
    const p = loginInput.safeParse({ name: text("name"), email: text("email"), password: text("password") });
    if (!p.success) return fail(p.error.issues[0].message);
    if (!(await createFirstAgent(p.data.email, p.data.name, p.data.password))) return fail("A login already exists. Sign in with it.");
  }
  const res = await login(text("email"), text("password"), keep);
  return res.ok ? go("/agent") : fail(res.error);
}
