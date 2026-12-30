/**
 * We never collect SSNs or card numbers. Free-text fields are checked so a lead can't paste
 * one in by accident ("my SSN is ..."), which would put it in our database.
 */
const SSN_PATTERNS = [
  /\b\d{3}[-\s.]\d{2}[-\s.]\d{4}\b/, // 123-45-6789, 123 45 6789
  /(?<![\d-])\d{9}(?![\d-])/, // 123456789 (but not part of a 10-digit phone number)
];

export function looksLikeSsn(text: string): boolean {
  return SSN_PATTERNS.some((re) => re.test(text));
}

/** 13-19 digits starting like a payment card, with a valid check digit. */
export function looksLikeCard(text: string): boolean {
  return (text.match(/(?<!\d)[3-6](?:[ -]?\d){12,18}(?!\d)/g) ?? []).some((m) => {
    const d = m.replace(/\D/g, "");
    let sum = 0;
    for (let i = 0; i < d.length; i++) {
      let n = Number(d[d.length - 1 - i]);
      if (i % 2 === 1) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
      sum += n;
    }
    return sum % 10 === 0;
  });
}

export const looksSensitive = (text: string) => looksLikeSsn(text) || looksLikeCard(text);

/** Walk any JSON-ish value and return the paths of strings that look like an SSN or card number. */
export function findSensitiveValues(value: unknown, path = ""): string[] {
  if (typeof value === "string") return looksSensitive(value) ? [path || "(root)"] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => findSensitiveValues(v, `${path}[${i}]`));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => findSensitiveValues(v, path ? `${path}.${k}` : k));
  }
  return [];
}
