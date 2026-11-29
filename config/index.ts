import { clientConfigSchema, type ClientConfig, type ClientConfigInput } from "./schema";
import demoAgency from "./clients/demo-agency";

/**
 * Register each client's config here. One deployment serves one agency;
 * CLIENT_SLUG picks which config that deployment uses.
 */
const registry: Record<string, ClientConfigInput> = {
  [demoAgency.slug]: demoAgency,
};

let cached: ClientConfig | null = null;

export function getConfig(): ClientConfig {
  if (cached) return cached;
  const slug = process.env.CLIENT_SLUG || "demo-agency";
  const raw = registry[slug];
  if (!raw) {
    throw new Error(`Unknown CLIENT_SLUG "${slug}". Known: ${Object.keys(registry).join(", ")}`);
  }
  const parsed = clientConfigSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid config for "${slug}":\n${parsed.error.message}`);
  }
  validateCrossReferences(parsed.data);
  cached = parsed.data;
  return cached;
}

/** Catch typos like a sequence step pointing at a template that doesn't exist. */
export function validateCrossReferences(cfg: ClientConfig) {
  const names = new Set(Object.keys(cfg.messaging.templates));
  const refs = [
    ...cfg.messaging.newLeadSequence.map((s) => s.template),
    cfg.messaging.annualReview?.template,
    cfg.messaging.policyAnniversary?.template,
  ].filter(Boolean) as string[];
  for (const r of refs) {
    if (!names.has(r)) throw new Error(`Config "${cfg.slug}": messaging template "${r}" is referenced but not defined`);
  }
}

export function allClientConfigs(): ClientConfigInput[] {
  return Object.values(registry);
}
