// Deleting a draft from My Cards: the question, the answer, and every card that must stay.
import type { APIRequestContext, Locator } from "@playwright/test";
import { bodyOf, createCard, expect, freshContext, seed, signUpViaApi, specFor, test } from "./accounts";
import { collageSpec, headOf, makePng, readAsset, uploadFile } from "./photos";
import { fakePay, fakeSession, sessionIdFromUrl } from "./stripe";

const origin = (baseURL: string | undefined) => new URL(baseURL!).origin;
const headers = (baseURL: string | undefined) => ({ origin: origin(baseURL), "content-type": "application/json" });
const remove = (request: APIRequestContext, baseURL: string | undefined, id: string) => request.delete(`/api/cards/${id}`, { headers: headers(baseURL) });
const rowOf = (page: import("@playwright/test").Page, name: string) => page.locator(".card-row", { hasText: name });
const DARKEST_PINK = "#ff94bb"; // the darkest pink of the page behind the cards
const PANEL = "#ffffff"; // the question's own background
const CREAM = "#fff9eb"; // the card row

/** WCAG contrast of an element's text on `background`, or on its own background colour. */
const contrast = (el: Element, background: string | null) => {
  const rgb = (colour: string) => {
    const c = document.createElement("canvas").getContext("2d")!;
    c.fillStyle = colour;
    c.fillRect(0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const light = (colour: string) => {
    const [r, g, b] = rgb(colour).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const style = getComputedStyle(el);
  const [hi, lo] = [light(style.color), light(background ?? style.backgroundColor)].sort((a, b) => b - a) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

async function draftWithPhoto(request: APIRequestContext, baseURL: string | undefined, name: string) {
  const card = await createCard(request, baseURL, specFor(name));
  const src = await uploadFile(request, baseURL, card.id, makePng(), "image/png");
  const put = await request.put(`/api/cards/${card.id}`, { headers: headers(baseURL), data: JSON.stringify(collageSpec(name, [src])) });
  expect(put.status()).toBe(200);
  return { ...card, src };
}

test("Delete asks once, Keep it changes nothing, and Delete removes the card and its photo", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signUpViaApi(page.request, baseURL);
  const keep = await createCard(page.request, baseURL, specFor("Mia"));
  const card = await draftWithPhoto(page.request, baseURL, "Sam");
  expect(await headOf(card.src)).not.toBeNull();
  await page.goto("/dashboard");
  const row = rowOf(page, "Sam");

  await expect(row.getByRole("button", { name: "Delete draft for Sam" })).toBeVisible();
  await expect(row.getByText("Delete this draft?")).toHaveCount(0); // nothing asked yet
  await row.getByRole("button", { name: "Delete draft for Sam" }).click();
  await expect(row.getByText("Delete this draft? You can't undo this.")).toBeVisible();
  await expect(row.getByRole("group")).toBeFocused();

  await row.getByRole("button", { name: "Keep it" }).click();
  await expect(row.getByText("Delete this draft?")).toHaveCount(0);
  await expect(row.getByRole("button", { name: "Delete draft for Sam" })).toBeFocused(); // back where they were
  expect((await page.request.get(`/api/cards/${card.id}`)).status()).toBe(200);
  expect(await headOf(card.src)).not.toBeNull();

  await row.getByRole("button", { name: "Delete draft for Sam" }).click();
  await row.getByRole("group").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rowOf(page, "Sam")).toHaveCount(0);
  await expect(rowOf(page, "Mia")).toHaveCount(1); // the other card is whole
  expect((await page.request.get(`/api/cards/${card.id}`)).status()).toBe(404);
  expect(await headOf(card.src)).toBeNull(); // the file is gone from the bucket
  expect((await readAsset(page.request, card.src)).status()).toBe(404);
  expect((await page.request.get(`/api/cards/${keep.id}`)).status()).toBe(200);
  await page.reload();
  await expect(rowOf(page, "Sam")).toHaveCount(0);
});

test("Escape closes the question, and only a draft has Delete", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const draft = await createCard(page.request, baseURL, specFor("Sam"));
  const paid = await createCard(page.request, baseURL, specFor("Mia"));
  seed("pay", paid.id);
  await page.goto("/dashboard");
  await expect(rowOf(page, "Mia").locator(".card-state")).toHaveText("Sent");
  await expect(rowOf(page, "Mia").getByRole("button", { name: /Delete/ })).toHaveCount(0);

  await rowOf(page, "Sam").getByRole("button", { name: /Delete/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Delete this draft?")).toHaveCount(0);
  expect((await page.request.get(`/api/cards/${draft.id}`)).status()).toBe(200);
});

test("a paid card and a refunded card cannot be deleted, even by asking the server directly", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const paid = await draftWithPhoto(page.request, baseURL, "Mia");
  const refunded = await draftWithPhoto(page.request, baseURL, "Leo");
  seed("pay", paid.id);
  seed("pay", refunded.id);
  seed("refund", refunded.id);

  expect(await bodyOf(await remove(page.request, baseURL, paid.id))).toEqual({ status: 409, body: { error: "has_payment", reason: "paid" } });
  expect(await bodyOf(await remove(page.request, baseURL, refunded.id))).toEqual({ status: 409, body: { error: "has_payment", reason: "refunded" } });
  for (const c of [paid, refunded]) {
    expect((await page.request.get(`/api/cards/${c.id}`)).status()).toBe(200);
    expect(await headOf(c.src)).not.toBeNull();
  }
  await page.goto("/dashboard");
  await expect(rowOf(page, "Leo").getByRole("button", { name: /Delete/ })).toHaveCount(0); // a refunded card reads as a draft, and still has no Delete
});

test("a checkout that is open at Stripe is closed first, and the card goes", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await draftWithPhoto(page.request, baseURL, "Sam");
  const started = await page.request.post("/api/checkout", { headers: headers(baseURL), data: JSON.stringify({ cardId: card.id }) });
  const sessionId = sessionIdFromUrl((await started.json()).url);
  expect((await fakeSession(page.request, sessionId)).session.status).toBe("open");

  await page.goto("/dashboard");
  await rowOf(page, "Sam").getByRole("button", { name: /Delete/ }).click();
  await rowOf(page, "Sam").getByRole("group").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rowOf(page, "Sam")).toHaveCount(0);
  expect((await fakeSession(page.request, sessionId)).session.status).toBe("expired");
  expect(await headOf(card.src)).toBeNull();
});

test("a payment that lands while the question is open keeps the card, and the buyer is told why", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await draftWithPhoto(page.request, baseURL, "Sam");
  const started = await page.request.post("/api/checkout", { headers: headers(baseURL), data: JSON.stringify({ cardId: card.id }) });
  const sessionId = sessionIdFromUrl((await started.json()).url);
  await page.goto("/dashboard");
  await rowOf(page, "Sam").getByRole("button", { name: /Delete/ }).click();
  await fakePay(page.request, sessionId); // the money is taken at Stripe; our webhook has not arrived
  await rowOf(page, "Sam").getByRole("group").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rowOf(page, "Sam").getByRole("alert")).toHaveText("This card has a payment on record, so it can't be deleted.");
  expect((await page.request.get(`/api/cards/${card.id}`)).status()).toBe(200);
  expect(await headOf(card.src)).not.toBeNull();
  await page.reload();
  await expect(rowOf(page, "Sam").locator(".card-state")).toHaveText("Sent"); // the payment counted
});

test("someone else's card answers like an unknown one, and two deletes at once make one delete", async ({ page, baseURL, browser }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await draftWithPhoto(page.request, baseURL, "Sam");
  const other = await freshContext(browser, baseURL);
  await signUpViaApi(other.request, baseURL);
  const theirs = await bodyOf(await remove(other.request, baseURL, card.id));
  const unknown = await bodyOf(await remove(other.request, baseURL, crypto.randomUUID()));
  expect(theirs).toEqual({ status: 404, body: { error: "not_found" } });
  expect(theirs).toEqual(unknown);
  expect((await page.request.get(`/api/cards/${card.id}`)).status()).toBe(200);
  expect(await headOf(card.src)).not.toBeNull();
  const signedOut = await freshContext(browser, baseURL);
  expect((await remove(signedOut.request, baseURL, card.id)).status()).toBe(401);
  expect((await signedOut.request.delete(`/api/cards/${card.id}`, { headers: { "content-type": "application/json" } })).status()).toBe(403); // no Origin
  await other.close();
  await signedOut.close();

  const answers = await Promise.all([remove(page.request, baseURL, card.id), remove(page.request, baseURL, card.id)]);
  expect((await Promise.all(answers.map((a) => a.status()))).sort()).toEqual([200, 404]);
  expect((await remove(page.request, baseURL, card.id)).status()).toBe(404); // a third time: still harmless
  expect(await headOf(card.src)).toBeNull();
});

test("a draft that cannot be read can be deleted", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  seed("corrupt", card.id);
  await page.goto("/dashboard");
  const row = page.locator(".card-row");
  await row.getByRole("button", { name: /Delete/ }).click();
  await row.getByRole("group").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator(".card-row")).toHaveCount(0);
});

test("when the server says no for another reason, the buyer reads it in words and can try again", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  await page.goto("/dashboard");
  await page.route(`**/api/cards/${card.id}`, (route) => (route.request().method() === "DELETE" ? route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "try_again" }) }) : route.continue()));
  const row = rowOf(page, "Sam");
  await row.getByRole("button", { name: /Delete/ }).click();
  await row.getByRole("group").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(row.getByRole("alert")).toHaveText("That did not work. Please try again.");
  await expect(row.getByRole("group").getByRole("button", { name: "Delete", exact: true })).toBeEnabled();
  await page.unroute(`**/api/cards/${card.id}`);
  await row.getByRole("group").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rowOf(page, "Sam")).toHaveCount(0);
});

test("the words are easy to read, and every control is 44 px at 390 and 320 wide", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  await createCard(page.request, baseURL, specFor("Sam"));
  await page.goto("/dashboard");
  const row = rowOf(page, "Sam");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const link = row.getByRole("button", { name: /Delete/ });
    await link.click();
    const ask = row.getByRole("group");
    // The same rules as every text of the page: 4.5:1 on its own panel, and on the darkest pink of the page behind the cards.
    const texts: Locator[] = [ask.locator("p").first(), ask.getByRole("button", { name: "Keep it" })];
    for (const text of texts) {
      expect(await text.evaluate(contrast, PANEL), `${width}px: on its panel`).toBeGreaterThanOrEqual(4.5);
      expect(await text.evaluate(contrast, DARKEST_PINK), `${width}px: on #ff94bb`).toBeGreaterThanOrEqual(4.5);
    }
    expect(await ask.getByRole("button", { name: "Delete", exact: true }).evaluate(contrast, null)).toBeGreaterThanOrEqual(4.5);
    for (const control of [ask.getByRole("button", { name: "Delete", exact: true }), ask.getByRole("button", { name: "Keep it" })]) {
      const box = (await control.boundingBox())!;
      expect(box.width, `${width}px width`).toBeGreaterThanOrEqual(44);
      expect(box.height, `${width}px height`).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); // nothing runs off the side
    await ask.getByRole("button", { name: "Keep it" }).click();
    const box = (await link.boundingBox())!;
    expect(box.height, `${width}px link height`).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(await link.evaluate(contrast, CREAM)).toBeGreaterThanOrEqual(4.5);
    expect(await link.evaluate(contrast, DARKEST_PINK)).toBeGreaterThanOrEqual(4.5);
  }
  // The error line too: it sits on the panel, and must read on the pink as well.
  await page.route("**/api/cards/*", (route) => (route.request().method() === "DELETE" ? route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "has_payment", reason: "paid" }) }) : route.continue()));
  await row.getByRole("button", { name: /Delete/ }).click();
  await row.getByRole("group").getByRole("button", { name: "Delete", exact: true }).click();
  const problem = row.getByRole("alert");
  await expect(problem).toBeVisible();
  expect(await problem.evaluate(contrast, PANEL)).toBeGreaterThanOrEqual(4.5);
  expect(await problem.evaluate(contrast, DARKEST_PINK)).toBeGreaterThanOrEqual(4.5);
});

test("deleting answers 429 once its turns are used", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  for (let i = 0; i < 30; i++) expect((await remove(page.request, baseURL, crypto.randomUUID())).status(), `call ${i + 1}`).toBe(404);
  const refused = await remove(page.request, baseURL, crypto.randomUUID());
  expect(refused.status()).toBe(429);
  expect(Number(refused.headers()["retry-after"])).toBeGreaterThan(0);
});
