// The reward never shows one picture in two frames of the print at once, also when the buyer added it twice: not on the page, and not in the file
// it saves. Each photo has one plain colour, so the middle of a frame says which one it shows. The video and the GIF take their photos from the same
// print, and draw them with the same code (print.js `scene`).
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import { hashAnswer } from "../../packages/spec/src/hash";
import { engineReady } from "./card";

const COLOURS = [[230, 20, 20], [20, 200, 20], [20, 20, 230], [230, 220, 20], [220, 20, 220], [20, 220, 220]] as const;
/** A photo of colour `c`. Another `size` is another file with the same picture. */
const plain = (c: number, size: number) => {
  const png = new PNG({ width: 60 * size, height: 80 * size });
  for (let i = 0; i < png.width * png.height; i++) png.data.set([...COLOURS[c]!, 255], i * 4);
  return PNG.sync.write(png);
};
const photo = (c: number, size = 1, more = {}) => ({ src: `/sample/plain-${c}-${size}.png`, alt: `photo ${c}`, ...more });
const sample = (name: string, alt = name) => ({ src: `/sample/${name}`, alt });

async function openReward(page: Page, items: unknown[]) {
  await page.route("**/sample/plain-*.png", (route) => {
    const [, c, size] = /plain-(\d)-(\d)/.exec(route.request().url())!;
    return route.fulfill({ contentType: "image/png", body: plain(Number(c), Number(size)) });
  });
  await page.route("**/sample/clip-*.webm*", (route) => route.fulfill({ contentType: "video/webm", body: readFileSync(`tests/builder/fixtures/${/(clip-\d+s)/.exec(route.request().url())![1]}.webm`) }));
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: {
    v: 1, occasion: "birthday", scenery: "meadow", character: "pup", recipient: { name: "Mia", age: 7 }, message: { body: "", from: "Sam" },
    lock: { opensOn: "2026-12-25", password: { ...hashAnswer("SNOWBALL", "exact"), hint: "WHAT YOU ROLL" } },
    reward: { kind: "collage", items },
  } }));
  await page.goto("/play/?spec=fixtures/inline.json");
  await engineReady(page);
}
const unlock = (page: Page) => page.evaluate(() => (window as any).HB.ui.unlockReward());
const left = (page: Page) => page.locator("#collage-grid .polaroid :is(img, video)").evaluateAll((els) => els.map((el) => el.getAttribute("alt") ?? el.getAttribute("aria-label")));
const settled = (page: Page) => expect(page.locator("#collage-grid .is-waiting")).toHaveCount(0, { timeout: 20_000 });

// six photos, and a copy of three of them that would have shared a screen with the first one
const WITH_COPIES = [photo(0), photo(0, 2), photo(1), photo(2), photo(1, 2), photo(3), photo(4), photo(4, 2), photo(5)];

test("on the page, a photo that was added twice is never in two frames at once, from the first moment on", async ({ page }) => {
  await openReward(page, WITH_COPIES);
  const seen = await page.evaluate(async () => {
    const all = new Set<string>(), twice = new Set<string>();
    const colour = (img: HTMLImageElement) => /plain-(\d)/.exec(img.src)![1]!;
    (window as any).HB.ui.unlockReward();
    for (const end = performance.now() + 9000; performance.now() < end; await new Promise(requestAnimationFrame)) {
      const on = [...document.querySelectorAll<HTMLElement>("#collage-grid .polaroid")]
        .filter((f) => getComputedStyle(f).visibility === "visible" && !f.hasAttribute("data-under") && !f.classList.contains("is-waiting") && f.querySelector("img")!.complete)
        .map((f) => colour(f.querySelector("img")!));
      for (const c of on) { all.add(c); if (on.indexOf(c) !== on.lastIndexOf(c)) twice.add(c); }
    }
    return { all: [...all].sort().join(""), twice: [...twice] };
  });
  expect(seen).toEqual({ all: "012345", twice: [] });
});

test("in the saved file, no photo is in two frames at once in any picture of the loop", async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => { delete (window as any).VideoEncoder; }); // a GIF: its pictures can be read back one by one
  await openReward(page, WITH_COPIES);
  await unlock(page);
  await expect(page.locator("#print-video")).toBeEnabled();
  const download = page.waitForEvent("download", { timeout: 120_000 });
  await page.locator("#print-video").click(); // at once: saving waits for the comparison
  const gif = readFileSync((await (await download).path())!).toString("base64");
  const middles = await page.evaluate(() => {
    const print = document.getElementById("print")!.getBoundingClientRect();
    return [...document.querySelectorAll("#collage-grid .print-stack")].map((s) => { const b = s.querySelector("img")!.getBoundingClientRect(); return [(b.left + b.width / 2 - print.left) / print.width, (b.top + b.height / 2 - print.top) / print.height]; });
  });
  expect(middles).toHaveLength(4);
  const seen = await page.evaluate(async ({ gif, middles, colours }) => {
    const decoder = new (window as any).ImageDecoder({ data: Uint8Array.from(atob(gif), (c) => c.charCodeAt(0)), type: "image/gif" });
    await decoder.tracks.ready;
    const count: number = decoder.tracks.selectedTrack.frameCount, all = new Set<number>(), twice: number[] = [];
    let full = 0;
    for (let n = 0; n < count; n++) {
      const { image } = await decoder.decode({ frameIndex: n });
      const canvas = new OffscreenCanvas(image.displayWidth, image.displayHeight), x = canvas.getContext("2d")!;
      x.drawImage(image, 0, 0);
      image.close();
      // null while one photo turns into the next
      const on = middles.map(([mx, my]) => { const p = x.getImageData(Math.round(mx! * canvas.width), Math.round(my! * canvas.height), 1, 1).data; const i = colours.findIndex((c) => c.every((v, k) => Math.abs(v - p[k]!) < 30)); return i < 0 ? null : i; }).filter((i) => i !== null);
      on.forEach((i) => all.add(i));
      if (on.length === 4) full++;
      if (new Set(on).size < on.length) twice.push(n);
    }
    return { count, full, all: all.size, twice };
  }, { gif, middles, colours: COLOURS.map((c) => [...c]) });
  expect(seen.twice).toEqual([]);
  expect(seen.all, "every photo was seen").toBe(6);
  expect(seen.full, "most pictures show four whole photos").toBeGreaterThan(seen.count / 2);
});

test("with a copy left out, four photos or fewer share one print, and it fits them", async ({ page }) => {
  await openReward(page, [photo(0), photo(1), photo(0, 2), photo(1, 2), photo(2)]);
  await unlock(page);
  await settled(page);
  expect(await left(page)).toEqual(["photo 0", "photo 1", "photo 2"]);
  await expect(page.locator("#collage-grid .print-stack")).toHaveCount(0);
  const r = await page.evaluate(() => { const tray = document.querySelector(".print-tray")!; return tray.scrollHeight - tray.clientHeight; });
  expect(r, "px the print runs over").toBeLessThanOrEqual(0);
});

test("a clip that was added twice plays once, and another clip stays", async ({ page }) => {
  await openReward(page, [sample("clip-3s.webm", "dance"), sample("clip-3s.webm?again", "dance again"), sample("clip-12s.webm", "song"), photo(0)].map((i) => ({ ...i, src: i.src.replace("?again", "#again.webm") })));
  await unlock(page);
  await settled(page);
  expect(await left(page)).toEqual(["dance", "song", "photo 0"]);
});

test("real photos of one person, taken on different days, all stay", async ({ page }) => {
  const names = ["beach", "cake", "cookies", "dog", "hike", "karaoke", "noodles", "roadtrip", "selfie", "watermelon"];
  await openReward(page, names.map((n) => sample(`${n}.webp`, n)));
  await unlock(page);
  await settled(page);
  expect((await left(page)).sort()).toEqual(names);
});

test("a photo that a canvas may not read is shown all the same", async ({ page }) => {
  await openReward(page, [photo(0), photo(1)]);
  await page.route("**/sample/plain-1-1.png", (route) => (route.request().headers()["sec-fetch-mode"] === "cors" ? route.abort() : route.fulfill({ contentType: "image/png", body: plain(1, 1) })));
  await unlock(page);
  await settled(page);
  await expect.poll(() => page.locator("#collage-grid img").evaluateAll((els) => els.map((i) => (i as HTMLImageElement).naturalWidth))).toEqual([60, 60]);
});
