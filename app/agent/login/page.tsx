import { redirect } from "next/navigation";
import { getConfig } from "@/config";
import { currentAgent, login } from "@/lib/auth";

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
    <main className="flex min-h-screen items-center justify-center px-4">
      <form action={signIn} className="card w-full max-w-sm space-y-4">
        <div>
          <p className="text-sm font-semibold text-brand">{cfg.agency.name}</p>
          <h1 className="text-2xl font-bold text-slate-900">Agent sign in</h1>
        </div>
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
    </main>
  );
}
