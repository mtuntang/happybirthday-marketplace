// Photo collage uploads: the builder's editor, the upload API, and the /assets route, against Postgres and a real bucket (MinIO).
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { crc32 } from "node:zlib";
import type { Page } from "@playwright/test";
import { assetPolicy, cardPrefix } from "../../packages/spec/src";
import { DRAFT_KEY, openDesign, readEngine } from "./helpers";
import { api, bodyOf, createCard as createAccountCard, expect, freshContext, seed, signUpViaApi, specFor, test } from "./accounts";
import { completedEvent, fakePay, sendWebhook, sessionIdFromUrl } from "./stripe";
import { bucket, collageSpec, deleteAsset, gifFrames, headOf, keyOf, makeGif, makeJpeg, makePng, readAsset, requestUpload, uploadFile, clipFile, withoutEncoder, zipEntries } from "./photos";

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
  await page.getByRole("radio", { name: "Photos & clips" }).check();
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

test("pick a PNG, a JPEG and an animated GIF: they are shrunk, previewed, saved and still there after a reload", { tag: "@safari" }, async ({ page, baseURL }) => {
  const card = await startCollage(page, baseURL);
  await expect(page.getByText("Hide photos and short clips behind the party")).toBeVisible();
  await expect(page.locator(".beats li")).toHaveText([/^1Add photos and clips, and pick the best moment of a video, up to 15 seconds\.$/, /^2They play the party\.$/, /^3It all unlocks at the end, and they can keep it\.$/]);

  const png = makePng();
  const jpeg = await makeJpeg(page, 2400, 1200);
  const gif = makeGif();
  expect(gifFrames(gif)).toBe(2);
  await page.getByLabel("Add photos & clips").setInputFiles([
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
  const input = page.getByLabel("Add photos & clips");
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
  for (const [type, bytes, reason] of [["image/svg+xml", 100, "type"], ["image/png", assetPolicy.limits.image.maxBytes + 1, "too-large"], ["image/png", 0, "empty"]] as const) {
    const res = await requestUpload(page.request, baseURL, card.id, { contentType: type, bytes });
    expect(await bodyOf(res)).toEqual({ status: 422, body: { error: "upload_refused", reason } });
  }
  expect(await bucket.deleteAssets(cardPrefix(card.id))).toBe(0); // nothing was ever stored
});

test("Photos & clips is pickable signed out, explains the loop, and sends the buyer to sign in", async ({ page }) => {
  await openDesign(page);
  const option = page.getByRole("radio", { name: "Photos & clips" });
  await expect(option).toBeEnabled();
  await expect(page.getByText("Hide up to 24 photos and short clips.")).toBeVisible(); // said before the buyer picks it

  await option.check();
  await expect(page.locator(".beats li")).toHaveCount(3);
  await expect(page.getByRole("link", { name: "Sign in", exact: true }).last()).toHaveAttribute("href", "/sign-in?next=/design");
  await expect(page.getByRole("link", { name: "Sign up" }).last()).toHaveAttribute("href", "/sign-up?next=/design");
  await expect(page.getByLabel("Add photos & clips")).toHaveCount(0); // nothing can be uploaded to a draft with no account

  await page.getByLabel("Name", { exact: true }).fill("Maya R"); // the form and the preview keep working
  await page.getByRole("radio", { name: "Letter" }).check();
  await expect(page.getByLabel("Paragraph 1")).toBeVisible();
});

test("picking Photos & clips with an unsaved draft saves the draft and opens the editor", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  await page.goto("/design");
  await expect(page.getByRole("button", { name: "Save to my account" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Maya R");

  await page.getByRole("radio", { name: "Photos & clips" }).check();
  await expect(page).toHaveURL(/\/design\?card=[0-9a-f-]{36}/);
  const id = new URL(page.url()).searchParams.get("card")!;
  made.push(id);
  await expect(page.getByLabel("Add photos & clips")).toBeEnabled();
  await expect(page.getByRole("radio", { name: "Photos & clips" })).toBeChecked();
  await expect(page.getByRole("button", { name: "Save to my account" })).toHaveCount(0);
  const saved = await (await page.request.get(`/api/cards/${id}`)).json();
  expect(saved.spec.recipient.name).toBe("Maya R"); // the draft they had is what was saved
  expect(saved.spec.reward.kind).toBe("letter"); // the collage joins it with the first file

  await page.reload();
  await expect(page.getByRole("radio", { name: "Letter" })).toBeChecked();
});

test("picking it with a draft that has errors says why and saves nothing", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  await page.goto("/design");
  await page.getByLabel("Name", { exact: true }).fill("Maya ~"); // the pixel font cannot draw it, so the draft is invalid
  await page.getByRole("radio", { name: "Photos & clips" }).click(); // not .check(): the pick is refused, so the radio goes back
  await expect(page.getByRole("alert").filter({ hasText: "Fix the fields marked above first" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Letter" })).toBeChecked();
  await expect(page.getByRole("button", { name: "Save to my account" })).toBeVisible();
});

test("a browser that cannot cut video still adds a clip that fits: played, rewritten without its tags, shown with a play badge and saved", async ({ page, baseURL }) => {
  await withoutEncoder(page);
  const card = await startCollage(page, baseURL);
  const clip = clipFile("clip-3s.webm");
  await page.getByLabel("Add photos & clips").setInputFiles([
    { name: "pink.png", mimeType: "image/png", buffer: makePng() },
    { name: "dance.webm", mimeType: "video/webm", buffer: clip },
  ]);
  await expect(photos(page)).toHaveCount(2);
  await savedStatus(page);

  const [pngSrc, clipSrc] = (await photos(page).locator("img, video").evaluateAll((els) => els.map((e) => e.getAttribute("src")!))) as [string, string];
  expect(clipSrc).toMatch(new RegExp(`^/assets/cards/${card.id}/[0-9a-f-]{36}\\.webm#t=0\\.1$`));
  const stored = await headOf(clipSrc.replace(/#.*/, "")); // copied into a fresh WebM with no tags, never re-encoded
  expect(stored?.contentType).toBe("video/webm");
  expect(stored?.bytes).toBeGreaterThan(clip.length * 0.8);
  expect(stored?.bytes).toBeLessThan(clip.length * 1.2);
  await expect(page.getByLabel("Description of clip 2")).toBeVisible();
  await expect(photos(page).nth(1).locator(".play-badge")).toBeVisible();
  await expect(photos(page).nth(0).locator(".play-badge")).toHaveCount(0);
  await expect.poll(() => photos(page).nth(1).locator("video").evaluate((v) => (v as HTMLVideoElement).videoWidth)).toBe(160); // the thumbnail decoded a frame
  await page.getByRole("button", { name: "Move clip 2 up" }).click();
  await expect.poll(async () => (await (await page.request.get(`/api/cards/${card.id}`)).json()).spec.reward.items[0].src).toBe(clipSrc.replace(/#.*/, ""));
  await page.reload();
  await expect(page.getByLabel("Description of clip 1")).toBeVisible();
  expect(pngSrc).toContain(".png");
});

test("a photo, GIF or clip that is already on the card is refused, also when it was saved again or the page was opened again", async ({ page, baseURL }) => {
  await withoutEncoder(page);
  await startCollage(page, baseURL);
  const input = page.getByLabel("Add photos & clips");
  const refused = page.locator(".transfers").getByRole("alert");
  const sky = await makeJpeg(page, 2400, 1200);
  const skyAgain = await makeJpeg(page, 1200, 600); // the same picture in another file
  const clip = { name: "dance.webm", mimeType: "video/webm", buffer: clipFile("clip-3s.webm") };
  const gif = { name: "dance.gif", mimeType: "image/gif", buffer: makeGif() };
  await input.setInputFiles([
    { name: "sky.jpg", mimeType: "image/jpeg", buffer: sky },
    { name: "sky-copy.jpg", mimeType: "image/jpeg", buffer: skyAgain },
    { name: "pink.png", mimeType: "image/png", buffer: makePng() },
    gif, gif, clip, clip,
  ]);
  await expect(refused).toHaveText(["This photo is already on the card.", "This photo is already on the card.", "This clip is already on the card."], { timeout: 30_000 });
  await expect(photos(page)).toHaveCount(4);
  await savedStatus(page);

  await page.reload();
  await expect(photos(page)).toHaveCount(4);
  await input.setInputFiles([{ name: "sky-copy.jpg", mimeType: "image/jpeg", buffer: skyAgain }, gif, clip]);
  await expect(refused).toHaveText(["This photo is already on the card.", "This photo is already on the card.", "This clip is already on the card."], { timeout: 30_000 });
  await expect(photos(page)).toHaveCount(4);

  await page.getByRole("button", { name: "Remove photo 1" }).click(); // once it is off the card, it can go on again
  await expect(photos(page)).toHaveCount(3);
  await input.setInputFiles({ name: "sky.jpg", mimeType: "image/jpeg", buffer: sky });
  await expect(photos(page)).toHaveCount(4);
});

test("the 11th video is refused with a reason, and the photo picked with it is still added", async ({ page, baseURL }) => {
  await withoutEncoder(page);
  const card = await startCollage(page, baseURL);
  const clip = clipFile("clip-3s.webm");
  const srcs: string[] = [];
  for (let i = 0; i < assetPolicy.maxVideosPerCard; i++) srcs.push(await uploadFile(page.request, baseURL, card.id, clip, "video/webm"));
  expect((await api(page.request, baseURL).put(card.id, collageSpec("Maya", srcs))).status()).toBe(200);
  await page.reload();
  await expect(photos(page)).toHaveCount(assetPolicy.maxVideosPerCard);
  await page.getByLabel("Add photos & clips").setInputFiles([
    { name: "one-more.webm", mimeType: "video/webm", buffer: clipFile("clip-12s.webm") },
    { name: "pink.png", mimeType: "image/png", buffer: makePng() },
  ]);
  await expect(photos(page)).toHaveCount(assetPolicy.maxVideosPerCard + 1, { timeout: 30_000 });
  await expect(photos(page).locator("video")).toHaveCount(assetPolicy.maxVideosPerCard);
  await expect(page.locator(".transfers").getByRole("alert")).toHaveText([/at most 10 videos/]);
});

test("with no way to cut, a clip over 15 s or that the browser cannot play is refused with the way out", async ({ page, baseURL }) => {
  await withoutEncoder(page);
  const card = await startCollage(page, baseURL);
  const input = page.getByLabel("Add photos & clips");
  const alerts = page.locator(".transfers").getByRole("alert");

  await input.setInputFiles({ name: "long.webm", mimeType: "video/webm", buffer: clipFile("clip-20s.webm") });
  await expect(alerts.filter({ hasText: "This browser can't cut videos. It can add a clip of up to 15 seconds and 25 MB" })).toBeVisible();

  // a video over 25 MB is read now, because only the cut part is uploaded; this one is not a video, so it fails on playing
  await input.setInputFiles({ name: "huge.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(26 * MB, 7) });
  await expect(alerts.filter({ hasText: "This video can't be played in this browser" })).toHaveCount(1);

  await input.setInputFiles({ name: "broken.mp4", mimeType: "video/mp4", buffer: Buffer.from("not a video at all") });
  await expect(alerts.filter({ hasText: "This video can't be played in this browser" })).toHaveCount(2);

  await input.setInputFiles({ name: "movie.avi", mimeType: "video/x-msvideo", buffer: Buffer.from("avi") });
  await expect(alerts.filter({ hasText: "Only MP4, WebM and MOV clips" })).toBeVisible();

  await expect(alerts).toHaveCount(4);
  await expect(photos(page)).toHaveCount(0);

  // The server still holds the byte limit for a client that skips the browser's checks. It cannot measure seconds.
  const over = await requestUpload(page.request, baseURL, card.id, { contentType: "video/mp4", bytes: assetPolicy.limits.video.maxBytes + 1 });
  expect(await bodyOf(over)).toEqual({ status: 422, body: { error: "upload_refused", reason: "too-large" } });
  expect((await requestUpload(page.request, baseURL, card.id, { contentType: "video/mp4", bytes: 6 * MB })).status()).toBe(200); // past a photo's 5 MB
  expect((await requestUpload(page.request, baseURL, card.id, { contentType: "image/png", bytes: 6 * MB })).status()).toBe(422);
  expect(await bucket.deleteAssets(cardPrefix(card.id))).toBe(0);
});

/** Save the moving print and read what matters from the file: size, frames, and the block that makes it loop. */
async function saveGif(view: Page) {
  const saved = view.waitForEvent("download", { timeout: 45_000 });
  await view.getByRole("button", { name: "Save GIF" }).click();
  const download = await saved;
  const file = readFileSync((await download.path())!);
  expect(file.subarray(0, 6).toString("latin1")).toBe("GIF89a");
  await expect(view.getByRole("button", { name: "Save GIF" })).toBeEnabled();
  const controls = file.toString("latin1").match(/\x21\xf9\x04[\s\S]{4}\x00\x2c/g) ?? []; // one before each frame
  return { file, name: download.suggestedFilename(), width: file.readUInt16LE(6), height: file.readUInt16LE(8), frames: controls.length, loops: file.includes("NETSCAPE2.0\x03\x01\x00\x00", 0, "latin1") };
}

/**
 * How a saved GIF moves, in brightness (0 to 255): how far its brightest frame is above the usual one, the usual change from one
 * frame to the next, and the change from the last frame back to the first. Null in a browser that cannot take a GIF apart.
 */
const motionOf = (view: Page, file: Buffer) =>
  view.evaluate(async (base64) => {
    if (typeof ImageDecoder === "undefined") return null;
    const decoder = new ImageDecoder({ type: "image/gif", data: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) });
    await Promise.all([decoder.tracks.ready, decoder.completed]);
    const frames: Uint8ClampedArray[] = [];
    for (let i = 0; i < decoder.tracks.selectedTrack!.frameCount; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      const x = new OffscreenCanvas(image.displayWidth, image.displayHeight).getContext("2d")!;
      x.drawImage(image, 0, 0);
      image.close();
      frames.push(x.getImageData(0, 0, x.canvas.width, x.canvas.height).data);
    }
    const middle = (all: number[]) => all.toSorted((a, b) => a - b)[all.length >> 1]!;
    const light = frames.map((f) => f.reduce((sum, v) => sum + v, 0) / f.length);
    const steps = frames.map((f, i) => { const next = frames[(i + 1) % frames.length]!; return f.reduce((sum, v, p) => sum + Math.abs(v - next[p]!), 0) / f.length; });
    return { flash: Math.max(...light) - middle(light), step: middle(steps), loop: steps.at(-1)! };
  }, file.toString("base64"));

/** A paid card of Maya's whose collage is a PNG, a clip and a GIF, in that order. */
async function paidCollage(page: Page, baseURL: string | undefined) {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  const png = makePng();
  const clip = clipFile("clip-3s.webm");
  const gif = makeGif();
  const srcs = [await uploadFile(page.request, baseURL, card.id, png, "image/png"), await uploadFile(page.request, baseURL, card.id, clip, "video/webm"), await uploadFile(page.request, baseURL, card.id, gif, "image/gif")];
  expect((await api(page.request, baseURL).put(card.id, collageSpec("Maya", srcs))).status()).toBe(200);
  return { card, srcs, files: [png, clip, gif] };
}

test("the reward plays a clip in its polaroid, with a Save on each item and a Download all", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000); // it films two moving prints
  const { card, srcs, files } = await paidCollage(page, baseURL);
  seed("pay", card.id);
  const visitor = await freshContext(browser, baseURL);
  const view = await visitor.newPage();
  await view.addInitScript(() => { delete (window as any).VideoEncoder; }); // the one button then saves the GIF, which is read apart below (tests/e2e/share-video.spec.ts saves the video)
  await view.goto(`/c/${card.slug}`);
  await view.waitForFunction(() => Boolean((window as any).HB?.game));
  await view.evaluate(() => (window as any).HB.ui.unlockReward());

  const video = view.locator("#collage-grid video");
  await expect(video).toHaveCount(1);
  await expect(view.locator("#collage-grid img")).toHaveCount(2);
  await expect(view.locator("#collage-grid .polaroid").nth(1)).toHaveClass(/is-clip/);
  expect(await video.evaluate((v: HTMLVideoElement) => [v.muted, v.loop, v.autoplay, v.controls, v.playsInline, v.getAttribute("aria-label")])).toEqual([true, false, true, false, true, "Photo 2"]); // it goes round by itself, see below
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => (v.videoWidth > 0 && !v.paused && v.currentTime > 0 ? "playing" : `waiting ${v.readyState}`)), { timeout: 20_000 }).toBe("playing");

  const again = video.evaluate((v: HTMLVideoElement) => new Promise<number>((resolve) => v.addEventListener("ended", () => v.addEventListener("playing", () => resolve(v.currentTime), { once: true }), { once: true })));
  expect(await again, "the clip starts again when it ends").toBeLessThan(1);

  // Each item saves under its own name, and one link takes the lot.
  const saves = view.locator("#collage-grid .polaroid-save");
  await expect(saves).toHaveCount(3);
  await expect(saves.nth(1)).toHaveAttribute("href", `${srcs[1]}?download=1`);
  const saved = view.waitForEvent("download");
  await saves.nth(1).click();
  const clipDownload = await saved;
  expect(clipDownload.suggestedFilename()).toBe("maya-02.webm");
  expect(readFileSync((await clipDownload.path())!).equals(files[1]!)).toBe(true);

  // The one button says what it saves. The photos are read back from the bucket, another origin, so the GIF below proves its CORS rule too.
  await expect(view.getByRole("button", { name: "Save GIF" })).toBeVisible();
  await expect(view.getByRole("button", { name: "Save print" })).toHaveCount(0);

  // The moving print: a GIF that loops for ever, in the shape they pick. The clip and photos are read back from the bucket here too.
  await expect(view.getByRole("button", { name: "Tall" })).toHaveAttribute("aria-pressed", "true"); // the reward opens tall
  const tall = await saveGif(view);
  expect(tall.name).toBe("happy-birthday-Maya-tall.gif");
  expect(tall.height).toBeGreaterThan(tall.width);
  const motion = await motionOf(view, tall.file);
  if (motion) {
    expect(motion.flash, "no frame flashes").toBeLessThan(5);
    expect(motion.loop, "the last frame leads into the first").toBeLessThan(motion.step * 2 + 1);
  }
  await view.getByRole("button", { name: "Wide" }).click();
  const wide = await saveGif(view);
  expect(wide.name).toBe("happy-birthday-Maya-wide.gif");
  expect(wide.width).toBeGreaterThan(wide.height);
  for (const gif of [tall, wide]) {
    expect(gif.loops).toBe(true);
    expect(gif.frames).toBeGreaterThanOrEqual(40); // four seconds or more, at ten a second
  }

  // and the way to make a card of their own: a new tab, the same occasion, nothing that names this card
  const make = view.getByRole("link", { name: "Make a card for someone" });
  await expect(make).toHaveAttribute("href", "/design?occasion=birthday&via=card");
  const opened = visitor.waitForEvent("page");
  await make.click();
  const builder = await opened;
  await expect(builder).toHaveURL(/\/design$/); // the builder takes the pick and clears it from the address
  await expect(builder.getByRole("radio", { name: "Birthday" })).toBeChecked();
  expect(await builder.evaluate(() => document.referrer)).toBe("");
  await builder.close();
  await expect(view.locator("#collage")).toBeVisible(); // the reward is still open behind it

  await expect(view.locator("#collage-keep")).toBeVisible();
  const all = view.waitForEvent("download");
  await view.getByRole("link", { name: "Download all" }).click();
  const zipDownload = await all;
  expect(zipDownload.suggestedFilename()).toBe("maya-pixel-party.zip");
  const entries = zipEntries(readFileSync((await zipDownload.path())!));
  expect(entries.map((e) => e.name)).toEqual(["01.png", "02.webm", "03.gif"]);
  entries.forEach((e, i) => {
    expect(e.data.equals(files[i]!)).toBe(true);
    expect(e.crc).toBe(crc32(e.data));
  });

  mkdirSync(SHOTS, { recursive: true });
  await view.setViewportSize({ width: 1280, height: 900 });
  await view.waitForTimeout(1500);
  await view.screenshot({ path: `${SHOTS}/reward-media-desktop.png` });
  await visitor.close();
});

test("when a device never gives a clip's picture, saving says so and the buttons come back", async ({ page, browser, baseURL }) => {
  const { card } = await paidCollage(page, baseURL);
  seed("pay", card.id);
  const visitor = await freshContext(browser, baseURL);
  const view = await visitor.newPage();
  await view.addInitScript(() => {
    // a copy of a clip, which is never in the page, ignores a seek: no "seeked" and no "error", like a phone with too many videos open
    const time = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "currentTime")!;
    Object.defineProperty(HTMLMediaElement.prototype, "currentTime", { ...time, set(this: HTMLMediaElement, v: number) { if (this.isConnected) time.set!.call(this, v); } });
  });
  await view.goto(`/c/${card.slug}`);
  await view.waitForFunction(() => Boolean((window as any).HB?.game));
  await view.evaluate(() => (window as any).HB.ui.unlockReward());
  const save = view.locator("#print-video"); // "Save video" or "Save GIF", whichever this browser can write: the clips are read the same way
  await save.click();
  await expect(save).toBeDisabled();
  await expect(view.locator("#print-status")).toHaveText("that did not work. try download all instead.", { timeout: 25_000 });
  await expect(save).toBeEnabled();
  await visitor.close();
});

test("the one button saves an MP4 of the whole reward from the built engine, photos and clip read back from the bucket", async ({ page, browser, baseURL }) => {
  test.setTimeout(150_000);
  const { card } = await paidCollage(page, baseURL);
  seed("pay", card.id);
  const visitor = await freshContext(browser, baseURL);
  const view = await visitor.newPage();
  await view.goto(`/c/${card.slug}`);
  await view.waitForFunction(() => Boolean((window as any).HB?.game));
  await view.evaluate(() => (window as any).HB.ui.unlockReward());
  test.skip(!(await view.evaluate(() => (window as any).HB.canMakeVideo())), "this browser cannot write H.264");
  const save = view.locator("#print-video");
  await expect(save).toHaveText("Save video");
  const saved = view.waitForEvent("download", { timeout: 120_000 });
  await save.click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe("happy-birthday-Maya-tall.mp4");
  const file = readFileSync((await download.path())!);
  expect(file.subarray(4, 8).toString("latin1")).toBe("ftyp");
  expect(file.indexOf("moov")).toBeLessThan(file.indexOf("mdat")); // the index comes first, so a phone can start at once
  expect(file.includes("avc1")).toBe(true);
  expect(file.length).toBeLessThan(15_000_000);
  await expect(view.locator("#print-status")).toHaveText("saved! look in your downloads.");
  await visitor.close();
});

test("with reduced motion a clip waits for its controls, and a card of photos only still saves", async ({ page, browser, baseURL }) => {
  const { card } = await paidCollage(page, baseURL);
  seed("pay", card.id);
  const visitor = await freshContext(browser, baseURL);
  const view = await visitor.newPage();
  await view.emulateMedia({ reducedMotion: "reduce" });
  await view.goto(`/c/${card.slug}`);
  await view.waitForFunction(() => Boolean((window as any).HB?.game));
  await view.evaluate(() => (window as any).HB.ui.unlockReward());
  const video = view.locator("#collage-grid video");
  await expect(video).toHaveCount(1);
  expect(await video.evaluate((v: HTMLVideoElement) => [v.controls, v.autoplay, v.muted])).toEqual([true, false, true]);
  await view.waitForTimeout(1000);
  expect(await video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await visitor.close();
});

test("?download=1 answers with Content-Disposition: attachment, under the same access rule as a view", async ({ page, browser, baseURL }) => {
  const { card, srcs, files } = await paidCollage(page, baseURL);
  const stranger = await freshContext(browser, baseURL);
  await signUpViaApi(stranger.request, baseURL, "Stranger");
  const visitor = await freshContext(browser, baseURL);

  // Unpaid: the owner's request is redirected to a URL that asks the bucket for an attachment. Nobody else gets one.
  const mine = await readAsset(page.request, `${srcs[1]}?download=1`);
  expect(mine.status()).toBe(302);
  expect(mine.headers()["cache-control"]).toBe("private, no-store");
  const target = new URL(mine.headers()["location"]!);
  expect(target.searchParams.get("response-content-disposition")).toBe('attachment; filename="maya-02.webm"');
  const served = await fetch(target);
  expect(served.status).toBe(200);
  expect(served.headers.get("content-disposition")).toBe('attachment; filename="maya-02.webm"');
  expect(Buffer.from(await served.arrayBuffer()).equals(files[1]!)).toBe(true);
  expect((await readAsset(page.request, srcs[1]!)).headers()["location"]).not.toContain("response-content-disposition"); // a plain view stays inline
  expect((await readAsset(visitor.request, `${srcs[1]}?download=1`)).status()).toBe(404);
  expect((await readAsset(stranger.request, `${srcs[1]}?download=1`)).status()).toBe(404);
  expect((await readAsset(page.request, `${srcs[1]}?download=2`)).headers()["location"]).not.toContain("response-content-disposition"); // only 1 asks for a download

  seed("pay", card.id);
  expect((await readAsset(visitor.request, `${srcs[1]}?download=1`)).status()).toBe(302);
  seed("refund", card.id);
  expect((await readAsset(visitor.request, `${srcs[1]}?download=1`)).status()).toBe(404);
  expect((await readAsset(page.request, `${srcs[0]}?download=1`)).status()).toBe(302);
});

test("Download all is a valid zip with one entry per item, and follows the same access rule", async ({ page, browser, baseURL }) => {
  const { card, files } = await paidCollage(page, baseURL);
  const zipPath = `/assets/cards/${card.id}/all.zip`;
  const stranger = await freshContext(browser, baseURL);
  await signUpViaApi(stranger.request, baseURL, "Stranger");
  const visitor = await freshContext(browser, baseURL);

  const mine = await page.request.get(zipPath);
  expect(mine.status()).toBe(200);
  expect(mine.headers()["content-type"]).toBe("application/zip");
  expect(mine.headers()["content-disposition"]).toBe('attachment; filename="maya-pixel-party.zip"');
  expect(mine.headers()["cache-control"]).toBe("private, no-store");
  const body = Buffer.from(await mine.body());
  const entries = zipEntries(body);
  expect(entries.map((e) => e.name)).toEqual(["01.png", "02.webm", "03.gif"]);
  entries.forEach((e, i) => expect(e.data.equals(files[i]!)).toBe(true));

  // The bytes are a zip other tools read, not only ours.
  const out = resolve("test-results", `zip-${card.id}.zip`);
  mkdirSync(resolve("test-results"), { recursive: true });
  writeFileSync(out, body);
  const python = ["python3", "python"].map((exe) => spawnSync(exe, ["-m", "zipfile", "-t", out], { encoding: "utf8" })).find((run) => !run.error && run.status !== null);
  if (python) expect(python.status, python.stderr).toBe(0); // skipped on a machine with no python

  expect((await visitor.request.get(zipPath)).status()).toBe(404);
  expect((await stranger.request.get(zipPath)).status()).toBe(404);
  seed("pay", card.id);
  expect((await visitor.request.get(zipPath)).status()).toBe(200);
  seed("refund", card.id);
  expect((await visitor.request.get(zipPath)).status()).toBe(404);
  expect((await page.request.get(zipPath)).status()).toBe(200);

  // Anything that is not a card with files is the same 404.
  expect((await page.request.get(`/assets/cards/${crypto.randomUUID()}/all.zip`)).status()).toBe(404);
  expect((await page.request.get("/assets/cards/not-a-card/all.zip")).status()).toBe(404);
  const letter = await createCard(page.request, baseURL, specFor("Maya"));
  expect((await page.request.get(`/assets/cards/${letter.id}/all.zip`)).status()).toBe(404);
});

test("switching the reward keeps what was typed and what was uploaded", async ({ page, baseURL }) => {
  const card = await startCollage(page, baseURL);
  await page.getByLabel("Add photos & clips").setInputFiles({ name: "pink.png", mimeType: "image/png", buffer: makePng() });
  await expect(photos(page)).toHaveCount(1);
  await savedStatus(page);

  await page.getByRole("radio", { name: "Letter" }).check();
  await page.getByLabel("Paragraph 1").fill("Dear Maya, a real letter.");
  await savedStatus(page);
  expect((await (await page.request.get(`/api/cards/${card.id}`)).json()).spec.reward.kind).toBe("letter");

  await page.getByRole("radio", { name: "Photos & clips" }).check();
  await expect(photos(page)).toHaveCount(1); // the photo is still in the bucket, and comes back
  await savedStatus(page);
  expect((await (await page.request.get(`/api/cards/${card.id}`)).json()).spec.reward.kind).toBe("collage");
  await page.getByRole("radio", { name: "Letter" }).check();
  await expect(page.getByLabel("Paragraph 1")).toHaveValue("Dear Maya, a real letter.");
});

test("removing a photo deletes its object, but only once the saved card no longer shows it", async ({ page, baseURL }) => {
  const card = await startCollage(page, baseURL);
  await page.getByLabel("Add photos & clips").setInputFiles([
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
  await expect(page.getByLabel("Add photos & clips")).toBeDisabled();
  await expect(photos(page)).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Remove photo 1" })).toBeDisabled();
});

test("Download all: ten an hour for one visitor, and another visitor is not held up", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  const src = await uploadFile(page.request, baseURL, card.id, makePng(), "image/png");
  expect((await api(page.request, baseURL).put(card.id, collageSpec("Maya", [src]))).status()).toBe(200);
  seed("pay", card.id);
  const zip = `/assets/cards/${card.id}/all.zip`;
  for (let i = 0; i < 10; i++) expect((await page.request.get(zip)).status()).toBe(200);
  const refused = await page.request.get(zip);
  expect(refused.status()).toBe(429);
  expect(Number(refused.headers()["retry-after"])).toBeGreaterThan(0);
  const other = await freshContext(browser, baseURL);
  expect((await other.request.get(zip)).status()).toBe(200);
  await other.close();
});
