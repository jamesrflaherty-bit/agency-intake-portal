import type { CSSProperties } from "react";
import { redirect } from "next/navigation";
import { getConfig } from "@/config";
import { currentAgent, login } from "@/lib/auth";
import { FONTS } from "@/lib/fonts";

export const metadata = { title: "Agent sign in", robots: { index: false } };
export const dynamic = "force-dynamic";

async function signIn(formData: FormData) {
  "use server";
  const res = await login(String(formData.get("email") ?? ""), String(formData.get("password") ?? ""));
  if (!res.ok) redirect(`/agent/login?error=${encodeURIComponent(res.error)}`);
  redirect("/agent");
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentAgent()) redirect("/agent");
  const { error } = await searchParams;
  const cfg = getConfig();
  return (
    <main className="grid min-h-screen font-sans md:grid-cols-[1.1fr_1fr]" style={{ "--font-body": FONTS.mona } as CSSProperties}>
      <div className="flex flex-col justify-between overflow-hidden bg-studio">
        <p className="title-2 px-5 pt-8 sm:px-12 sm:pt-12">{cfg.agency.name}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cfg.features.septic ? "/models/yard-tank_leach-35.webp" : "/models/home.webp"} alt="" className="melt hidden w-full md:block" />
        <span />
      </div>
      <div className="flex items-start px-5 py-10 sm:px-12 md:items-center">
      <form action={signIn} className="w-full max-w-sm space-y-5">
        <h1 className="title-2">Sign in</h1>
        <div>
          <label className="field-label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="username" required className="field-input" />
        </div>
        <div>
          <label className="field-label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="field-input" />
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="btn-primary w-full">Sign in</button>
      </form>
      </div>
    </main>
  );
}
