import { mkdir, readdir, readFile } from "node:fs/promises";
import type { Sql, TransactionSql } from "postgres";
import path from "node:path";

/**
 * Tiny SQL adapter with one API over two drivers:
 *  - DATABASE_URL set  -> real Postgres via postgres.js (Netlify, Supabase, Neon, RDS...)
 *  - otherwise         -> PGlite (Postgres compiled to WASM) persisted to ./.data,
 *                         so local dev and demos need no database server.
 * Queries use $1, $2 placeholders in both cases.
 */
export type Row = Record<string, unknown>;

interface Driver {
  query<T extends Row>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
  transaction<R>(fn: (tx: Pick<Driver, "query">) => Promise<R>): Promise<R>;
}

type G = typeof globalThis & { __db?: Promise<Driver> };
const g = globalThis as G;

async function createDriver(): Promise<Driver> {
  // Netlify sets NETLIFY_DB_URL itself when a project has its own database.
  const url = process.env.DATABASE_URL || process.env.NETLIFY_DB_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const sql = postgres(url, { max: 5, prepare: false, idle_timeout: 20 });
    const q = async <T extends Row>(s: Sql | TransactionSql, text: string, params: unknown[] = []) =>
      (await s.unsafe(text, params as never[])) as unknown as T[];
    return {
      query: (text, params) => q(sql, text, params),
      exec: async (text) => {
        await sql.unsafe(text);
      },
      transaction: (fn) =>
        sql.begin((tx) => fn({ query: (text, params) => q(tx, text, params) })) as Promise<never>,
    };
  }

  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_EMBEDDED_DB) {
    throw new Error("DATABASE_URL is required in production (set ALLOW_EMBEDDED_DB=1 to override for demos).");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  if (dir !== "memory") await mkdir(dir, { recursive: true });
  const db = dir === "memory" ? new PGlite() : new PGlite(dir);
  await db.waitReady;
  return {
    query: async (text, params = []) => (await db.query(text, params)).rows as never,
    exec: async (text) => {
      await db.exec(text);
    },
    transaction: (fn) => db.transaction((tx) => fn({ query: async (text, params = []) => (await tx.query(text, params)).rows as never })),
  };
}

async function init(): Promise<Driver> {
  const driver = await createDriver();
  // Set by next.config.ts for hosted builds, which have already done this.
  if (!process.env.TABLES_READY) await migrate(driver);
  return driver;
}

export function db(): Promise<Driver> {
  if (!g.__db) {
    g.__db = init().catch((err) => {
      g.__db = undefined;
      throw err;
    });
  }
  return g.__db;
}

export async function query<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db()).query<T>(sql, params);
}

export async function one<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await query<T>(sql, params))[0] ?? null;
}

export async function transaction<R>(fn: (tx: Pick<Driver, "query">) => Promise<R>): Promise<R> {
  return (await db()).transaction(fn);
}

/** Applies db/migrations/*.sql in filename order, once each. */
async function migrate(driver: Driver) {
  // Several server instances can start at once after a deploy. The lock makes them take turns;
  // each one re-checks after waiting, so a migration only ever runs once.
  const lock = "select pg_advisory_xact_lock(727274)";
  await driver.transaction(async (tx) => {
    await tx.query(lock);
    await tx.query("create table if not exists schema_migrations (id text primary key, applied_at timestamptz not null default now())");
  });
  const dir = path.join(process.cwd(), "db", "migrations");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const done = new Set((await driver.query<{ id: string }>("select id from schema_migrations")).map((r) => r.id));
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(dir, file), "utf8");
    await driver.transaction(async (tx) => {
      await tx.query(lock);
      if ((await tx.query("select id from schema_migrations where id = $1", [file])).length) return;
      for (const stmt of splitStatements(sql)) await tx.query(stmt);
      await tx.query("insert into schema_migrations (id) values ($1)", [file]);
    });
  }
}

/** Split a migration file on semicolons at line ends. Keep migrations free of function bodies. */
function splitStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.replace(/^\s*--.*$/gm, "").trim())
    .filter(Boolean);
}
