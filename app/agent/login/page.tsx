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
    <main className="grid min-h-screen font-sans md:grid-cols-2" style={{ "--font-body": FONTS.overpass } as CSSProperties}>
      <div className="flex flex-col justify-end bg-brand-dark px-6 py-8 text-on-brand-dark sm:px-12 md:py-14">
        <p className="text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">{cfg.agency.name}</p>
      </div>
      <div className="flex items-start px-6 py-10 sm:px-12 md:items-center">
      <form action={signIn} className="w-full max-w-sm space-y-5">
        <h1 className="text-3xl font-extrabold tracking-tight">Sign in</h1>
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
