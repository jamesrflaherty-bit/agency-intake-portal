import type { CSSProperties } from "react";
import { redirect } from "next/navigation";
import { getConfig } from "@/config";
import { currentAgent, login } from "@/lib/auth";
import { createFirstAgent, needsFirstLogin } from "@/lib/agents";
import { loginInput } from "@/lib/login-input";
import { FONTS } from "@/lib/fonts";

export const metadata = { title: "Agent sign in", robots: { index: false } };
export const dynamic = "force-dynamic";

async function signIn(formData: FormData) {
  "use server";
  const res = await login(String(formData.get("email") ?? ""), String(formData.get("password") ?? ""), formData.get("keep") === "1");
  if (!res.ok) redirect(`/agent/login?error=${encodeURIComponent(res.error)}`);
  redirect("/agent");
}

async function firstLogin(formData: FormData) {
  "use server";
  const p = loginInput.safeParse(Object.fromEntries(formData));
  if (!p.success) redirect(`/agent/login?error=${encodeURIComponent(p.error.issues[0].message)}`);
  if (!(await createFirstAgent(p.data.email, p.data.name, p.data.password))) redirect(`/agent/login?error=${encodeURIComponent("A login already exists. Sign in with it.")}`);
  await login(p.data.email, p.data.password, formData.get("keep") === "1");
  redirect("/agent");
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentAgent()) redirect("/agent");
  const { error } = await searchParams;
  const cfg = getConfig();
  const mark = cfg.branding.mark;
  const first = await needsFirstLogin();
  return (
    <main className="grid min-h-screen grid-rows-[auto_1fr] font-sans md:grid-cols-[1.1fr_1fr] md:grid-rows-1" style={mark ? undefined : ({ "--font-body": FONTS.mona, "--font-head": FONTS.mona } as CSSProperties)}>
      {mark ? (
        <div className="flex flex-col items-center justify-center bg-panel px-5 pb-10 pt-[calc(2.5rem+env(safe-area-inset-top))] text-center text-white md:py-16">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${mark}/mark.webp`} alt="" width={288} height={288} className="size-28 md:size-56 lg:size-64" />
          <p className="figure mt-5 text-3xl md:mt-10 md:text-[2.75rem] md:leading-tight">{cfg.agency.name}</p>
          {cfg.agency.tagline && <p className="mt-1.5 text-lg text-accent md:text-xl">{cfg.agency.tagline}</p>}
        </div>
      ) : (
        <div className="flex flex-col justify-between overflow-hidden bg-studio">
          <p className="title-2 px-5 pt-8 sm:px-12 sm:pt-12">{cfg.agency.name}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cfg.features.septic ? "/models/yard-tank_leach-35.webp" : "/models/home.webp"} alt="" className="melt hidden w-full md:block" />
          <span />
        </div>
      )}
      <div className="flex items-start justify-center px-5 py-10 sm:px-12 md:items-center md:justify-start">
      <form action={first ? firstLogin : signIn} className="w-full max-w-sm space-y-5">
        <h1 className="title-2">{first ? "Create your login" : "Sign in"}</h1>
        {first && (
          <>
            <p className="text-base text-soft">You&apos;re the first one here, so this login is the owner. You can add someone else once you&apos;re in.</p>
            <div>
              <label className="field-label" htmlFor="name">Your name</label>
              <input id="name" name="name" autoComplete="name" required maxLength={80} className="field-input" />
            </div>
          </>
        )}
        <div>
          <label className="field-label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="username" required className="field-input" />
        </div>
        <div>
          <label className="field-label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete={first ? "new-password" : "current-password"} required minLength={first ? 12 : undefined} aria-describedby={first ? "password-help" : undefined} className="field-input" />
          {first && <p id="password-help" className="mt-1 text-base text-soft">At least 12 characters.</p>}
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
          <input type="checkbox" name="keep" value="1" className="size-5 accent-[var(--brand)]" /> Keep me signed in on this device
        </label>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="btn-primary w-full">{first ? "Create login" : "Sign in"}</button>
      </form>
      </div>
    </main>
  );
}
