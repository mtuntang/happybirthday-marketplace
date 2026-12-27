import { afterAll, beforeEach, expect, test } from "bun:test";
import { allowSite, refusedMethods, type StorageConfig } from "../src";

// A bucket that starts with no CORS rule and obeys the one it is given, as R2 does. MinIO cannot stand in: it allows every origin and takes no rule.
let rule: { origins: string[]; methods: string[]; headers: string[] } | null = null;
const values = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, "g"))].map((m) => m[1]!);
const server = Bun.serve({
  port: 0,
  async fetch(req) {
    if (req.method === "PUT" && new URL(req.url).searchParams.has("cors")) {
      const xml = await req.text();
      rule = { origins: values(xml, "AllowedOrigin"), methods: values(xml, "AllowedMethod"), headers: values(xml, "AllowedHeader") };
      return new Response(null);
    }
    const origin = req.headers.get("origin") ?? "";
    if (req.method !== "OPTIONS" || !rule?.origins.includes(origin) || !rule.methods.includes(req.headers.get("access-control-request-method") ?? "")) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: { "access-control-allow-origin": origin, "access-control-allow-methods": rule.methods.join(", "), "access-control-allow-headers": rule.headers.join(", ") },
    });
  },
});
const config: StorageConfig = { endpoint: `http://127.0.0.1:${server.port}`, region: "auto", bucket: "cards", accessKeyId: "id", secretAccessKey: "secret" };

beforeEach(() => void (rule = null));
afterAll(() => server.stop(true));

test("a bucket without a rule refuses the site, and allowSite opens it to uploads and reads", async () => {
  expect(await refusedMethods(config, "https://cards.example")).toEqual(["GET", "PUT"]);
  await allowSite(config, "https://cards.example/design?x=1"); // only the origin counts
  expect(await refusedMethods(config, "https://cards.example")).toEqual([]);
});

test("another site stays shut out", async () => {
  await allowSite(config, "https://cards.example");
  expect(await refusedMethods(config, "https://evil.example")).toEqual(["GET", "PUT"]);
  expect(await refusedMethods(config, "http://cards.example")).toEqual(["GET", "PUT"]);
});
