// Making a copy of a card from My Cards: what the buyer gets, what must not come along, and the cards that cannot be copied.
import type { APIRequestContext, Locator } from "@playwright/test";
import { bodyOf, createCard, expect, freshContext, seed, signUpViaApi, specFor, test } from "./accounts";
import { collageSpec, headOf, keyOf, makePng, uploadFile } from "./photos";

const origin = (baseURL: string | undefined) => new URL(baseURL!).origin;
const headers = (baseURL: string | undefined) => ({ origin: origin(baseURL), "content-type": "application/json" });
const copyOf = (request: APIRequestContext, baseURL: string | undefined, id: string) => request.post(`/api/cards/${id}/copy`, { headers: headers(baseURL) });
const rowOf = (page: import("@playwright/test").Page, name: string) => page.locator(".card-row", { hasText: name });
const DARKEST_PINK = "#ff94bb"; // the darkest pink of the page behind the cards
const CREAM = "#fff9eb"; // the card row

/** WCAG contrast of an element's text on `background`. */
const contrast = (el: Element, background: string) => {
  const light = (colour: string) => {
    const c = document.createElement("canvas").getContext("2d")!;
    c.fillStyle = colour;
    c.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [light(getComputedStyle(el).color), light(background)].sort((a, b) => b - a) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

async function cardWithPhoto(request: APIRequestContext, baseURL: string | undefined, name: string, extra: Record<string, unknown> = {}) {
  const card = await createCard(request, baseURL, specFor(name));
  const src = await uploadFile(request, baseURL, card.id, makePng(), "image/png");
  const spec = { ...collageSpec(name, [src]), ...extra };
  expect((await request.put(`/api/cards/${card.id}`, { headers: headers(baseURL), data: JSON.stringify(spec) })).status()).toBe(200);
  return { ...card, src };
}
const specOf = async (request: APIRequestContext, id: string) => (await (await request.get(`/api/cards/${id}`)).json()) as { spec: any; editState: { kind: string } };

test("Make a copy of a paid card gives a new draft with the same photo and an empty name, and the first card stays as it was", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const source = await cardWithPhoto(page.request, baseURL, "Mia", { lock: { opensOn: "2027-05-05", password: { match: "exact", hint: "the pet", hash: 1234 } } });
  seed("pay", source.id);
  await page.goto("/dashboard");
  await rowOf(page, "Mia").getByRole("button", { name: /Make a copy/ }).click();
  await page.waitForURL(/\/design\?card=/);
  const copyId = new URL(page.url()).searchParams.get("card")!;
  expect(copyId).not.toBe(source.id);

  await expect(page.locator("#name")).toHaveValue(""); // the next thing to fill in
  const copy = await specOf(page.request, copyId);
  expect(copy.editState.kind).toBe("draft");
  expect(copy.spec.lock).toEqual({ opensOn: null, password: null });
  expect(copy.spec.scenery).toBe("meadow");
  expect(copy.spec.message.body).toBe("Cake, naps and zoomies.");
  expect(copy.spec.reward.items).toHaveLength(1);
  expect(copy.spec.reward.items[0].alt).toBe("Photo 1");
  const copiedSrc = copy.spec.reward.items[0].src as string;
  expect(copiedSrc).not.toBe(source.src);
  expect(keyOf(copiedSrc).startsWith(`cards/${copyId}/`)).toBe(true); // its own file, under its own card
  expect(await headOf(copiedSrc)).not.toBeNull();

  const first = await specOf(page.request, source.id); // the card that was copied is untouched
  expect(first.editState.kind).toBe("open");
  expect(first.spec.recipient.name).toBe("Mia");
  expect(first.spec.lock.opensOn).toBe("2027-05-05");

  await page.goto("/dashboard");
  await expect(page.locator(".card-row")).toHaveCount(2);
  await expect(page.locator(".card-row", { hasText: "Mia" }).locator(".card-state")).toHaveText("Sent");
  await expect(page.locator(".card-row").filter({ hasNotText: "Mia" }).locator(".card-state")).toHaveText("Draft");

  // Deleting the copy takes only its own files.
  const row = page.locator(".card-row").filter({ hasNotText: "Mia" });
  await row.getByRole("button", { name: /Delete/ }).click();
  await row.getByRole("group").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator(".card-row")).toHaveCount(1);
  expect(await headOf(copiedSrc)).toBeNull();
  expect(await headOf(source.src)).not.toBeNull();
});

test("a draft, a letter card and a refunded card can be copied too, and the card has one pink main button", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const draft = await createCard(page.request, baseURL, specFor("Sam", "A line of mine."));
  const refunded = await createCard(page.request, baseURL, specFor("Leo"));
  seed("pay", refunded.id);
  seed("refund", refunded.id);
  await page.goto("/dashboard");
  await expect(rowOf(page, "Sam").getByRole("button", { name: /Make a copy/ })).toBeVisible();
  await expect(rowOf(page, "Leo").getByRole("button", { name: /Make a copy/ })).toBeVisible();
  // One pink main button for each card: the links are quiet and are not buttons of that kind.
  for (const name of ["Sam", "Leo"]) await expect(rowOf(page, name).locator(".btn-pink")).toHaveCount(1);

  const made = await copyOf(page.request, baseURL, draft.id);
  expect(made.status()).toBe(201);
  const { id } = (await made.json()) as { id: string };
  const copy = await specOf(page.request, id);
  expect(copy.spec.recipient.name).toBe("");
  expect(copy.spec.reward.paragraphs).toEqual(["A line of mine."]);
  expect((await copyOf(page.request, baseURL, refunded.id)).status()).toBe(201);
});

test("a card that cannot be read cannot be copied, and an unpaid one can still be deleted", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const unpaid = await createCard(page.request, baseURL, specFor("Sam"));
  const paid = await createCard(page.request, baseURL, specFor("Mia"));
  seed("pay", paid.id);
  seed("corrupt", unpaid.id);
  seed("corrupt", paid.id);
  await page.goto("/dashboard");
  await expect(page.locator(".card-row")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /Make a copy/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Delete/ })).toHaveCount(1); // the unpaid one only
  for (const id of [unpaid.id, paid.id]) {
    const answer = await bodyOf(await copyOf(page.request, baseURL, id));
    expect(answer.status).toBe(409);
    expect(answer.body).toEqual({ error: "cannot_copy", reason: "unreadable" });
  }
  await page.getByRole("button", { name: /Delete/ }).click();
  await page.getByRole("group").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator(".card-row")).toHaveCount(1);
});

test("someone else's card answers like an unknown one, and nothing is made", async ({ page, baseURL, browser }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await cardWithPhoto(page.request, baseURL, "Sam");
  const other = await freshContext(browser, baseURL);
  await signUpViaApi(other.request, baseURL);
  const theirs = await bodyOf(await copyOf(other.request, baseURL, card.id));
  const unknown = await bodyOf(await copyOf(other.request, baseURL, crypto.randomUUID()));
  expect(theirs).toEqual({ status: 404, body: { error: "not_found" } });
  expect(theirs).toEqual(unknown);
  const signedOut = await freshContext(browser, baseURL);
  expect((await copyOf(signedOut.request, baseURL, card.id)).status()).toBe(401);
  expect((await signedOut.request.post(`/api/cards/${card.id}/copy`, { headers: { "content-type": "application/json" } })).status()).toBe(403); // no Origin
  await other.close();
  await signedOut.close();
  await page.goto("/dashboard");
  await expect(page.locator(".card-row")).toHaveCount(1);
});

test("two copies at the same moment make two cards, each with its own file", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await cardWithPhoto(page.request, baseURL, "Sam");
  const answers = await Promise.all([copyOf(page.request, baseURL, card.id), copyOf(page.request, baseURL, card.id)]);
  expect(answers.map((a) => a.status())).toEqual([201, 201]);
  const ids = await Promise.all(answers.map(async (a) => ((await a.json()) as { id: string }).id));
  const srcs = await Promise.all(ids.map(async (id) => (await specOf(page.request, id)).spec.reward.items[0].src as string));
  expect(new Set([card.src, ...srcs]).size).toBe(3);
  for (const src of srcs) expect(await headOf(src)).not.toBeNull();
});

test("when a copy is refused, the buyer reads why in words, and Make a copy works again", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  await page.goto("/dashboard");
  const row = rowOf(page, "Sam");
  await page.route(`**/api/cards/${card.id}/copy`, (route) => route.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ error: "upload_refused", reason: "quota" }) }));
  await row.getByRole("button", { name: /Make a copy/ }).click();
  await expect(row.getByRole("alert")).toHaveText("There is not enough room for a copy of the photos. Delete a card you don't need, then try again.");
  await page.unroute(`**/api/cards/${card.id}/copy`);
  await page.route(`**/api/cards/${card.id}/copy`, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "try_again" }) }));
  await row.getByRole("button", { name: /Make a copy/ }).click();
  await expect(row.getByRole("alert")).toHaveText("That did not work. Please try again.");
  await page.unroute(`**/api/cards/${card.id}/copy`);
  await row.getByRole("button", { name: /Make a copy/ }).click();
  await page.waitForURL(/\/design\?card=/);
  await page.goto("/dashboard");
  await expect(page.locator(".card-row")).toHaveCount(2); // one try that worked, none half made
});

test("the link is easy to read and 44 px at 390 and 320 wide", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  await createCard(page.request, baseURL, specFor("Sam"));
  await page.goto("/dashboard");
  const link = rowOf(page, "Sam").getByRole("button", { name: /Make a copy/ });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const box = (await link.boundingBox())!;
    expect(box.height, `${width}px height`).toBeGreaterThanOrEqual(44);
    expect(box.width, `${width}px width`).toBeGreaterThanOrEqual(44);
    expect(await link.evaluate(contrast, CREAM)).toBeGreaterThanOrEqual(4.5);
    expect(await link.evaluate(contrast, DARKEST_PINK)).toBeGreaterThanOrEqual(4.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  // The error line must read on its panel and on the pink.
  await page.route("**/api/cards/*/copy", (route) => route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "cannot_copy", reason: "photos_missing" }) }));
  await link.click();
  const problem: Locator = rowOf(page, "Sam").getByRole("alert");
  await expect(problem).toHaveText("Some photos or clips of this card are missing, so it can't be copied.");
  expect(await problem.evaluate(contrast, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  expect(await problem.evaluate(contrast, DARKEST_PINK)).toBeGreaterThanOrEqual(4.5);
});

test("copying answers 429 once its turns are used", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  for (let i = 0; i < 20; i++) expect((await copyOf(page.request, baseURL, crypto.randomUUID())).status(), `call ${i + 1}`).toBe(404);
  const refused = await copyOf(page.request, baseURL, crypto.randomUUID());
  expect(refused.status()).toBe(429);
  expect(Number(refused.headers()["retry-after"])).toBeGreaterThan(0);
});
