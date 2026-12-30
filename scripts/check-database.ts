/**
 * Runs at the end of a hosted build: makes the tables if they're new, and proves the database and the
 * encryption key work together. If either is wrong the build fails, so a broken version never goes up.
 */
import { decrypt, encrypt } from "@/lib/crypto";
import { one } from "@/lib/db";

const r = await one<{ v: string; n: string | number }>("select $1::text as v, (select count(*) from schema_migrations) as n", [encrypt("ok")]);
if (!r || decrypt(r.v) !== "ok" || Number(r.n) < 1) throw new Error("The database or the encryption key isn't working.");
console.log(`Database ready, ${r.n} migrations in place.`);
process.exit(0);
