import { getConfig } from "@/config";
import { decOrNull, decrypt, encOrNull, encrypt } from "@/lib/crypto";
import { query } from "@/lib/db";
import { retryAt, sendEmail, sendSms } from "./providers";

/**
 * Messages to the business owner. They're saved first and sent second, so a provider hiccup
 * means a retry, not a lost lead alert. `key` makes each one go out once.
 */
export async function queueOwner(key: string, msg: { email?: { to: string; subject: string; text: string }; sms?: string }): Promise<boolean> {
  let added = false;
  const rows = [
    msg.email && { k: `${key}:email`, channel: "email", subject: `${msg.email.to}\n${msg.email.subject.replace(/\s+/g, " ")}`, body: msg.email.text },
    msg.sms && { k: `${key}:sms`, channel: "sms", subject: null, body: msg.sms },
  ];
  for (const r of rows) {
    if (!r) continue;
    const ins = await query(
      "insert into owner_messages (key, channel, subject_enc, body_enc, send_at) values ($1, $2, $3, $4, $5) on conflict (key) do nothing returning key",
      [r.k, r.channel, encOrNull(r.subject), encrypt(r.body), new Date()],
    );
    added ||= ins.length > 0;
  }
  return added;
}

export async function dispatchOwner(now = new Date(), cfg = getConfig()) {
  // A run that died mid-send is retried: a repeat alert beats a missed one.
  await query("update owner_messages set status = 'pending' where status = 'sending' and claimed_at < now() - interval '15 minutes'");
  const due = await query<{ key: string }>("select key from owner_messages where status = 'pending' and send_at <= $1 order by created_at limit 50", [now]);
  const summary = { sent: 0, logged: 0, failed: 0 };
  for (const { key } of due) {
    const m = (
      await query<{ channel: string; subject_enc: string | null; body_enc: string; attempts: number }>(
        `update owner_messages set status = 'sending', claimed_at = now(), attempts = attempts + 1
         where key = $1 and status = 'pending' returning channel, subject_enc, body_enc, attempts`,
        [key],
      )
    )[0];
    if (!m) continue; // another run has it
    const body = decrypt(m.body_enc);
    const [to, subject] = (decOrNull(m.subject_enc) ?? "\n").split("\n");
    const result =
      m.channel === "email"
        ? await sendEmail({ to, subject, text: body })
        : cfg.messaging.agentAlertSms
          ? await sendSms({ to: cfg.messaging.agentAlertSms, body })
          : { status: "failed" as const, detail: "no owner number configured" };
    const again = retryAt(result, m.attempts, now);
    await query(
      `update owner_messages set status = $2, detail = $3, send_at = coalesce($4::timestamptz, send_at),
         sent_at = case when $5::boolean then now() else null end where key = $1`,
      [key, again ? "pending" : result.status, result.detail ?? null, again, result.status !== "failed"],
    );
    summary[result.status]++;
  }
  return summary;
}
