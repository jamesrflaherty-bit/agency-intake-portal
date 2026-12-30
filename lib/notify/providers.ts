/**
 * Email (Resend) and SMS (Twilio) over plain fetch. With no credentials set,
 * messages are logged instead of sent ("logged" status), so dev and demos are safe.
 *
 * SMS note: US carriers require A2P 10DLC registration before a business can send
 * automated texts through Twilio. Approval can take 1-3 weeks; start it early.
 */
export type SendResult = { status: "sent" | "logged" | "failed"; detail?: string; retryable?: boolean };

/** Provider errors can quote the recipient back, so only the status and error code are kept. */
async function httpFailure(name: string, res: Response): Promise<SendResult> {
  const body = (await res.json().catch(() => ({}))) as { code?: unknown; name?: unknown };
  const code = [body.code, body.name].find((c) => typeof c === "number" || (typeof c === "string" && /^[\w-]{1,60}$/.test(c)));
  return { status: "failed", detail: `${name} ${res.status}${code ? ` (${code})` : ""}`, retryable: res.status === 429 || res.status >= 500 };
}

function networkFailure(name: string, err: unknown): SendResult {
  return { status: "failed", detail: `${name}: ${err instanceof Error ? err.name : "network error"}`, retryable: true };
}

/** When to try again after a temporary failure, or null to give up. Five tries: 10m, 30m, 90m, 4.5h apart. */
export function retryAt(result: SendResult, attempts: number, now: Date): Date | null {
  if (result.status !== "failed" || !result.retryable || attempts >= 5) return null;
  return new Date(now.getTime() + 10 * 60_000 * 3 ** (attempts - 1));
}

export async function sendEmail(msg: {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
  /** RFC 8058 one-click endpoint (must accept POST). */
  oneClickUnsubscribeUrl?: string;
}): Promise<SendResult> {
  msg = { ...msg, subject: msg.subject.replace(/\s+/g, " ").trim().slice(0, 200) };
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) {
    console.info(`[email:logged] to=${redact(msg.to)} subject-chars=${msg.subject.length}`);
    return { status: "logged", detail: "RESEND_API_KEY / EMAIL_FROM not set" };
  }
  const headers: Record<string, string> = {};
  if (msg.oneClickUnsubscribeUrl) {
    headers["List-Unsubscribe"] = `<${msg.oneClickUnsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text, reply_to: msg.replyTo, headers }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return httpFailure("Resend", res);
    const body = (await res.json()) as { id?: string };
    return { status: "sent", detail: body.id };
  } catch (err) {
    return networkFailure("Resend", err);
  }
}

export async function sendSms(msg: { to: string; body: string }): Promise<SendResult> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM; // E.164 number, or a Messaging Service SID (MG...)
  if (!sid || !token || !from) {
    console.info(`[sms:logged] to=${redact(msg.to)} chars=${msg.body.length}`);
    return { status: "logged", detail: "Twilio credentials not set" };
  }
  const form = new URLSearchParams({ To: toE164(msg.to), Body: msg.body });
  form.set(from.startsWith("MG") ? "MessagingServiceSid" : "From", from);
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return httpFailure("Twilio", res);
    const body = (await res.json()) as { sid?: string };
    return { status: "sent", detail: body.sid };
  } catch (err) {
    return networkFailure("Twilio", err);
  }
}

export function toE164(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 ? `+1${digits}` : `+${digits}`;
}

function redact(s: string) {
  return s.replace(/^(.{2}).*(.{2})$/, "$1***$2");
}
