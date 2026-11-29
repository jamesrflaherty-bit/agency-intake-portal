import { STATUS_LABELS, type LeadStatus } from "@/lib/leads";

const BADGE: Record<LeadStatus, string> = {
  new: "bg-blue-100 text-blue-800",
  contacted: "bg-slate-100 text-slate-800",
  booked: "bg-amber-100 text-amber-900",
  quoted: "bg-purple-100 text-purple-800",
  client: "bg-green-100 text-green-800",
  closed_lost: "bg-slate-100 text-slate-500",
};

export function StatusBadge({ status }: { status: LeadStatus }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE[status]}`}>{STATUS_LABELS[status]}</span>;
}
