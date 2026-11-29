/**
 * We never collect SSNs. Free-text fields are checked so a lead can't paste
 * one in by accident ("my SSN is ..."), which would put it in our database.
 */
const SSN_PATTERNS = [
  /\b\d{3}[-\s.]\d{2}[-\s.]\d{4}\b/, // 123-45-6789, 123 45 6789
  /(?<![\d-])\d{9}(?![\d-])/, // 123456789 (but not part of a 10-digit phone number)
];

export function looksLikeSsn(text: string): boolean {
  return SSN_PATTERNS.some((re) => re.test(text));
}

/** Walk any JSON-ish value and return the paths of strings that look like an SSN. */
export function findSsnLikeValues(value: unknown, path = ""): string[] {
  if (typeof value === "string") return looksLikeSsn(value) ? [path || "(root)"] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => findSsnLikeValues(v, `${path}[${i}]`));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => findSsnLikeValues(v, path ? `${path}.${k}` : k));
  }
  return [];
}
