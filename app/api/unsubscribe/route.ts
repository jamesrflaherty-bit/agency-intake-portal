import { NextResponse } from "next/server";
import { getLeadByUnsubscribeToken, setOptOut } from "@/lib/leads";

/**
 * Handles both the unsubscribe page form and RFC 8058 one-click unsubscribe
 * (mail clients POST "List-Unsubscribe=One-Click" to the URL in the header, with ?t=).
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const form = await req.formData().catch(() => null);
  const token = String(form?.get("t") ?? url.searchParams.get("t") ?? "");
  const oneClick = form?.get("List-Unsubscribe") === "One-Click";
  const lead = token ? await getLeadByUnsubscribeToken(token) : null;
  if (lead) await setOptOut(lead.id, { email: true, sms: oneClick ? false : form?.get("sms") === "1" });
  if (oneClick) return new NextResponse(null, { status: 200 });
  return NextResponse.redirect(new URL("/unsubscribe?done=1", url.origin), 303);
}
