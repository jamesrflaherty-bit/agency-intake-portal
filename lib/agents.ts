import { query } from "@/lib/db";
import { hashPassword } from "@/lib/crypto";

export async function createAgent(email: string, name: string, password: string) {
  if (password.length < 12) throw new Error("Password must be at least 12 characters");
  await query(
    `insert into agents (email, name, password_hash) values ($1, $2, $3)
     on conflict (email) do update set name = excluded.name, password_hash = excluded.password_hash`,
    [email.trim().toLowerCase(), name, hashPassword(password)],
  );
}
