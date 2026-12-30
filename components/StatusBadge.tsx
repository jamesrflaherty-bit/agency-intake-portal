import { statusLabel, type LeadStatus } from "@/lib/leads";

/** Open stages darken as a lead moves along. Won and lost sit outside that scale. */
export const STAGE_COLORS: Record<LeadStatus, string> = {
  new: "#a9c3d8",
  contacted: "#7a9dba",
  booked: "#4d7798",
  quoted: "#2a516f",
  client: "#2e7d4f",
  closed_lost: "#b9bfc3",
};

export function StatusBadge({ status }: { status: LeadStatus }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-base font-semibold">
      <span aria-hidden="true" className="size-3 shrink-0 rounded-[3px]" style={{ background: STAGE_COLORS[status] }} />
      {statusLabel(status)}
    </span>
  );
}
