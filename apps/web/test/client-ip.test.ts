// The rate limiter must key on an IP the client cannot choose. These tests run Better Auth's real limiter
// (in memory, no database) with the options `lib/auth.ts` builds from the environment.
import { describe, expect, test } from "bun:test";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { ipAddressOptions } from "../lib/client-ip";

const ORIGIN = "http://app.test";
const emptyTables = () => ({ user: [], session: [], account: [], verification: [] });

/** Counters live in this instance's own map, never expiring. The default memory store is shared by the whole process, so tests would drain each other's bucket. */
function ownCounters() {
  const map = new Map<string, string>();
  return {
    get: async (k: string) => map.get(k) ?? null,
    set: async (k: string, v: string) => void map.set(k, v),
    delete: async (k: string) => void map.delete(k),
    getAndDelete: async (k: string) => {
      const v = map.get(k) ?? null;
      map.delete(k);
      return v;
    },
    increment: async (k: string) => {
      const n = Number(map.get(k) ?? 0) + 1;
      map.set(k, String(n));
      return n;
    },
  };
}

/** Auth with the limiter forced on (it is off under `bun test`). `advanced` is what `lib/auth.ts` passes, or nothing for Better Auth's own defaults. */
function authWith(advanced?: BetterAuthOptions["advanced"]) {
  return betterAuth({
    database: memoryAdapter(emptyTables()),
    secret: "client-ip-test-secret-0000000000000000",
    baseURL: ORIGIN,
    emailAndPassword: { enabled: true },
    logger: { level: "error" }, // each wrong sign-in logs a warning
    secondaryStorage: ownCounters(),
    rateLimit: { enabled: true, storage: "secondary-storage" },
    advanced,
  });
}
const authFor = (env: Record<string, string | undefined>) => authWith({ ipAddress: ipAddressOptions(env) });

/** Sign-in is limited to 3 per 10 s per IP. Returns the status of each attempt, `headers` per attempt. */
async function signInAttempts(auth: ReturnType<typeof authWith>, headers: Record<string, string>[]) {
  const statuses: number[] = [];
  for (const h of headers) {
    const res = await auth.handler(
      new Request(`${ORIGIN}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json", ...h },
        body: JSON.stringify({ email: "nobody@example.test", password: "wrong password" }),
      }),
    );
    statuses.push(res.status);
  }
  return statuses;
}

const spoofed = (n: number) => Array.from({ length: n }, (_, i) => ({ "x-forwarded-for": `203.0.113.${i + 1}` }));

describe("ipAddressOptions", () => {
  test("trusts no header unless TRUSTED_IP_HEADER is set", () => {
    expect(ipAddressOptions({})).toEqual({ ipAddressHeaders: [] });
    expect(ipAddressOptions({ TRUSTED_IP_HEADER: "" })).toEqual({ ipAddressHeaders: [] });
    expect(ipAddressOptions({ TRUSTED_IP_HEADER: "   " })).toEqual({ ipAddressHeaders: [] });
  });

  test("takes one header name, trimmed and lower-cased", () => {
    expect(ipAddressOptions({ TRUSTED_IP_HEADER: " CF-Connecting-IP " })).toEqual({ ipAddressHeaders: ["cf-connecting-ip"] });
  });

  test.each(["a, b", "x forwarded", "x-ip:", "ip\r\nx: y"])("rejects %j", (value) => {
    expect(() => ipAddressOptions({ TRUSTED_IP_HEADER: value })).toThrow(/TRUSTED_IP_HEADER/);
  });
});

describe("rate limit and spoofed X-Forwarded-For", () => {
  // The control: Better Auth's own default, with no `advanced.ipAddress`. This is why the config exists.
  test("control: Better Auth's default lets a spoofed header reset the limit", async () => {
    const auth = authWith();
    expect((await signInAttempts(auth, spoofed(6))).filter((s) => s === 429)).toEqual([]);
  });

  test("default config: a new X-Forwarded-For value on each request does not reset the limit", async () => {
    const statuses = await signInAttempts(authFor({}), spoofed(6));
    expect(statuses.slice(0, 3)).not.toContain(429);
    expect(statuses.slice(3)).toEqual([429, 429, 429]);
  });

  test("default config: other forwarding headers, a multi-value header and no header all share one bucket", async () => {
    const attempts: Record<string, string>[] = [{ "x-forwarded-for": "198.51.100.7" }, { "x-forwarded-for": "198.51.100.8, 198.51.100.9" }, { "x-real-ip": "192.0.2.1" }, { "cf-connecting-ip": "192.0.2.2" }, {}];
    expect(await signInAttempts(authFor({}), attempts)).toEqual([401, 401, 401, 429, 429]);
  });

  test("TRUSTED_IP_HEADER=cf-connecting-ip: the proxy's header counts and X-Forwarded-For is ignored", async () => {
    const auth = authFor({ TRUSTED_IP_HEADER: "cf-connecting-ip" });
    // One real client IP, a different forged X-Forwarded-For each time: still one bucket.
    const sameClient = Array.from({ length: 5 }, (_, i) => ({ "cf-connecting-ip": "198.51.100.1", "x-forwarded-for": `203.0.113.${i + 1}` }));
    const statuses = await signInAttempts(auth, sameClient);
    expect(statuses.slice(0, 3)).not.toContain(429);
    expect(statuses.slice(3)).toEqual([429, 429]);
    // A different client IP has its own bucket.
    expect(await signInAttempts(auth, [{ "cf-connecting-ip": "198.51.100.2" }])).not.toContain(429);
  });

  test("TRUSTED_IP_HEADER=x-forwarded-for (the e2e setting): each value is its own bucket", async () => {
    const auth = authFor({ TRUSTED_IP_HEADER: "x-forwarded-for" });
    expect(await signInAttempts(auth, spoofed(6))).not.toContain(429);
  });
});
