import { clientConfigSchema, type ClientConfig, type ClientConfigInput } from "./schema";
import demoAgency from "./clients/demo-agency";
import demoConcrete from "./clients/demo-concrete";
import demoFence from "./clients/demo-fence";
import demoRoof from "./clients/demo-roof";
import demoSeptic from "./clients/demo-septic";
import jpFlaherty from "./clients/jp-flaherty";

/**
 * Register each client's config here. One deployment serves one agency;
 * CLIENT_SLUG picks which config that deployment uses.
 */
const registry: Record<string, ClientConfigInput> = {
  [demoAgency.slug]: demoAgency,
  [demoConcrete.slug]: demoConcrete,
  [demoFence.slug]: demoFence,
  [demoRoof.slug]: demoRoof,
  [demoSeptic.slug]: demoSeptic,
  [jpFlaherty.slug]: jpFlaherty,
};

let cached: ClientConfig | null = null;

/** Tests switch configs between suites. */
export function resetConfigCache() {
  cached = null;
}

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
    cfg.estimator?.autoReplyTemplate,
    cfg.reviews?.template,
    cfg.septic?.reminderTemplate,
    cfg.septic?.welcomeTemplate,
    cfg.septic?.welcomeDueTemplate,
  ].filter(Boolean) as string[];
  if (cfg.features.estimator && !cfg.estimator) throw new Error(`Config "${cfg.slug}": features.estimator is on but the estimator section is missing`);
  if (cfg.features.septic && !cfg.septic) throw new Error(`Config "${cfg.slug}": features.septic is on but the septic section is missing`);
  for (const r of refs) {
    if (!names.has(r)) throw new Error(`Config "${cfg.slug}": messaging template "${r}" is referenced but not defined`);
  }
}

export function allClientConfigs(): ClientConfigInput[] {
  return Object.values(registry);
}
