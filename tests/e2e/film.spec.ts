// The party as a film (play/js/party.js, `HB.game.film`): the picture behind the saved GIF. It must be a true cycle, not a recording
// whose seam is hidden: frame n is frame 0 pixel for pixel, no step is unlike the others, and the scenery really moves.
import { expect, test } from "@playwright/test";
import { COMBOS, openCombo, startParty, watchErrors } from "./combos";

const combo = (id: string) => COMBOS.find((c) => c.id === id)!;
/** One card per scenery, with the occasions and the pets taking turns. */
const CARDS = ["christmas-snowy-night-bunny", "birthday-meadow-pup", "anniversary-beach-sunset-cat", "valentines-city-rooftop-bunny", "birthday-moon-cat"];
const SHAPES = [null, "portrait", "landscape"] as const;

for (const id of CARDS)
  test(`film: ${id} is a true cycle that moves`, async ({ page }) => {
    const errors = watchErrors(page);
    await openCombo(page, combo(id));
    await startParty(page);
    // the pop-up balloons and the pets also move: take the balloons away, and look for the scenery's own motion in the sky and the ground
    await page.evaluate(() => ((window as any).HB.game.debug.balloons.length = 0));

    for (const shape of SHAPES)
      for (const n of [40, 83]) {
        await page.evaluate((s) => (window as any).HB.game.shape(s), shape);
        const r = await page.evaluate((n) => {
          const HB = (window as any).HB, dbg = HB.game.debug;
          const live = () => JSON.stringify({ t: dbg.state.t, partyT: dbg.state.partyT, hero: dbg.hero, partner: dbg.partner, candles: dbg.candles().map((c: any) => c.ph) });
          const before = live();
          const frames: HTMLCanvasElement[] = HB.game.film(n, 0, n + 1); // frame n too: it must be frame 0
          const after = live();
          const px = frames.map((c) => c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data);
          const differ = (a: Uint8ClampedArray, b: Uint8ClampedArray, rows = a.length / 4 / frames[0]!.width, cols = frames[0]!.width) => {
            let k = 0;
            for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const o = (y * frames[0]!.width + x) * 4; if (a[o] !== b[o] || a[o + 1] !== b[o + 1] || a[o + 2] !== b[o + 2]) k++; }
            return k;
          };
          const steps = Array.from({ length: n }, (_, i) => differ(px[i]!, px[i + 1]!)); // the last one is the step back to the start
          const w = frames[0]!.width, h = frames[0]!.height;
          // the sky and the ground left of the table (balloons gone, pets and the cake are lower or to the right)
          const mid = (a: Uint8ClampedArray, b: Uint8ClampedArray) => { let k = 0; for (let y = 0; y < h - 40; y++) for (let x = 0; x < w - 60; x++) { const o = (y * w + x) * 4; if (a[o] !== b[o] || a[o + 1] !== b[o + 1] || a[o + 2] !== b[o + 2]) k++; } return k; };
          return { frames: frames.length, size: [w, h], same: differ(px[n]!, px[0]!), steps, halfway: mid(px[0]!, px[n >> 1]!), untouched: before === after };
        }, n);

        const label = `${id}, ${shape ?? "live shape"}, n=${n}`;
        expect(r.frames, label).toBe(n + 1);
        expect(r.same, `${label}: frame n differs from frame 0 in this many pixels`).toBe(0);
        const median = [...r.steps].sort((a, b) => a - b)[n >> 1]!;
        r.steps.forEach((k, i) => expect(k, `${label}: step ${i} -> ${i + 1} changes ${k} pixels, the median step ${median}`).toBeLessThanOrEqual(3 * median + 100));
        expect(r.halfway, `${label}: the scenery stands still between frame 0 and frame n/2`).toBeGreaterThan(30);
        expect(r.untouched, `${label}: filming changed the live party`).toBe(true);
      }
    expect(errors).toEqual([]);
  });
