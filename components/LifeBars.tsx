import type { LifeResult } from "@/lib/calc/life";
import { BarKey, CompareBars, MONEY_COLORS as C, type Segment } from "./CompareBars";

/** What a family would need, part by part, against the insurance and savings they already have. */
export function LifeBars({ result, tall, showKey = true, haveLabel }: { result: LifeResult; tall?: boolean; showKey?: boolean; haveLabel: string }) {
  const b = result.breakdown;
  const need: Segment[] = [
    { key: "income", label: "Income", value: b.income, color: C.income },
    { key: "mortgage", label: "Mortgage", value: b.mortgage, color: C.mortgage },
    { key: "education", label: "School", value: b.education, color: C.education },
    { key: "debt", label: "Other debts", value: b.debt, color: C.debt },
    { key: "final", label: "Final expenses", value: b.finalExpenses, color: C.finalExpenses },
  ];
  const have: Segment = { key: "have", label: haveLabel, value: Math.min(result.offsets, Math.max(result.totalNeed, 1)), color: C.have };
  return (
    <div className="space-y-6">
      <CompareBars
        tall={tall}
        rows={[
          { label: "What your family would need", segments: need },
          { label: haveLabel, segments: [have], missing: Math.max(0, result.totalNeed - result.offsets), missingLabel: tall ? "Still to cover" : undefined },
        ]}
      />
      {showKey && <BarKey items={need.filter((s) => s.value > 0)} />}
    </div>
  );
}
