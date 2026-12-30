import type { NextConfig } from "next";

// On Netlify the database is a real one, and the build itself brings its tables up to date
// (scripts/check-database.ts). So the server can wake up without the local database, or checking the tables.
const netlify = !!process.env.NETLIFY;

const unused = ["**/node_modules/@img/**/*", "**/node_modules/sharp/**/*", ...(netlify ? ["**/node_modules/@electric-sql/**/*"] : [])];

const nextConfig: NextConfig = {
  env: netlify ? { TABLES_READY: "1" } : {},
  // PGlite ships WASM; keep it out of the server bundle.
  serverExternalPackages: ["@electric-sql/pglite"],
  poweredByHeader: false,
  // Migrations are read from disk at runtime; make sure they ship with every server function.
  outputFileTracingIncludes: { "/**": ["./db/migrations/**"] },
  // Every picture is already the right size, so the image tools never run. Leaving them out makes the first open faster.
  images: { unoptimized: true },
  outputFileTracingExcludes: { "/**": unused, "next-server": unused },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        source: "/brand/fonts/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/brand/jp-flaherty/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
      {
        // Never cache anything that can contain PII.
        source: "/agent/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
};

export default nextConfig;
