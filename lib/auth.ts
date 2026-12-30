import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { one, query } from "@/lib/db";
import { hashPassword, randomToken, sha256, verifyPassword } from "@/lib/crypto";
export { createAgent } from "@/lib/agents";

const COOKIE = "agent_session";
const SESSION_HOURS = 12;
/** "Keep me signed in", for your own phone or computer. */
const KEEP_HOURS = 24 * 30;
const MAX_FAILED = 8;
const LOCK_MINUTES = 15;

export type Agent = { id: string; email: string; name: string; is_owner: boolean };

export async function login(emailRaw: string, password: string, keep = false): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = emailRaw.trim().toLowerCase();
  const recent = await one<{ n: number | string }>(
    `select count(*) as n from login_attempts where email = $1 and not succeeded and at > now() - make_interval(mins => $2)`,
    [email, LOCK_MINUTES],
  );
  if (Number(recent?.n ?? 0) >= MAX_FAILED) {
    return { ok: false, error: `Too many attempts. Try again in ${LOCK_MINUTES} minutes.` };
  }
  const agent = await one<{ id: string; password_hash: string }>("select id, password_hash from agents where email = $1", [email]);
  // Always run scrypt so response time doesn't reveal whether the email exists.
  const valid = verifyPassword(password, agent?.password_hash ?? hashPassword("not-a-real-password"));
  await query("insert into login_attempts (email, succeeded) values ($1, $2)", [email, !!agent && valid]);
  if (!agent || !valid) return { ok: false, error: "Email or password is incorrect." };

  const token = randomToken(32);
  const expires = new Date(Date.now() + (keep ? KEEP_HOURS : SESSION_HOURS) * 3600_000);
  await query("insert into sessions (token_hash, agent_id, expires_at) values ($1, $2, $3)", [sha256(token), agent.id, expires]);
  await query("delete from sessions where expires_at < now()");
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query("delete from sessions where token_hash = $1", [sha256(token)]);
  jar.delete(COOKIE);
}

export async function sessionToken() {
  return (await cookies()).get(COOKIE)?.value ?? "";
}

export async function currentAgent(): Promise<Agent | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return one<Agent>(
    `select a.id, a.email, a.name, a.is_owner from sessions s join agents a on a.id = s.agent_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(token)],
  );
}

/** Use at the top of every agent page, action and route. */
export async function requireAgent(): Promise<Agent> {
  const agent = await currentAgent();
  if (!agent) redirect("/agent/login");
  return agent;
}
