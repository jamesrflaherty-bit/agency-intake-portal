import { InstallApp } from "../_parts/InstallApp";
import { redirect } from "next/navigation";
import { requireAgent, sessionToken } from "@/lib/auth";
import { addAgent, changePassword, listAgents, makeOwner, removeAgent, resetPassword } from "@/lib/agents";
import { audit } from "@/lib/leads";
import { idInput, loginInput, passwordInput } from "@/lib/login-input";

export const metadata = { title: "Who can sign in" };
const back = (k: "ok" | "error", m: string): never => redirect(`/agent/logins?${k}=${encodeURIComponent(m)}`);

const OWNER_ONLY = "Only the owner can do that.";

async function add(f: FormData) {
  "use server";
  const me = await requireAgent();
  if (!me.is_owner) return back("error", OWNER_ONLY);
  const p = loginInput.safeParse(Object.fromEntries(f));
  if (!p.success) return back("error", p.error.issues[0].message);
  if (!(await addAgent(p.data.email, p.data.name, p.data.password))) return back("error", "That email already has a login.");
  await audit(me.id, "added_login");
  back("ok", `${p.data.name} can sign in now.`);
}

async function handOver(f: FormData) {
  "use server";
  const me = await requireAgent();
  const id = idInput.safeParse(f.get("id"));
  if (!id.success || !(await makeOwner(me.id, id.data))) return back("error", OWNER_ONLY);
  await audit(me.id, "handed_over_ownership");
  back("ok", "Done. They're the owner now, and this login is a normal user.");
}

async function remove(f: FormData) {
  "use server";
  const me = await requireAgent();
  const id = idInput.safeParse(f.get("id"));
  if (!id.success || !(await removeAgent(me.id, id.data))) return back("error", OWNER_ONLY);
  await audit(me.id, "removed_login");
  back("ok", "Login removed. They've been signed out.");
}

async function reset(f: FormData) {
  "use server";
  const me = await requireAgent();
  const id = idInput.safeParse(f.get("id"));
  const next = passwordInput.safeParse(String(f.get("next") ?? ""));
  if (!next.success) return back("error", next.error.issues[0].message);
  if (!id.success || !(await resetPassword(me.id, id.data, next.data))) return back("error", OWNER_ONLY);
  await audit(me.id, "reset_password");
  back("ok", "New password set. They need to sign in again with it.");
}

async function change(f: FormData) {
  "use server";
  const me = await requireAgent();
  const next = passwordInput.safeParse(String(f.get("next") ?? ""));
  if (!next.success) return back("error", next.error.issues[0].message);
  if (!(await changePassword(me.id, String(f.get("current") ?? ""), next.data, await sessionToken()))) return back("error", "Your current password isn't right.");
  await audit(me.id, "changed_password");
  back("ok", "Password changed. Other computers have been signed out.");
}

export default async function LoginsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const me = await requireAgent();
  const [sp, agents] = await Promise.all([searchParams, listAgents()]);
  return (
    <div className="space-y-14">
      <section>
        <h1 className="title-1">Who can sign in</h1>
        {sp.ok && <p role="status" className="mt-4 text-lg text-good">{sp.ok}</p>}
        {sp.error && <p role="alert" className="mt-4 text-lg font-strong text-late">{sp.error}</p>}
        <ul className="mt-8 max-w-2xl divide-y divide-line border-y border-line">
          {agents.map((a) => (
            <li key={a.id} className="py-4">
              <span className="text-lg font-strong">{a.name}</span>{a.id === me.id && <span className="text-soft"> (you)</span>}
              <span className="block text-base text-soft">{a.is_owner ? "Owner" : "User"}, {a.email}</span>
              {me.is_owner && !a.is_owner && (
                <details className="mt-1">
                  <summary className="flex min-h-11 w-fit cursor-pointer items-center text-base underline underline-offset-4">Change this login</summary>
                  <div className="mt-3 space-y-6 pb-3">
                    <form action={handOver}>
                      <input type="hidden" name="id" value={a.id} />
                      <p className="mb-2 text-base text-soft">Makes {a.name} the owner. You become a normal user, and only {a.name} can change it back.</p>
                      <button className="btn-secondary">Make {a.name} the owner</button>
                    </form>
                    <form action={reset} className="max-w-sm space-y-3">
                      <input type="hidden" name="id" value={a.id} />
                      <In name="next" label={`New password for ${a.name} (12 characters or more)`} type="password" required minLength={12} autoComplete="new-password" />
                      <button className="btn-secondary">Set new password</button>
                    </form>
                    <form action={remove}>
                      <input type="hidden" name="id" value={a.id} />
                      <p className="mb-2 text-base text-soft">Removing a login signs them out for good. Clients and notes stay.</p>
                      <button className="btn-secondary text-late">Remove {a.name}</button>
                    </form>
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-5 lg:grid-cols-2">
        {me.is_owner && <form action={add} className="card space-y-4">
          <h2 className="text-lg font-strong">Add someone</h2>
          <p className="text-base text-soft">They can work with every client, but only the owner can add, change or remove logins.</p>
          <In name="name" label="Name" required maxLength={80} autoComplete="off" />
          <In name="email" label="Email" type="email" required autoComplete="off" />
          <In name="password" label="Password (12 characters or more)" type="password" required minLength={12} autoComplete="new-password" />
          <button className="btn-secondary">Add login</button>
        </form>}
        <form action={change} className="card space-y-4">
          <h2 className="text-lg font-strong">Change your password</h2>
          <In name="current" label="Current password" type="password" required autoComplete="current-password" />
          <In name="next" label="New password (12 characters or more)" type="password" required minLength={12} autoComplete="new-password" />
          <button className="btn-secondary">Change password</button>
        </form>
      </section>
      <section>
        <h2 className="title-2">Put it on your phone or computer</h2>
        <p className="mt-3 max-w-prose text-lg text-soft">It gets its own icon and opens like any other app. Sign in once and tick &ldquo;Keep me signed in&rdquo;.</p>
        <div className="mt-6 empty:hidden"><InstallApp /></div>
        <dl className="mt-8 grid gap-x-10 gap-y-8 border-t border-line pt-8 md:grid-cols-3">
          {DEVICES.map(([d, steps]) => <div key={d}><dt className="text-xl font-strong">{d}</dt><dd className="mt-2 text-base text-soft">{steps}</dd></div>)}
        </dl>
      </section>
    </div>
  );
}

const DEVICES = [
  ["iPhone", "Open this page in Safari. Tap the Share button, then Add to Home Screen, then Add."],
  ["Motorola, Samsung or Pixel", "Open this page in Chrome. Tap Install the app above. If you don't see it, tap the three dots at the top, then Add to Home screen, then Install."],
  ["Windows or Mac", "Open this page in Chrome or Edge. Click the install button at the right end of the address bar."],
];

function In({ label, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="field-label">{label}<input className="field-input mt-1 font-normal" {...rest} /></label>;
}
