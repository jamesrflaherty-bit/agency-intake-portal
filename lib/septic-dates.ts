import { formatDate } from "@/lib/format";

/** Septic system types and date rules. No database access, so browser forms can use them too. */
export const SYSTEM_TYPES = ["tank_leach", "aerobic", "mound", "sand_filter", "other", "not_sure"] as const;
export type SystemType = (typeof SYSTEM_TYPES)[number];
export const SYSTEM_LABELS: Record<SystemType, string> = {
  tank_leach: "Septic tank + leach field",
  aerobic: "Aerobic treatment unit",
  mound: "Mound system",
  sand_filter: "Sand filter",
  other: "Other",
  not_sure: "Not sure",
};

/** Add whole months to a YYYY-MM-DD date; the 31st clamps to the month's last day. */
export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ny, nm, Math.min(d, last))).toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  const t = new Date(`${isoDate}T00:00:00Z`).getTime() + days * 86400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Whole days from one YYYY-MM-DD date to another; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400_000);
}

/** Today's date (YYYY-MM-DD) in the business's timezone. */
export function today(now: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function dueState(s: { nextDueDate: string | null }, todayIso: string): "overdue" | "due_soon" | "ok" | "unknown" {
  if (!s.nextDueDate) return "unknown";
  if (s.nextDueDate < todayIso) return "overdue";
  if (s.nextDueDate <= addDays(todayIso, 60)) return "due_soon";
  return "ok";
}

export function prettyDate(isoDate: string) {
  return formatDate(`${isoDate}T12:00:00Z`, "UTC");
}

/** "36 months" reads better as "3 years". */
export function prettyInterval(months: number) {
  if (months % 12 === 0) return months === 12 ? "year" : `${months / 12} years`;
  return months === 1 ? "month" : `${months} months`;
}
