import { timingSafeEqual } from "node:crypto";
import { getConfig } from "@/config";
import { dispatchDue, scheduleAnniversaryReminders } from "@/lib/notify/nurture";
import { json } from "@/lib/http";

/**
 * Daily job: queue review/anniversary reminders, then send everything due.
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
  const reminders = await scheduleAnniversaryReminders(now, cfg);
  const sent = await dispatchDue(now, cfg);
  return json({ ok: true, remindersQueued: reminders, ...sent });
}
