// A path with a malformed percent escape is the client's mistake, so the answer is a plain 400. Next
// decodes dynamic params before a route handler runs, so without `proxy.ts` each of these is a bare 500.
import { expect, test } from "@playwright/test";

const CARD = "00000000-0000-4000-8000-000000000000";

const BAD_PATHS = [
  "/assets/%zz",
  "/assets/%",
  "/assets/%c0%af",
  `/assets/cards/${CARD}/%zz`,
  "/c/%zz",
  "/api/cards/%zz",
  `/api/cards/${CARD}/assets/%zz`,
];

test.describe("malformed percent escapes", () => {
  for (const path of BAD_PATHS) {
    test(`GET ${path} is a 400`, async ({ request }) => {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(400);
    });
  }

  test("DELETE a collage image with a bad escape is a 400, even without a session", async ({ request, baseURL }) => {
    const res = await request.delete(`/api/cards/${CARD}/assets/%zz`, { headers: { origin: baseURL! } });
    expect(res.status()).toBe(400);
  });

  test("valid paths are untouched, and a bad escape in the query string is not the path's problem", async ({ request }) => {
    expect((await request.get("/c/a%20b")).status()).toBe(404); // decodes, and is not a live card
    expect((await request.get(`/assets/cards/${CARD}/x.png`, { maxRedirects: 0 })).status()).toBe(404);
    expect((await request.get("/play/?x=%zz")).status()).toBe(200);
    expect((await request.get("/play", { maxRedirects: 0 })).status()).toBe(307);
  });
});
