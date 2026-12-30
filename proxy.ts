import { NextResponse, type NextRequest } from "next/server";
import { getConfig } from "@/config";
import { privateAccess } from "@/lib/access";

export function proxy(req: NextRequest) {
  if (getConfig().publicSite) return NextResponse.next();
  const access = privateAccess(req.nextUrl.pathname);
  const res =
    access === "allow" ? NextResponse.next()
    : access === "closed" ? new NextResponse("Not found", { status: 404 })
    : NextResponse.redirect(new URL("/agent/login", req.url));
  res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return res;
}

/** Everything except the app's own scripts, styles and pictures. */
export const config = { matcher: ["/((?!_next/static|_next/image|models/|brand/).*)"] };
