import { afterEach, expect, test } from "bun:test";
import { NextRequest } from "next/server";
import { ORIGIN_SECRET_HEADER, proxy } from "../proxy";

const ask = (path: string, headers: Record<string, string> = {}) => proxy(new NextRequest(`https://cards.example${path}`, { headers })).status;
afterEach(() => void delete process.env.ORIGIN_SECRET);

test("with ORIGIN_SECRET set, only requests that carry it get in", () => {
  process.env.ORIGIN_SECRET = "s3cret";
  for (const path of ["/", "/api/auth/sign-in/email", "/c/0000000000000000000000", "/play"]) {
    expect(ask(path)).toBe(403);
    expect(ask(path, { [ORIGIN_SECRET_HEADER]: "wrong" })).toBe(403);
    expect(ask(path, { [ORIGIN_SECRET_HEADER]: "s3cret" })).toBe(path === "/play" ? 307 : 200);
  }
});

test("the health check needs no secret, and without ORIGIN_SECRET everyone gets in", () => {
  expect(ask("/")).toBe(200);
  process.env.ORIGIN_SECRET = "s3cret";
  expect(ask("/healthz")).toBe(200);
});
