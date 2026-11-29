/** Creates .env.local with fresh random secrets for local development. Never overwrites. */
import { existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const file = ".env.local";
if (existsSync(file)) {
  console.log(`${file} already exists; leaving it alone.`);
  process.exit(0);
}
writeFileSync(
  file,
  [
    "CLIENT_SLUG=demo-agency",
    "APP_URL=http://localhost:3000",
    `DATA_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}`,
    `CRON_SECRET=${randomBytes(24).toString("base64url")}`,
    "# Leave DATABASE_URL unset to use the built-in local database in ./.data",
    "",
  ].join("\n"),
);
console.log(`Wrote ${file}. Next: npm run agent:create -- you@example.com "Your Name" "a-long-password"`);
