// Photo collage uploads: the builder's editor, the upload API, and the /assets route, against Postgres and a real bucket (MinIO).
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { assetPolicy, cardPrefix } from "../../packages/spec/src";
import { DRAFT_KEY, openDesign, readEngine } from "./helpers";
import { api, bodyOf, createCard as createAccountCard, expect, freshContext, seed, signUpViaApi, specFor, test } from "./accounts";
import { completedEvent, fakePay, sendWebhook, sessionIdFromUrl } from "./stripe";
import { bucket, collageSpec, deleteAsset, gifFrames, headOf, keyOf, makeGif, makeJpeg, makePng, readAsset, requestUpload, uploadFile } from "./photos";

const SHOTS = resolve("test-results/screenshots");

// Every card made here, so the bucket is left as found. The database goes with its schema, but the bucket outlives the run.
const made: string[] = [];
const createCard: typeof createAccountCard = async (...args) => {
  const card = await createAccountCard(...args);
  made.push(card.id);
  return card;
};
test.afterAll(async () => {
  for (const id of made) await bucket.deleteAssets(cardPrefix(id));
});
const MB = 1024 * 1024;

/** A signed-in buyer with one saved card, open in the builder with the photo collage chosen. */
async function startCollage(page: Page, baseURL: string | undefined) {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  await openDesign(page, `/design?card=${card.id}`);
  await page.getByRole("radio", { name: "Photo collage" }).check();
  return card;
}

const photos = (page: Page) => page.locator(".photos .photo");
const savedStatus = (page: Page) => expect(page.locator(".save-status")).toHaveText("Saved to your account");
const srcsOf = (page: Page) => photos(page).locator("img").evaluateAll((imgs) => imgs.map((i) => i.getAttribute("src")!));

/** Open the card's reward inside the preview and count the photos that actually loaded. */
const loadedInPreview = (page: Page) =>
  readEngine(
    page,
    () => {
      (window as any).HB.ui.unlockReward();
      return [...document.querySelectorAll<HTMLImageElement>("#collage-grid img")].filter((i) => i.complete && i.naturalWidth > 0).length;
    },
    null,
  );

test("pick a PNG, a JPEG and an animated GIF: they are shrunk, previewed, saved and still there after a reload", async ({ page, baseURL }) => {
  const card = await startCollage(page, baseURL);
  await expect(page.getByText("Add at least one photo")).toBeVisible();

  const png = makePng();
  const jpeg = await makeJpeg(page, 2400, 1200);
  const gif = makeGif();
  expect(gifFrames(gif)).toBe(2);
  await page.getByLabel("Add photos").setInputFiles([
    { name: "pink.png", mimeType: "image/png", buffer: png },
    { name: "sky.jpg", mimeType: "image/jpeg", buffer: jpeg },
    { name: "dance.gif", mimeType: "image/gif", buffer: gif },
  ]);
  await expect(photos(page)).toHaveCount(3);
  await savedStatus(page);

  const srcs = await srcsOf(page);
  const [pngSrc, jpgSrc, gifSrc] = srcs as [string, string, string];
  for (const [src, ext] of [[pngSrc, "png"], [jpgSrc, "jpg"], [gifSrc, "gif"]] as const) expect(src).toMatch(new RegExp(`^/assets/cards/${card.id}/[0-9a-f-]{36}\\.${ext}$`));

  // What reached the bucket: the GIF byte for byte, the JPEG redrawn smaller, the PNG a PNG.
  expect(await headOf(gifSrc)).toEqual({ bytes: gif.length, contentType: "image/gif" });
  expect((await headOf(jpgSrc))?.contentType).toBe("image/jpeg");
  expect((await headOf(jpgSrc))!.bytes).toBeLessThan(jpeg.length);
  expect((await headOf(pngSrc))?.contentType).toBe("image/png");
  const gifBack = Buffer.from(await (await page.request.get(gifSrc)).body());
  expect(gifBack.equals(gif)).toBe(true); // the redirect serves exactly what was uploaded, so it is still animated
  const size = await page.evaluate(
    (src) =>
      new Promise<[number, number]>((done) => {
        const img = new Image();
        img.onload = () => done([img.naturalWidth, img.naturalHeight]);
        img.src = src;
      }),
    jpgSrc,
  );
  expect(size).toEqual([1600, 800]); // 2400x1200 at most 1600 on the long side

  // The saved card has them, in order, with the alt text the buyer types.
  await page.getByLabel("Description of photo 2").fill("Sky over the lake");
  await savedStatus(page);
  const saved = await (await page.request.get(`/api/cards/${card.id}`)).json();
  expect(saved.spec.reward.items.map((i: { src: string }) => i.src)).toEqual(srcs);
  expect(saved.spec.reward.items[1].alt).toBe("Sky over the lake");

  // The preview draws all three, through /assets, with the owner's session.
  await expect.poll(() => loadedInPreview(page), { timeout: 20_000 }).toBe(3);

  // A reload brings the editor back with the photos, and the thumbnails load.
  await page.reload();
  await expect(photos(page)).toHaveCount(3);
  expect(await srcsOf(page)).toEqual(srcs);
  await expect(page.getByLabel("Description of photo 2")).toHaveValue("Sky over the lake");
  await expect.poll(() => photos(page).locator("img").evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  expect(await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toBeNull(); // photos never go through the browser draft

  // Reorder, wide, and the order survives a reload.
  await page.getByRole("button", { name: "Move photo 3 up" }).click();
  await page.getByRole("checkbox", { name: "Wide" }).first().check();
  await savedStatus(page);
  await page.reload();
  expect(await srcsOf(page)).toEqual([pngSrc, jpgSrc, gifSrc].toSpliced(2, 1).toSpliced(1, 0, gifSrc));
  await expect(page.getByRole("checkbox", { name: "Wide" }).first()).toBeChecked();

  // Pictures for a human look: the editor beside a preview that shows the photos, on a desktop and on a phone.
  mkdirSync(SHOTS, { recursive: true });
  const shoot = async (name: string) => {
    await page.getByLabel("Description of photo 1").scrollIntoViewIfNeeded();
    await expect.poll(() => loadedInPreview(page), { timeout: 20_000 }).toBe(3);
    await page.waitForTimeout(1500); // the polaroids drop in with a short animation
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  };
  await page.setViewportSize({ width: 1280, height: 900 });
  await shoot("collage-editor-desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  await shoot("collage-editor-phone");
});

test("a 6 MB file, an SVG and a HEIC photo are refused with a message, and nothing is uploaded", async ({ page, baseURL }) => {
  const card = await startCollage(page, baseURL);
  const input = page.getByLabel("Add photos");
  const alerts = page.locator(".transfers").getByRole("alert");

  await input.setInputFiles({ name: "big.gif", mimeType: "image/gif", buffer: Buffer.alloc(6 * MB, 7) });
  await expect(alerts.filter({ hasText: "over 5 MB" })).toBeVisible();

  await input.setInputFiles({ name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') });
  await expect(alerts.filter({ hasText: "Only JPEG, PNG, GIF and WebP" })).toBeVisible();

  await input.setInputFiles({ name: "IMG_0001.HEIC", mimeType: "image/heic", buffer: Buffer.from("heic") });
  await expect(alerts.filter({ hasText: "Convert it to JPEG first" })).toBeVisible();

  await input.setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not a png") });
  await expect(alerts.filter({ hasText: "could not be read" })).toBeVisible();

  await expect(alerts).toHaveCount(4);
  await expect(photos(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Dismiss" }).first().click();
  await expect(alerts).toHaveCount(3);

  // The server says the same, to a client that skips the checks.
  for (const [type, bytes, reason] of [["image/svg+xml", 100, "type"], ["image/png", assetPolicy.maxBytes + 1, "too-large"], ["image/png", 0, "empty"]] as const) {
    const res = await requestUpload(page.request, baseURL, card.id, { contentType: type, bytes });
    expect(await bodyOf(res)).toEqual({ status: 422, body: { error: "upload_refused", reason } });
  }
  expect(await bucket.deleteAssets(cardPrefix(card.id))).toBe(0); // nothing was ever stored
});

test("the photo section tells a signed-out or unsaved buyer what to do first", async ({ page, baseURL }) => {
  await openDesign(page);
  await expect(page.getByRole("radio", { name: "Photo collage" })).toBeDisabled();
  await expect(page.getByText("Sign in to add photos")).toBeVisible();

  await signUpViaApi(page.request, baseURL);
  await page.goto("/design");
  await expect(page.getByRole("radio", { name: "Photo collage" })).toBeDisabled();
  await expect(page.getByText("Save this draft to your account to add photos")).toBeVisible();
  await page.getByRole("button", { name: "Save to my account" }).click();
  await expect(page.getByRole("radio", { name: "Photo collage" })).toBeEnabled();
  await expect(page.getByText("Save this draft")).toHaveCount(0);
});

test("switching the reward keeps what was typed and what was uploaded", async ({ page, baseURL }) => {
  const card = await startCollage(page, baseURL);
  await page.getByLabel("Add photos").setInputFiles({ name: "pink.png", mimeType: "image/png", buffer: makePng() });
  await expect(photos(page)).toHaveCount(1);
  await savedStatus(page);

  await page.getByRole("radio", { name: "Letter" }).check();
  await page.getByLabel("Paragraph 1").fill("Dear Maya, a real letter.");
  await savedStatus(page);
  expect((await (await page.request.get(`/api/cards/${card.id}`)).json()).spec.reward.kind).toBe("letter");

  await page.getByRole("radio", { name: "Photo collage" }).check();
  await expect(photos(page)).toHaveCount(1); // the photo is still in the bucket, and comes back
  await savedStatus(page);
  expect((await (await page.request.get(`/api/cards/${card.id}`)).json()).spec.reward.kind).toBe("collage");
  await page.getByRole("radio", { name: "Letter" }).check();
  await expect(page.getByLabel("Paragraph 1")).toHaveValue("Dear Maya, a real letter.");
});

test("removing a photo deletes its object, but only once the saved card no longer shows it", async ({ page, baseURL }) => {
  const card = await startCollage(page, baseURL);
  await page.getByLabel("Add photos").setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: makePng(40, 30, [255, 0, 0]) },
    { name: "b.png", mimeType: "image/png", buffer: makePng(40, 30, [0, 0, 255]) },
  ]);
  await expect(photos(page)).toHaveCount(2);
  await savedStatus(page);
  const [first, second] = (await srcsOf(page)) as [string, string];
  expect(await headOf(first)).not.toBeNull();

  await page.getByRole("button", { name: "Remove photo 1" }).click();
  await expect(photos(page)).toHaveCount(1);
  await expect.poll(() => headOf(first), { timeout: 15_000 }).toBeNull(); // saved without it, then deleted
  expect(await headOf(second)).not.toBeNull();
  await page.reload();
  expect(await srcsOf(page)).toEqual([second]);

  // The last photo cannot leave the saved card (a collage needs one), so its object stays until the card changes.
  await page.getByRole("button", { name: "Remove photo 1" }).click();
  await expect(photos(page)).toHaveCount(0);
  await page.waitForTimeout(2500); // longer than the autosave pause: if anything were going to delete it, it would have
  expect(await headOf(second)).not.toBeNull();
  const saved = await (await page.request.get(`/api/cards/${card.id}`)).json();
  expect(saved.spec.reward.items).toHaveLength(1); // the saved card still shows it

  await page.getByRole("radio", { name: "Letter" }).check(); // a valid card again: saved, then the photo goes
  await expect.poll(() => headOf(second), { timeout: 15_000 }).toBeNull();
});

test("a card's photos are its owner's until it is paid, then anyone's until it is refunded", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  const src = await uploadFile(page.request, baseURL, card.id, makePng(), "image/png");
  const put = await api(page.request, baseURL).put(card.id, collageSpec("Maya", [src]));
  expect(put.status()).toBe(200);

  const stranger = await freshContext(browser, baseURL);
  await signUpViaApi(stranger.request, baseURL, "Stranger");
  const visitor = await freshContext(browser, baseURL);

  // Unpaid: the owner is redirected to the bucket, everyone else gets the same 404 as for a key that does not exist.
  const mine = await readAsset(page.request, src);
  expect(mine.status()).toBe(302);
  expect(mine.headers()["cache-control"]).toBe("private, no-store");
  const target = new URL(mine.headers()["location"]!);
  expect(target.searchParams.get("X-Amz-Expires")).toBe("60");
  expect(target.pathname).toBe(`/${process.env.S3_BUCKET ?? "hbm-assets"}/${keyOf(src)}`);
  expect((await fetch(target)).status).toBe(200);
  const nothing = await readAsset(visitor.request, `/assets/cards/${card.id}/${crypto.randomUUID()}.png`);
  const noOne = await readAsset(visitor.request, src);
  const other = await readAsset(stranger.request, src);
  expect(noOne.status()).toBe(404);
  expect(other.status()).toBe(404);
  expect(await noOne.text()).toBe(await nothing.text());
  expect(noOne.headers()["location"]).toBeUndefined();
  expect((await fetch(`${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET}/${keyOf(src)}`)).status).toBe(403); // the bucket itself is private

  // Pay: the card page's own images load for a visitor with no account.
  seed("pay", card.id);
  expect((await readAsset(visitor.request, src)).status()).toBe(302);
  const view = await visitor.newPage();
  await view.goto(`/c/${card.slug}`);
  await view.waitForFunction(() => Boolean((window as any).HB?.game));
  await view.evaluate(() => (window as any).HB.ui.unlockReward());
  await expect(view.locator("#collage-grid img")).toHaveCount(1);
  await expect.poll(() => view.locator("#collage-grid img").evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

  // Refund: the page and the image are both gone for a visitor, and the owner can still see their own.
  seed("refund", card.id);
  expect((await readAsset(visitor.request, src)).status()).toBe(404);
  expect((await readAsset(stranger.request, src)).status()).toBe(404);
  expect((await visitor.request.get(`/c/${card.slug}`)).status()).toBe(404);
  expect((await readAsset(page.request, src)).status()).toBe(302);
});

test("a card with photos goes through checkout, gets paid, and its link shows the photos", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  const src = await uploadFile(page.request, baseURL, card.id, makePng(), "image/png");
  expect((await api(page.request, baseURL).put(card.id, collageSpec("Maya", [src]))).status()).toBe(200);

  // An edit inside the autosave pause: checkout must save it, collage and all, before it asks Stripe for a session.
  await openDesign(page, `/design?card=${card.id}`);
  await expect(photos(page)).toHaveCount(1);
  await page.getByLabel("Name", { exact: true }).fill("Maya R");
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  await page.waitForURL(/\/pay\/cs_test_/);
  const sessionId = sessionIdFromUrl(page.url());
  await expect(page.locator("#product")).toHaveText("Pixel card for Maya R");
  const saved = await (await api(page.request, baseURL).get(card.id)).json();
  expect(saved.spec.recipient.name).toBe("Maya R");
  expect(saved.spec.reward.items.map((i: { src: string }) => i.src)).toEqual([src]);

  const visitor = await freshContext(browser, baseURL);
  expect((await readAsset(visitor.request, src)).status()).toBe(404); // unpaid: only the owner sees the photo

  await fakePay(page.request, sessionId);
  const hook = await sendWebhook(page.request, "checkout.session.completed", completedEvent(sessionId));
  expect(await bodyOf(hook)).toEqual({ status: 200, body: { received: true, outcome: "settled" } });

  const view = await visitor.newPage();
  expect((await view.goto(`/c/${card.slug}`))!.status()).toBe(200);
  await view.waitForFunction(() => Boolean((window as any).HB?.game));
  await view.evaluate(() => (window as any).HB.ui.unlockReward());
  await expect(view.locator("#collage-grid img")).toHaveCount(1);
  await expect(view.locator("#collage-grid img")).toHaveAttribute("src", src);
  await expect.poll(() => view.locator("#collage-grid img").evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await visitor.close();
});

test("the upload route takes only a tiny body: 413 over 1 KB", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  const res = await requestUpload(page.request, baseURL, card.id, { contentType: "image/png", bytes: 100, padding: "x".repeat(2048) });
  expect(await bodyOf(res)).toEqual({ status: 413, body: { error: "payload_too_large" } });
  expect((await requestUpload(page.request, baseURL, card.id, { contentType: "image/png", bytes: 100 })).status()).toBe(200);
});

test("a second user cannot put card A's photo in card B, or in a new card, or touch card A's uploads", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const a = await createCard(page.request, baseURL, specFor("Alice"));
  const photoA = await uploadFile(page.request, baseURL, a.id, makePng(), "image/png");

  const other = await freshContext(browser, baseURL);
  await signUpViaApi(other.request, baseURL, "Bob");
  const bob = api(other.request, baseURL);
  const b = await createCard(other.request, baseURL, specFor("Bob"));

  const steal = await bob.put(b.id, collageSpec("Bob", [photoA]));
  expect(await bodyOf(steal)).toEqual({ status: 422, body: { error: "invalid_spec", issues: [{ path: "reward.items.0.src", message: "this photo belongs to another card" }] } });
  expect((await (await other.request.get(`/api/cards/${b.id}`)).json()).spec.reward.kind).toBe("letter"); // B is unchanged

  // Also refused when B owns a photo of its own next to it, and when the new card is created with it.
  const photoB = await uploadFile(other.request, baseURL, b.id, makePng(), "image/png");
  expect((await bob.put(b.id, collageSpec("Bob", [photoB, photoA]))).status()).toBe(422);
  expect((await bob.put(b.id, collageSpec("Bob", [photoB]))).status()).toBe(200);
  expect((await bob.post(collageSpec("Bob", [photoA]))).status()).toBe(422);
  expect((await bob.post(collageSpec("Bob", [photoB]))).status()).toBe(422); // a card that does not exist yet owns nothing

  // A's own card: not Bob's to upload to, delete from, or read.
  expect((await requestUpload(other.request, baseURL, a.id, { contentType: "image/png", bytes: 10 })).status()).toBe(404);
  expect((await deleteAsset(other.request, baseURL, a.id, photoA)).status()).toBe(404);
  expect(await headOf(photoA)).not.toBeNull();
  expect((await readAsset(other.request, photoA)).status()).toBe(404);

  // A photo that was never uploaded, and a key under B's own card that nobody uploaded, are refused too.
  const ghost = `/assets/cards/${b.id}/${crypto.randomUUID()}.png`;
  expect(await bodyOf(await bob.put(b.id, collageSpec("Bob", [ghost])))).toEqual({ status: 422, body: { error: "invalid_spec", issues: [{ path: "reward.items.0.src", message: "this photo was not uploaded" }] } });

  // Requests that are not from a signed-in browser on this site.
  const anon = await freshContext(browser, baseURL);
  expect((await requestUpload(anon.request, baseURL, a.id, { contentType: "image/png", bytes: 10 })).status()).toBe(401);
  expect((await page.request.post(`/api/cards/${a.id}/assets`, { headers: { origin: "https://evil.example", "content-type": "application/json" }, data: "{}" })).status()).toBe(403);
  expect((await page.request.post(`/api/cards/${a.id}/assets`, { headers: { origin: new URL(baseURL!).origin, "content-type": "text/plain" }, data: "{}" })).status()).toBe(415);
});

test("inside its edit window a paid card still takes photos", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  seed("pay", card.id, 6); // paid six days ago: one day of the window is left
  const src = await uploadFile(page.request, baseURL, card.id, makePng(), "image/png");
  expect((await api(page.request, baseURL).put(card.id, collageSpec("Maya", [src]))).status()).toBe(200);
});

test("after the window closes: uploads and deletes get 409, saves of new photos too, and the form is read-only", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  const src = await uploadFile(page.request, baseURL, card.id, makePng(), "image/png");
  const spare = await uploadFile(page.request, baseURL, card.id, makePng(), "image/png");
  expect((await api(page.request, baseURL).put(card.id, collageSpec("Maya", [src]))).status()).toBe(200);

  seed("pay", card.id, 8);
  expect(await bodyOf(await requestUpload(page.request, baseURL, card.id, { contentType: "image/png", bytes: 10 }))).toEqual({ status: 409, body: { error: "closed", reason: "closed" } });
  expect((await deleteAsset(page.request, baseURL, card.id, spare)).status()).toBe(409);
  expect((await api(page.request, baseURL).put(card.id, collageSpec("Maya", [src, spare]))).status()).toBe(409);
  expect(await headOf(spare)).not.toBeNull(); // the refused delete left it

  await openDesign(page, `/design?card=${card.id}`);
  await expect(page.locator(".save-status")).toContainText("final");
  await expect(page.getByLabel("Add photos")).toBeDisabled();
  await expect(photos(page)).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Remove photo 1" })).toBeDisabled();
});
