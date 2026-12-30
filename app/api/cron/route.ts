import { timingSafeEqual } from "node:crypto";
import { getConfig } from "@/config";
import { dispatchDue, scheduleAnniversaryReminders } from "@/lib/notify/nurture";
import { pruneLimits } from "@/lib/limits";
import { queueMonthlyReport } from "@/lib/notify/owner";
import { scheduleSepticReminders } from "@/lib/septic";
import { json } from "@/lib/http";

/**
 * Daily job: queue review/anniversary and septic reminders, warn about septic report
 * deadlines, send last month's owner report (once), then send everything due.
 * Vercel Cron calls this with "Authorization: Bearer $CRON_SECRET" (see vercel.json).
 * Any other scheduler can call it the same way.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return json({ error: "Unauthorized" }, 401);
  }
  const cfg = getConfig();
  const now = new Date();
  // Each step runs on its own, so one failing can't stop the day's follow-ups from going out.
  const failed: string[] = [];
  const step = async <T>(name: string, fn: () => Promise<T>) => {
    try {
      return await fn();
    } catch (err) {
      console.error(`cron step "${name}" failed:`, err instanceof Error ? err.name : "unknown error");
      failed.push(name);
      return null;
    }
  };
  const remindersQueued = await step("reminders", () => scheduleAnniversaryReminders(now, cfg));
  const septic = await step("septic", () => scheduleSepticReminders(now, cfg));
  const monthlyReport = await step("monthly report", () => queueMonthlyReport(now, cfg));
  const sent = await step("send", () => dispatchDue(new Date(), cfg));
  await step("cleanup", pruneLimits);
  return json({ ok: failed.length === 0, failedSteps: failed, remindersQueued, septic, monthlyReport, ...sent }, failed.length ? 500 : 200);
}
