import { query, transaction } from "@/lib/db";
import { hashPassword, sha256, verifyPassword } from "@/lib/crypto";

export async function createAgent(email: string, name: string, password: string) {
  if (password.length < 12) throw new Error("Password must be at least 12 characters");
  await query(
    `insert into agents (email, name, password_hash, is_owner) values ($1, $2, $3, not exists (select 1 from agents where is_owner))
     on conflict (email) do update set name = excluded.name, password_hash = excluded.password_hash`,
    [email.trim().toLowerCase(), name, hashPassword(password)],
  );
}

/** The first login on a new private deployment, made in the browser so nobody else ever sees the password.
 *  Off unless FIRST_LOGIN=1, and closed for good once one login exists. */
export async function needsFirstLogin(): Promise<boolean> {
  return process.env.FIRST_LOGIN === "1" && !(await query("select 1 from agents limit 1")).length;
}
export async function createFirstAgent(email: string, name: string, password: string): Promise<boolean> {
  if (process.env.FIRST_LOGIN !== "1") return false;
  return transaction(async (tx) => {
    // Two people pressing the button at once: the second one waits here, then finds it taken.
    await tx.query("select pg_advisory_xact_lock(727275)");
    if ((await tx.query("select 1 from agents limit 1")).length) return false;
    await tx.query("insert into agents (email, name, password_hash, is_owner) values ($1, $2, $3, true)", [email.trim().toLowerCase(), name, hashPassword(password)]);
    return true;
  });
}

export async function listAgents() {
  return query<{ id: string; email: string; name: string; is_owner: boolean }>("select id, email, name, is_owner from agents order by is_owner desc, name, email");
}
/** False when that email already has a login. Never changes someone else's password. */
export async function addAgent(email: string, name: string, password: string): Promise<boolean> {
  return !!(await query("insert into agents (email, name, password_hash) values ($1, $2, $3) on conflict (email) do nothing returning id", [email.trim().toLowerCase(), name, hashPassword(password)])).length;
}
/** Changes your own password and signs out every other computer. */
export async function changePassword(agentId: string, current: string, next: string, keepToken: string): Promise<boolean> {
  const a = (await query<{ password_hash: string }>("select password_hash from agents where id = $1", [agentId]))[0];
  if (!a || !verifyPassword(current, a.password_hash)) return false;
  await transaction(async (tx) => {
    await tx.query("update agents set password_hash = $2 where id = $1", [agentId, hashPassword(next)]);
    await tx.query("delete from sessions where agent_id = $1 and token_hash <> $2", [agentId, sha256(keepToken)]);
  });
  return true;
}

/** Runs fn only while ownerId is still the owner, and holds that true until it's done. */
async function asOwner(ownerId: string, fn: (tx: { query: (sql: string, params?: unknown[]) => Promise<unknown[]> }) => Promise<boolean>): Promise<boolean> {
  return transaction(async (tx) => {
    if (!(await tx.query("select 1 from agents where id = $1 and is_owner for update", [ownerId])).length) return false;
    return fn(tx);
  });
}
/** Hands ownership to another login. The old owner stays as a normal user. */
export async function makeOwner(ownerId: string, toId: string): Promise<boolean> {
  return asOwner(ownerId, async (tx) => {
    if (toId === ownerId || !(await tx.query("select 1 from agents where id = $1 for update", [toId])).length) return false;
    await tx.query("update agents set is_owner = false where id = $1", [ownerId]);
    await tx.query("update agents set is_owner = true where id = $1", [toId]);
    return true;
  });
}
/** Removes a login and signs it out everywhere. Clients, notes and history stay. The owner can't be removed. */
export async function removeAgent(ownerId: string, id: string): Promise<boolean> {
  return asOwner(ownerId, async (tx) => (await tx.query("delete from agents where id = $1 and not is_owner returning id", [id])).length > 0);
}
/** For someone who forgot theirs. Signs them out everywhere. */
export async function resetPassword(ownerId: string, id: string, next: string): Promise<boolean> {
  return asOwner(ownerId, async (tx) => {
    if (!(await tx.query("update agents set password_hash = $2 where id = $1 and not is_owner returning id", [id, hashPassword(next)])).length) return false;
    await tx.query("delete from sessions where agent_id = $1", [id]);
    return true;
  });
}
