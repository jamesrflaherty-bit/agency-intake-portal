/** Numbers typed on the home page, handed to the full life calculator through this tab's session storage. */
export const LIFE_PREFILL_KEY = "life-prefill";

const FIELDS = ["annualIncome", "mortgageBalance", "children", "existingCoverage"] as const;

/** Reads what the home page saved. Anything that isn't a sensible number is dropped. */
export function parseLifePrefill(raw: string | null): Partial<Record<(typeof FIELDS)[number], number>> {
  if (!raw) return {};
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    return Object.fromEntries(FIELDS.filter((k) => typeof o?.[k] === "number" && Number.isFinite(o[k]) && (o[k] as number) >= 0).map((k) => [k, o[k] as number]));
  } catch {
    return {};
  }
}
