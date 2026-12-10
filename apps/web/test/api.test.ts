import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { allowedOrigins, checkMutation, failureResponse, readSpec, toEditStateDTO, type ApiFailure } from "../lib/api";
import { safeNext } from "../lib/redirect";

const demo = () => JSON.parse(readFileSync(join(import.meta.dir, "../public/play/fixtures/demo.json"), "utf8"));
const ORIGIN = "http://app.test";
const post = (init: { origin?: string | null; type?: string | null; body?: string }) => {
  const headers = new Headers();
  if (init.origin !== null) headers.set("origin", init.origin ?? ORIGIN);
  if (init.type !== null) headers.set("content-type", init.type ?? "application/json");
  return new Request(`${ORIGIN}/api/cards`, { method: "POST", headers, body: init.body ?? JSON.stringify(demo()) });
};

describe("failureResponse", () => {
  const cases: [ApiFailure, number, string][] = [
    [{ kind: "forbidden_origin" }, 403, "forbidden_origin"],
    [{ kind: "unsupported_media_type" }, 415, "unsupported_media_type"],
    [{ kind: "unauthorized" }, 401, "unauthorized"],
    [{ kind: "invalid_json" }, 400, "invalid_json"],
    [{ kind: "invalid_spec", issues: [] }, 422, "invalid_spec"],
    [{ kind: "not_found" }, 404, "not_found"],
    [{ kind: "closed" }, 409, "closed"],
  ];
  test.each(cases)("%j is HTTP %d", async (failure, status, error) => {
    const res = failureResponse(failure);
    expect(res.status).toBe(status);
    expect((await res.json()).error).toBe(error);
  });

  test("a closed card says why, for the builder", async () => {
    expect(await failureResponse({ kind: "closed" }).json()).toEqual({ error: "closed", reason: "closed" });
  });

  test("a bad spec lists the fields", async () => {
    const issues = [{ path: "recipient.name", message: "too long" }];
    expect(await failureResponse({ kind: "invalid_spec", issues }).json()).toEqual({ error: "invalid_spec", issues });
  });
});

describe("checkMutation", () => {
  const check = (req: Request) => checkMutation(req, [ORIGIN]);

  test("accepts a same-origin JSON request", () => {
    expect(check(post({}))).toBeNull();
    expect(check(post({ type: "Application/JSON; charset=utf-8" }))).toBeNull();
  });

  test("refuses a foreign or missing Origin", () => {
    expect(check(post({ origin: "https://evil.test" }))).toEqual({ kind: "forbidden_origin" });
    expect(check(post({ origin: "http://app.test.evil.test" }))).toEqual({ kind: "forbidden_origin" });
    expect(check(post({ origin: "null" }))).toEqual({ kind: "forbidden_origin" });
    expect(check(post({ origin: null }))).toEqual({ kind: "forbidden_origin" });
  });

  test("refuses a body that is not JSON, the types a cross-site form can send", () => {
    for (const type of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x", null]) {
      expect(check(post({ type }))).toEqual({ kind: "unsupported_media_type" });
    }
  });
});

describe("allowedOrigins", () => {
  test("the request's own origin plus the configured public one", () => {
    expect(allowedOrigins(post({}), undefined)).toEqual([ORIGIN]);
    expect(allowedOrigins(post({}), "https://cards.example/app?x=1")).toEqual([ORIGIN, "https://cards.example"]);
  });
});

describe("readSpec", () => {
  test("parses a valid spec", async () => {
    const parsed = await readSpec(post({}));
    expect(parsed.ok && parsed.spec.recipient.name).toBe("Sam");
  });

  test("malformed JSON is invalid_json", async () => {
    expect(await readSpec(post({ body: "{nope" }))).toEqual({ ok: false, failure: { kind: "invalid_json" } });
  });

  test("a bad spec names the field", async () => {
    const parsed = await readSpec(post({ body: JSON.stringify({ ...demo(), recipient: { name: "</script>", age: null } }) }));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok && parsed.failure.kind === "invalid_spec") expect(parsed.failure.issues.map((i) => i.path)).toContain("recipient.name");
    else throw new Error("expected invalid_spec");
  });

  test("extra fields are refused, so a client cannot smuggle data into the stored spec", async () => {
    const parsed = await readSpec(post({ body: JSON.stringify({ ...demo(), admin: true }) }));
    expect(parsed.ok).toBe(false);
  });
});

describe("toEditStateDTO", () => {
  test("a date becomes an ISO string", () => {
    const until = new Date("2026-03-08T12:00:00.000Z");
    expect(toEditStateDTO({ kind: "open", until })).toEqual({ kind: "open", until: "2026-03-08T12:00:00.000Z" });
    expect(toEditStateDTO({ kind: "draft" })).toEqual({ kind: "draft" });
    expect(toEditStateDTO({ kind: "closed" })).toEqual({ kind: "closed" });
  });
});

describe("safeNext", () => {
  test("keeps a path on this site", () => {
    expect(safeNext("/design")).toBe("/design");
    expect(safeNext("/design?card=abc")).toBe("/design?card=abc");
  });

  test("falls back for anything that could leave the site", () => {
    for (const bad of [null, undefined, "", "dashboard", "https://evil.test", "//evil.test", "/\\evil.test", "/ok\nSet-Cookie: x=1", "javascript:alert(1)"]) {
      expect(safeNext(bad)).toBe("/dashboard");
    }
  });
});
