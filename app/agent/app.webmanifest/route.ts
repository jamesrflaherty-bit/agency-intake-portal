import { getConfig } from "@/config";

/** Lets a phone or computer install the CRM so it has its own icon and opens in its own window. */
export async function GET() {
  const { agency, branding: b } = getConfig();
  const icon = (file: string, sizes: string, purpose = "any") => ({ src: `${b.mark}/${file}.png`, sizes, type: "image/png", purpose });
  return Response.json(
    {
      name: agency.name, short_name: b.shortName ?? agency.name, id: "/agent", start_url: "/agent", scope: "/agent", display: "standalone",
      background_color: b.neutrals?.panel ?? b.primaryDark, theme_color: b.neutrals?.page ?? "#ffffff",
      icons: b.mark ? [icon("icon-192", "192x192"), icon("icon-512", "512x512"), icon("maskable-512", "512x512", "maskable")] : [],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
