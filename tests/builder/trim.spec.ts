// Cutting a video: the trim panel in the collage editor, and what is uploaded when it is used. Playwright's Chromium may or may not
// have an H.264 encoder (it depends on the machine), so everything about the panel runs either way, and the test that checks the
// stored MP4 skips itself when there is none. Real H.264 is checked in Google Chrome by hand (see the PR).
import type { Page } from "@playwright/test";
import { cardPrefix } from "../../packages/spec/src";
import { createCard as createAccountCard, expect, signUpViaApi, specFor, test } from "./accounts";
import { openDesign } from "./helpers";
import { bucket, clipFile, headOf, holdDataUntilPlay, makePng, withoutEncoder } from "./photos";

const made: string[] = [];
test.afterAll(async () => {
  for (const id of made) await bucket.deleteAssets(cardPrefix(id));
});

/** A signed-in buyer with one saved card, open in the builder with the photo collage chosen. */
async function startCollage(page: Page, baseURL: string | undefined) {
  await signUpViaApi(page.request, baseURL);
  const card = await createAccountCard(page.request, baseURL, specFor("Maya"));
  made.push(card.id);
  await openDesign(page, `/design?card=${card.id}`);
  await page.getByRole("radio", { name: "Photos & clips" }).check();
  return card;
}

const pick = (page: Page, name: string, buffer: Buffer) => page.getByLabel("Add photos & clips").setInputFiles({ name, mimeType: "video/webm", buffer });
const panel = (page: Page) => page.locator(".trim");
const range = (page: Page) => panel(page).locator(".trim-range");
const slider = (page: Page) => panel(page).getByRole("slider");
const photos = (page: Page) => page.locator(".photos .photo");

test("a picked video opens the panel in the editor: muted loop of the first 10 s, a note about sound, 10 s recommended", { tag: "@safari" }, async ({ page, baseURL }) => {
  await startCollage(page, baseURL);
  await pick(page, "dance.webm", clipFile("clip-20s.webm"));

  await expect(panel(page).getByRole("heading", { name: "Choose the part to show" })).toBeVisible();
  await expect(page).toHaveURL(/\/design/); // inline, not a new page
  await expect(range(page)).toHaveText("0:00 to 0:10");

  const lengths = panel(page).getByRole("group", { name: "How long" }).getByRole("button");
  await expect(lengths).toHaveText([/^5 s$/, /^10 s\s*recommended$/, /^15 s$/]);
  await expect(lengths.nth(1)).toHaveAttribute("aria-pressed", "true");

  const video = panel(page).locator("video");
  expect(await video.evaluate((v: HTMLVideoElement) => [v.muted, v.loop])).toEqual([true, false]);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime >= 0)).toBe(true);

  await expect(panel(page).getByText("Clips are saved without sound.")).toBeVisible();

  await expect(panel(page).getByRole("button", { name: "Use this clip" })).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Cancel" })).toBeVisible();
});

test("on an iPhone, which loads no frame before a video plays, a picked video still opens the panel", async ({ page, baseURL }) => {
  await holdDataUntilPlay(page);
  await startCollage(page, baseURL);
  await pick(page, "dance.webm", clipFile("clip-20s.webm"));
  await expect(range(page)).toHaveText("0:00 to 0:10");
});

test("a length button keeps the start, and the window is a keyboard slider that the preview follows", async ({ page, baseURL }) => {
  await startCollage(page, baseURL);
  await pick(page, "dance.webm", clipFile("clip-20s.webm"));
  await expect(range(page)).toHaveText("0:00 to 0:10");

  await expect(slider(page)).toHaveAttribute("aria-valuemin", "0");
  await expect(slider(page)).toHaveAttribute("aria-valuemax", "10"); // 20 s video, 10 s part: the start can be 0 to 10
  await slider(page).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(slider(page)).toHaveAttribute("aria-valuenow", "1");
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:01 to 0:11");
  await expect(range(page)).toHaveText("0:01 to 0:11");

  await page.keyboard.press("PageUp");
  await expect(range(page)).toHaveText("0:06 to 0:16");
  await panel(page).getByRole("button", { name: "5 s", exact: true }).click(); // shorter: the start stays
  await expect(range(page)).toHaveText("0:06 to 0:11");
  await panel(page).getByRole("button", { name: "15 s", exact: true }).click(); // longer: the video runs out at 20 s, so the start slides back
  await expect(range(page)).toHaveText("0:05 to 0:20");
  await slider(page).focus();
  await page.keyboard.press("Home");
  await expect(range(page)).toHaveText("0:00 to 0:15");
  await page.keyboard.press("End");
  await expect(range(page)).toHaveText("0:05 to 0:20");

  // the preview loops the chosen part: it sits inside it
  const video = panel(page).locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 10_000 }).toBeGreaterThanOrEqual(4.9);

  // the nudge buttons move the start half a second, and stop at the ends
  await panel(page).getByRole("button", { name: "0.5 s earlier" }).click();
  await expect(range(page)).toHaveText("0:04.5 to 0:19.5");
  await expect(panel(page).getByRole("button", { name: "0.5 s later" })).toBeEnabled();
  await slider(page).focus();
  await page.keyboard.press("Home");
  await expect(panel(page).getByRole("button", { name: "0.5 s earlier" })).toBeDisabled();
});

test("the strip moves the window when it is tapped, and the box follows a drag", async ({ page, baseURL }) => {
  await startCollage(page, baseURL);
  await pick(page, "dance.webm", clipFile("clip-20s.webm"));
  await expect(range(page)).toHaveText("0:00 to 0:10");

  const strip = panel(page).locator(".trim-strip");
  await strip.scrollIntoViewIfNeeded(); // the mouse works in viewport coordinates
  const box = (await strip.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2); // near the end: the box ends at the end
  await expect(range(page)).toHaveText("0:10 to 0:20");
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height / 2); // outside the box: the middle of the box lands at 6 s
  await expect(range(page)).toHaveText("0:01 to 0:11");

  const from = box.x + box.width * 0.3; // inside the box now: grab it and carry it left, past the start of the video
  await page.mouse.move(from, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.05, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(range(page)).toHaveText("0:00 to 0:10");
});

test("a video under 5 s has nothing to choose: no length buttons and no strip, just the preview and the buttons", async ({ page, baseURL }) => {
  await startCollage(page, baseURL);
  await pick(page, "tiny.webm", clipFile("clip-3s.webm"));
  await expect(range(page)).toHaveText("0:00 to 0:03");
  await expect(panel(page).getByRole("group", { name: "How long" })).toHaveCount(0);
  await expect(slider(page)).toHaveCount(0);
  await expect(panel(page).getByRole("button", { name: "Use this clip" })).toBeVisible();
});

test("a 12 s video hides 15 s and offers 5 s and 10 s", async ({ page, baseURL }) => {
  await startCollage(page, baseURL);
  await pick(page, "twelve.webm", clipFile("clip-12s.webm"));
  await expect(panel(page).getByRole("group", { name: "How long" }).getByRole("button")).toHaveText([/^5 s$/, /^10 s\s*recommended$/, /^Whole clip$/]);
  await expect(panel(page).getByRole("button", { name: "15 s", exact: true })).toHaveCount(0);
});

test("Cancel closes the panel and uploads nothing", async ({ page, baseURL }) => {
  await startCollage(page, baseURL);
  const uploads: string[] = [];
  page.on("request", (r) => r.url().includes("/assets") && r.method() === "POST" && uploads.push(r.url()));
  await pick(page, "dance.webm", clipFile("clip-20s.webm"));
  await panel(page).getByRole("button", { name: "Cancel" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator(".transfers")).toHaveCount(0);
  await expect(photos(page)).toHaveCount(0);
  await expect(page.getByLabel("Add photos & clips")).toBeEnabled();
  expect(uploads).toEqual([]);
});

test("several files: photos go straight in, and the videos are asked for one after another", async ({ page, baseURL }) => {
  await startCollage(page, baseURL);
  await page.getByLabel("Add photos & clips").setInputFiles([
    { name: "a.webm", mimeType: "video/webm", buffer: clipFile("clip-20s.webm") },
    { name: "pink.png", mimeType: "image/png", buffer: makePng() },
    { name: "b.webm", mimeType: "video/webm", buffer: clipFile("clip-12s.webm") },
  ]);
  await expect(panel(page).getByText("Clip 1 of 2")).toBeVisible();
  await expect(panel(page).getByText("a.webm")).toBeVisible();
  await panel(page).getByRole("button", { name: "Cancel" }).click();
  await expect(panel(page).getByText("Clip 2 of 2")).toBeVisible(); // the photo went in while the second video waited its turn
  await expect(panel(page).getByText("b.webm")).toBeVisible();
  await panel(page).getByRole("button", { name: "Cancel" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(photos(page)).toHaveCount(1);
  await expect(photos(page).locator("img")).toHaveCount(1);
});

test("a video over a minute is refused right away, with the way out", async ({ page, baseURL }) => {
  await startCollage(page, baseURL);
  await pick(page, "long.webm", clipFile("clip-70s.webm"));
  await expect(page.locator(".transfers").getByRole("alert")).toHaveText("This video is over 1 minute. Trim it on your phone first, then add it.");
  await expect(panel(page)).toHaveCount(0);
});

test("when the browser cannot write H.264, using the clip falls back to the whole clip with a note, or says what to do", async ({ page, baseURL }) => {
  // The encoder exists but reports no H.264, as Chromium builds without proprietary codecs do.
  await page.addInitScript(() => {
    VideoEncoder.isConfigSupported = async (config) => ({ supported: false, config });
  });
  await startCollage(page, baseURL);

  await pick(page, "twelve.webm", clipFile("clip-12s.webm"));
  await panel(page).getByRole("button", { name: "5 s", exact: true }).click();
  await panel(page).getByRole("button", { name: "Use this clip" }).click();
  await expect(photos(page)).toHaveCount(1); // the whole 12 s clip fits the card, so it went up as it was
  await expect(page.locator(".transfers .note")).toHaveText("This browser can't cut videos, so the whole clip was added.");
  await page.locator(".transfers").getByRole("button", { name: "Dismiss" }).click();

  await pick(page, "dance.webm", clipFile("clip-20s.webm")); // 20 s cannot go up whole
  await panel(page).getByRole("button", { name: "Use this clip" }).click();
  await expect(page.locator(".transfers").getByRole("alert")).toContainText("This browser can't cut videos. It can add a clip of up to 15 seconds and 25 MB");
  await expect(photos(page)).toHaveCount(1);
});

test("with an H.264 encoder, only the chosen part is stored: a small MP4 with its moov box first", async ({ page, baseURL }) => {
  await page.goto("/play/"); // a secure origin, so WebCodecs exists
  const canWriteH264 = await page.evaluate(async () => typeof VideoEncoder !== "undefined" && (await VideoEncoder.isConfigSupported({ codec: "avc1.42001f", width: 64, height: 48, bitrate: 1e6 })).supported);
  test.skip(!canWriteH264, "this browser cannot write H.264 (Playwright's Chromium on some machines)");

  const card = await startCollage(page, baseURL);
  await pick(page, "dance.webm", clipFile("clip-20s.webm"));
  await panel(page).getByRole("button", { name: "5 s", exact: true }).click();
  await slider(page).focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight"); // 5 s in
  await expect(range(page)).toHaveText("0:05 to 0:10");
  await panel(page).getByRole("button", { name: "Use this clip" }).click();
  await expect(photos(page)).toHaveCount(1, { timeout: 60_000 });

  const src = (await photos(page).locator("video").getAttribute("src"))!.replace(/#.*/, "");
  expect(src).toMatch(new RegExp(`^/assets/cards/${card.id}/[0-9a-f-]{36}\\.mp4$`));
  expect((await headOf(src))?.contentType).toBe("video/mp4");

  const bytes = Buffer.from(await (await page.request.get(src)).body());
  const boxes: string[] = [];
  for (let at = 0; at + 8 <= bytes.length && boxes.length < 6; at += bytes.readUInt32BE(at)) boxes.push(bytes.toString("latin1", at + 4, at + 8));
  expect(boxes.slice(0, 3)).toEqual(["ftyp", "moov", "mdat"]); // playable from the first byte
  const duration = await photos(page).locator("video").evaluate((v: HTMLVideoElement) => new Promise<number>((resolve) => (v.readyState >= 1 ? resolve(v.duration) : v.addEventListener("loadedmetadata", () => resolve(v.duration), { once: true }))));
  expect(Math.abs(duration - 5)).toBeLessThan(0.3);
});

test("a video with sound is stored without it, also on an iPhone before iOS 26, which has no audio codecs", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    for (const name of ["AudioDecoder", "AudioEncoder"]) delete (window as unknown as Record<string, unknown>)[name];
  });
  await startCollage(page, baseURL);
  const canWriteH264 = await page.evaluate(async () => typeof VideoEncoder !== "undefined" && (await VideoEncoder.isConfigSupported({ codec: "avc1.42001f", width: 64, height: 48, bitrate: 1e6 })).supported === true);
  test.skip(!canWriteH264, "this browser cannot write H.264 (Playwright's Chromium on some machines)");

  await page.getByLabel("Add photos & clips").setInputFiles({ name: "IMG_1.mp4", mimeType: "video/mp4", buffer: clipFile("clip-20s-sound.mp4") });
  await panel(page).getByRole("button", { name: "5 s", exact: true }).click();
  await panel(page).getByRole("button", { name: "Use this clip" }).click();
  await expect(photos(page)).toHaveCount(1, { timeout: 20_000 });

  const video = photos(page).locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => Math.round(v.duration))).toBe(5);
  const src = (await video.getAttribute("src"))!.replace(/#.*/, "");
  const stored = Buffer.from(await (await page.request.get(src)).body()).toString("latin1");
  expect(stored).toContain("avc1");
  expect(clipFile("clip-20s-sound.mp4").toString("latin1")).toContain("mp4a"); // the picked file has a sound track
  expect(stored).not.toContain("mp4a");
});

test("a clip that is added as it is loses its sound too", async ({ page, baseURL }) => {
  await startCollage(page, baseURL);
  const tracks = await page.evaluate(() => document.createElement("video").canPlayType('video/mp4; codecs="avc1.42001f, mp4a.40.2"'));
  test.skip(tracks === "", "this browser cannot play H.264 (Playwright's Chromium on some machines)");
  await page.evaluate(() => delete (window as unknown as { VideoEncoder?: unknown }).VideoEncoder);

  await page.getByLabel("Add photos & clips").setInputFiles({ name: "IMG_2.mp4", mimeType: "video/mp4", buffer: clipFile("clip-3s-sound.mp4") });
  await expect(photos(page)).toHaveCount(1, { timeout: 20_000 });
  const src = (await photos(page).locator("video").getAttribute("src"))!.replace(/#.*/, "");
  const stored = Buffer.from(await (await page.request.get(src)).body()).toString("latin1");
  expect(stored).toContain("avc1");
  expect(stored).not.toContain("mp4a");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test("the video, the strip and the button are on screen together, with no pinned preview over them", async ({ page, baseURL }) => {
    await startCollage(page, baseURL);
    await pick(page, "dance.webm", clipFile("clip-20s.webm"));
    for (const part of [panel(page).locator("video"), slider(page), panel(page).getByRole("button", { name: "Use this clip" })]) {
      await expect(part).toBeInViewport({ ratio: 1 });
      // it is what is drawn at its own middle, so nothing pinned covers it
      expect(await part.evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })).toBe(true);
    }
  });

  test("every control in the panel is at least 44 px, and the strip is a 44 px target", async ({ page, baseURL }) => {
    await startCollage(page, baseURL);
    await pick(page, "dance.webm", clipFile("clip-20s.webm"));
    await expect(range(page)).toHaveText("0:00 to 0:10");
    const boxes = await panel(page).locator("button, [role=slider], .trim-strip").evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { what: el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 24) ?? el.className, width: r.width, height: r.height };
      }),
    );
    expect(boxes.length).toBeGreaterThanOrEqual(9);
    expect(boxes.filter((b) => b.width < 43.99 || b.height < 43.99).map((b) => `${b.what} ${b.width.toFixed(1)}x${b.height.toFixed(1)}`)).toEqual([]);
  });
});

test("with no encoder in the browser a video skips the panel and is added as it is", async ({ page, baseURL }) => {
  await withoutEncoder(page);
  await startCollage(page, baseURL);
  await pick(page, "tiny.webm", clipFile("clip-3s.webm"));
  await expect(photos(page)).toHaveCount(1);
  await expect(panel(page)).toHaveCount(0);
});
