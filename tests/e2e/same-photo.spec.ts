// The reward never shows one photo in two frames at once: not on the page while the frames change, and not in the file it saves.
// Six photos of one plain colour each, so a frame's middle says which photo it shows. The video and the GIF draw their photos with the same code (print.js `scene`).
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import { hashAnswer } from "../../packages/spec/src/hash";
import { engineReady } from "./card";

const COLOURS = [[230, 20, 20], [20, 200, 20], [20, 20, 230], [230, 220, 20], [220, 20, 220], [20, 220, 220]] as const;
const plain = ([r, g, b]: readonly [number, number, number]) => {
  const png = new PNG({ width: 60, height: 80 });
  for (let i = 0; i < 60 * 80; i++) png.data.set([r, g, b, 255], i * 4);
  return PNG.sync.write(png);
};

async function openReward(page: Page) {
  await page.route("**/sample/plain-*.png", (route) => route.fulfill({ contentType: "image/png", body: plain(COLOURS[Number(/plain-(\d)/.exec(route.request().url())![1])]!) }));
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: {
    v: 1, occasion: "birthday", scenery: "meadow", character: "pup", recipient: { name: "Mia", age: 7 }, message: { body: "", from: "Sam" },
    lock: { opensOn: "2026-12-25", password: { ...hashAnswer("SNOWBALL", "exact"), hint: "WHAT YOU ROLL" } },
    reward: { kind: "collage", items: COLOURS.map((_, i) => ({ src: `/sample/plain-${i}.png`, alt: `photo ${i}` })) },
  } }));
  await page.goto("/play/?spec=fixtures/inline.json");
  await engineReady(page);
  await page.evaluate(() => (window as any).HB.ui.unlockReward());
  await expect(page.locator("#collage")).toHaveAttribute("open", "");
}

test("on the page, no photo is in two frames at once while the frames change", async ({ page }) => {
  await openReward(page);
  const seen = await page.evaluate(async () => {
    const all = new Set<string>(), twice = new Set<string>();
    const look = () => {
      const on = [...document.querySelectorAll<HTMLElement>("#collage-grid .polaroid")].filter((f) => getComputedStyle(f).visibility === "visible" && Number(getComputedStyle(f).opacity) > 0).map((f) => f.querySelector("img")!.src);
      for (const src of on) { all.add(src); if (on.indexOf(src) !== on.lastIndexOf(src)) twice.add(src); }
    };
    const until = async (ms: number) => { for (const end = performance.now() + ms; performance.now() < end; ) { look(); await new Promise(requestAnimationFrame); } };
    await until(7000); // the frames change by themselves
    for (const id of ["print-next", "print-next", "print-prev", "print-next"]) { document.getElementById(id)!.click(); await until(500); }
    return { all: all.size, twice: [...twice] };
  });
  expect(seen).toEqual({ all: 6, twice: [] });
});

test("in the saved file, no photo is in two frames at once in any picture of the loop", async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => { delete (window as any).VideoEncoder; }); // a GIF: its pictures can be read back one by one
  await openReward(page);
  await expect(page.locator("#print-video")).toBeEnabled();
  const middles = await page.evaluate(() => {
    const print = document.getElementById("print")!.getBoundingClientRect();
    return [...document.querySelectorAll("#collage-grid .print-stack")].map((s) => { const b = s.querySelector("img")!.getBoundingClientRect(); return [(b.left + b.width / 2 - print.left) / print.width, (b.top + b.height / 2 - print.top) / print.height]; });
  });
  expect(middles).toHaveLength(4);
  const download = page.waitForEvent("download", { timeout: 120_000 });
  await page.locator("#print-video").click();
  const gif = readFileSync((await (await download).path())!).toString("base64");
  const seen = await page.evaluate(async ({ gif, middles, colours }) => {
    const data = Uint8Array.from(atob(gif), (c) => c.charCodeAt(0));
    const decoder = new (window as any).ImageDecoder({ data, type: "image/gif" });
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
