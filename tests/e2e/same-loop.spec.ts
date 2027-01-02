// The reward on screen plays the loop that the saved file holds: each frame of the print shows the same photos, in the same order, for the same time.
// Six photos of one plain colour each, so the middle of a frame of the print says which photo it shows.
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
  await expect(page.locator("#print-video")).toBeEnabled();
}

/** From what each of the four frames shows at each time: the photo and the seconds it is the one on top, for every whole turn that was seen. */
function turns(seen: { s: number; on: number[] }[]) {
  return [0, 1, 2, 3].map((slot) => {
    const runs: { photo: number; from: number }[] = [];
    for (const { s, on } of seen) if (runs.at(-1)?.photo !== on[slot]) runs.push({ photo: on[slot]!, from: s });
    return runs.slice(1, -1).map((r, i) => ({ photo: r.photo, seconds: runs[i + 2]!.from - r.from }));
  });
}

/** What the page shows for `ms`. A photo counts once it is more than half there. */
const watch = (page: Page, ms: number) => page.evaluate(async (ms) => {
  const seen: { s: number; on: number[] }[] = [], start = performance.now();
  for (let now = start; now < start + ms; now = await new Promise<number>(requestAnimationFrame)) {
    const on = [...document.querySelectorAll("#collage-grid .print-stack")].map((stack) => {
      const shown = [...stack.children].filter((f) => getComputedStyle(f).visibility === "visible").sort((a, b) => Number(getComputedStyle(b).zIndex) - Number(getComputedStyle(a).zIndex));
      const top = shown.find((f) => Number(getComputedStyle(f).opacity) > 0.5)!;
      return Number(/plain-(\d)/.exec(top.querySelector("img")!.src)![1]);
    });
    seen.push({ s: (now - start) / 1000, on });
  }
  return seen;
}, ms);

test("the screen and the saved file show the same photos in the same order for the same time", async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => { delete (window as any).VideoEncoder; }); // a GIF: its pictures can be read back one by one. The MP4 has the same timetable (print.js `scene`).
  await openReward(page);
  const middles = await page.evaluate(() => {
    const print = document.getElementById("print")!.getBoundingClientRect();
    return [...document.querySelectorAll("#collage-grid .print-stack")].map((s) => { const b = s.querySelector("img")!.getBoundingClientRect(); return [(b.left + b.width / 2 - print.left) / print.width, (b.top + b.height / 2 - print.top) / print.height]; });
  });
  const screen = turns(await watch(page, 13_500));

  const download = page.waitForEvent("download", { timeout: 120_000 });
  await page.locator("#print-video").click();
  const gif = readFileSync((await (await download).path())!).toString("base64");
  const round = await page.evaluate(async ({ gif, middles, colours }) => {
    const decoder = new (window as any).ImageDecoder({ data: Uint8Array.from(atob(gif), (c) => c.charCodeAt(0)), type: "image/gif" });
    await decoder.tracks.ready;
    const seen: { s: number; on: number[] }[] = [];
    let s = 0;
    for (let n = 0; n < decoder.tracks.selectedTrack.frameCount; n++) {
      const { image } = await decoder.decode({ frameIndex: n });
      const canvas = new OffscreenCanvas(image.displayWidth, image.displayHeight), x = canvas.getContext("2d")!;
      x.drawImage(image, 0, 0);
      const on = middles.map(([mx, my]) => {
        const d = x.getImageData(Math.round(mx! * canvas.width) - 8, Math.round(my! * canvas.height) - 8, 16, 16).data; // an area: a GIF mixes a colour from dots
        const p = [0, 1, 2].map((k) => d.reduce((sum, v, i) => (i % 4 === k ? sum + v : sum), 0) / 256);
        const far = colours.map((c) => c.reduce((sum, v, k) => sum + Math.abs(v - p[k]!), 0));
        return far.indexOf(Math.min(...far));
      });
      seen.push({ s, on });
      s += image.duration / 1e6;
      image.close();
    }
    return { seen, length: s };
  }, { gif, middles, colours: COLOURS.map((c) => [...c]) });
  const file = turns([0, 1, 2].flatMap((k) => round.seen.map((f) => ({ ...f, s: f.s + k * round.length })))); // it goes round

  // the first two frames of the print take turns; the last two have no second photo and never change
  expect(screen.map((t) => t.length > 2)).toEqual([true, true, false, false]);
  expect(file.map((t) => t.length > 2)).toEqual([true, true, false, false]);
  for (const slot of [0, 1]) {
    for (const turn of screen[slot]!) {
      const same = file[slot]!.find((t) => t.photo === turn.photo);
      expect(same, `photo ${turn.photo} is in the file too`).toBeDefined();
      expect(Math.abs(turn.seconds - same!.seconds), `photo ${turn.photo}: ${turn.seconds} s on screen, ${same!.seconds} s in the file`).toBeLessThan(0.5); // the GIF's last fade has few colours, so it seems to start 0.4 s early
    }
  }
});

test("there is nothing to turn the photos by hand", async ({ page }) => {
  await openReward(page);
  await expect(page.locator("#collage button:visible")).toHaveText(["Tall", "Wide", "Save", "Close"]);
});

test.describe("with reduced motion", () => {
  test("the photos still take turns, with no fade and a still party behind them", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openReward(page);
    const before = await page.evaluate(() => (document.querySelector(".print-back") as HTMLCanvasElement).toDataURL());
    const half = await page.evaluate(async () => {
      let half = 0;
      for (const end = performance.now() + 7000; performance.now() < end; await new Promise(requestAnimationFrame))
        for (const f of document.querySelectorAll("#collage-grid .polaroid")) { const o = Number(getComputedStyle(f).opacity); if (o > 0 && o < 1) half++; }
      return half;
    });
    expect(half, "photos seen half way through a fade").toBe(0);
    expect(new Set((await watch(page, 7000)).map((f) => f.on.join())).size, "different sets of photos").toBeGreaterThan(1);
    expect(await page.evaluate(() => (document.querySelector(".print-back") as HTMLCanvasElement).toDataURL())).toBe(before);
  });
});
