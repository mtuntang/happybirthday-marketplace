import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { isPayNext, payNext, rememberToPay, takePayMarker } from "../app/design/payResume";
import { safeNext } from "../lib/redirect";

// bun has no sessionStorage, so a small stand-in that the helpers reach as a global.
const store = new Map<string, string>();
const original = (globalThis as { sessionStorage?: unknown }).sessionStorage;
beforeEach(() => {
  store.clear();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
});
afterEach(() => {
  (globalThis as { sessionStorage?: unknown }).sessionStorage = original;
});

describe("the pay marker", () => {
  test("it is used up by the first arrival, so a second one finds nothing", () => {
    expect(rememberToPay(1_000)).toBe(true);
    expect(takePayMarker(2_000)).toBe(true);
    expect(takePayMarker(3_000)).toBe(false);
  });

  test("with no marker the address alone starts nothing", () => {
    expect(takePayMarker(1_000)).toBe(false);
  });

  test("a marker from 30 minutes ago is a buyer who gave up", () => {
    rememberToPay(1_000);
    expect(takePayMarker(1_000 + 30 * 60 * 1000)).toBe(false);
    rememberToPay(1_000);
    expect(takePayMarker(1_000 + 30 * 60 * 1000 - 1)).toBe(true);
  });

  test("a tab that cannot keep it says so, and the address then carries no pay mark", () => {
    (globalThis as { sessionStorage?: unknown }).sessionStorage = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => {} };
    expect(rememberToPay()).toBe(false);
    expect(payNext("/design")).toBe("/design");
    expect(takePayMarker()).toBe(false);
  });

  test("payNext marks the way back, with or without other parts in the address", () => {
    expect(payNext("/design")).toBe("/design?pay=1");
    expect(payNext("/design?card=abc")).toBe("/design?card=abc&pay=1");
    expect(takePayMarker()).toBe(true);
  });
});

describe("isPayNext", () => {
  test("only the way back to the builder with the pay mark counts", () => {
    expect(isPayNext("/design?pay=1")).toBe(true);
    expect(isPayNext("/design?card=abc&pay=1")).toBe(true);
    expect(isPayNext("/design")).toBe(false);
    expect(isPayNext("/dashboard?pay=1")).toBe(false);
    expect(isPayNext("/design?pay=0")).toBe(false);
  });

  test("an address on another site never counts, and safeNext still turns it into the dashboard", () => {
    for (const outside of ["//evil.example/design?pay=1", "https://evil.example/design?pay=1", "/\\evil.example/design?pay=1"]) {
      expect(isPayNext(safeNext(outside))).toBe(false);
      expect(safeNext(outside)).toBe("/dashboard");
    }
    expect(isPayNext("//evil.example/design?pay=1")).toBe(false);
  });
});
