import { beforeAll, expect, test, vi } from "vitest";
import { randomBytes } from "node:crypto";

process.env.PGLITE_DIR = "memory";
process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.CLIENT_SLUG = "jp-flaherty";

const jar = vi.hoisted(() => ({ set: vi.fn(), get: vi.fn(), delete: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => jar }));

const { POST } = await import("@/app/agent/sign-in/route");
const { createAgent } = await import("@/lib/agents");

const post = (f: Record<string, string>, origin = "http://portal.test") =>
  POST(new Request("http://portal.test/agent/sign-in", { method: "POST", headers: { origin, host: "portal.test" }, body: new URLSearchParams(f) }));
const me = { email: "sign-in@example.com", password: "local-test-pass-1" };

beforeAll(async () => {
  await createAgent(me.email, "Sign In", me.password);
});

test("the right password sets the login cookie on an ordinary redirect", async () => {
  const res = await post({ ...me, keep: "1" });
  expect([res.status, res.headers.get("location")]).toEqual([303, "/agent"]);
  expect(jar.set).toHaveBeenCalledWith("agent_session", expect.any(String), expect.objectContaining({ httpOnly: true, path: "/" }));
});

test("a wrong password says so and sets nothing", async () => {
  jar.set.mockClear();
  const res = await post({ ...me, password: "not-the-password" });
  expect(res.headers.get("location")).toBe("/agent/login?error=Email%20or%20password%20is%20incorrect.");
  expect(jar.set).not.toHaveBeenCalled();
});

test("another website can't post to it", async () => {
  expect((await post(me, "https://evil.test")).status).toBe(403);
});
