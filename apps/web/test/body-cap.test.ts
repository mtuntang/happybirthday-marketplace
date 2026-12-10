import { describe, expect, test } from "bun:test";
import { JSON_BODY_LIMIT, UPLOAD_BODY_LIMIT, WEBHOOK_BODY_LIMIT, failureResponse, parseCheckoutBody, readCappedText, readJson, readSpec } from "../lib/api";

const request = (body: BodyInit | null, headers: Record<string, string> = {}) => new Request("http://app.test/api/x", { method: "POST", body, headers });

/** A body that arrives in chunks with no Content-Length, and counts how many chunks anyone pulled. */
function chunked(chunks: number, size: number) {
  let pulled = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pulled >= chunks) return controller.close();
      pulled += 1;
      controller.enqueue(new Uint8Array(size).fill(120)); // "x"
    },
  });
  return { stream, pulled: () => pulled, request: () => new Request("http://app.test/api/x", { method: "POST", body: stream, duplex: "half" } as RequestInit) };
}

describe("readCappedText", () => {
  test("a body at the limit is read whole, and one byte over is 413", async () => {
    expect(await readCappedText(request("x".repeat(100)), 100)).toEqual({ ok: true, text: "x".repeat(100) });
    expect(await readCappedText(request("x".repeat(101)), 100)).toEqual({ ok: false, failure: { kind: "payload_too_large" } });
  });

  test("an honest Content-Length over the limit fails without reading the body", async () => {
    const body = chunked(1000, 1024);
    const req = new Request("http://app.test/x", { method: "POST", headers: { "content-length": String(1000 * 1024) }, body: body.stream, duplex: "half" } as RequestInit);
    expect(await readCappedText(req, 10_000)).toEqual({ ok: false, failure: { kind: "payload_too_large" } });
    expect(body.pulled()).toBeLessThanOrEqual(1); // a stream pre-pulls one chunk on its own; the reader never asked for more
  });

  test("a chunked body with no Content-Length is cut off soon after the limit", async () => {
    const body = chunked(100_000, 1024); // about 100 MB on offer
    expect(await readCappedText(body.request(), 10 * 1024)).toEqual({ ok: false, failure: { kind: "payload_too_large" } });
    expect(body.pulled()).toBeLessThan(40); // it stopped pulling; it did not drain 100 MB
  });

  test("a body that lies about a small Content-Length is still capped by what arrives", async () => {
    const body = chunked(100_000, 1024);
    const req = new Request("http://app.test/x", { method: "POST", headers: { "content-length": "5" }, body: body.stream, duplex: "half" } as RequestInit);
    expect((await readCappedText(req, 10 * 1024)).ok).toBe(false);
  });

  test("an empty body is empty text, and multi-byte text survives chunk boundaries", async () => {
    expect(await readCappedText(request(null), 10)).toEqual({ ok: true, text: "" });
    const text = "♥".repeat(500);
    expect(await readCappedText(request(text), 10_000)).toEqual({ ok: true, text });
  });
});

describe("limits", () => {
  test("cards and checkout get 64 KB, uploads 1 KB, the webhook 1 MB", () => {
    expect(UPLOAD_BODY_LIMIT).toBe(1024);
    expect(JSON_BODY_LIMIT).toBe(64 * 1024);
    expect(WEBHOOK_BODY_LIMIT).toBe(1024 * 1024);
  });

  test("a card body over 64 KB is 413 before it is parsed, and invalid JSON under it is still 400", async () => {
    const huge = await readSpec(request(JSON.stringify({ padding: "x".repeat(JSON_BODY_LIMIT) })));
    expect(huge).toEqual({ ok: false, failure: { kind: "payload_too_large" } });
    expect(failureResponse({ kind: "payload_too_large" }).status).toBe(413);
    expect(await readSpec(request("{nope"))).toEqual({ ok: false, failure: { kind: "invalid_json" } });
  });

  test("readJson returns the parsed value", async () => {
    expect(await readJson(request('{"a":1}'))).toEqual({ ok: true, value: { a: 1 } });
  });
});

describe("parseCheckoutBody", () => {
  const id = "3f2b8c1e-5a47-4d0e-9a1b-6c7d8e9f0a1b";
  test("takes exactly {cardId: uuid}", () => {
    expect(parseCheckoutBody({ cardId: id })).toBe(id);
  });
  test.each([[null], [[]], ["x"], [{}], [{ cardId: "nope" }], [{ cardId: 5 }], [{ cardId: id, amount: 1 }], [{ id }], [{ cardId: `${id}x` }]])("%j is refused", (value) => {
    expect(parseCheckoutBody(value)).toBeNull();
  });
});

describe("new failures", () => {
  test("already_live carries the card's link, and the others have their own statuses", async () => {
    const live = failureResponse({ kind: "already_live", link: "/c/abc" });
    expect(live.status).toBe(409);
    expect(await live.json()).toEqual({ error: "already_live", link: "/c/abc" });
    expect(failureResponse({ kind: "invalid_request" }).status).toBe(422);
    expect(failureResponse({ kind: "payment_in_progress" }).status).toBe(409);
    expect(failureResponse({ kind: "payments_unavailable" }).status).toBe(503);
  });
});
