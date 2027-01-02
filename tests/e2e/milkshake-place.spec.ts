// The anniversary milkshake stands on the ground with the pets: its foot ends on the row where the pup's and the cat's paws end
// (the bunny's end one row higher), and it has the ground shadow they have, in the scenery's own colour.
import { expect, test, type Page } from "@playwright/test";
import { clickWorld, debug } from "./card";
import { COMBOS, openCombo, startParty, until } from "./combos";
import { advance } from "./determinism";

const ANNIVERSARY = COMBOS.filter((c) => c.occasion === "anniversary");
const DARK = [0x24, 0x1c, 0x3a]; // the glass's outline colour

/** The canvas as rows of [r, g, b]: row 0 is the top of the world's 120 rows plus any sky above. */
const grab = (page: Page) =>
  page.evaluate(() => {
    const c = document.getElementById("stage") as HTMLCanvasElement;
    return { w: c.width, h: c.height, data: Array.from(c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data) };
  });

test.describe("the milkshake stands on the ground", () => {
  for (const combo of ANNIVERSARY) {
    test(combo.id, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" }); // the scenery stands still, so two pictures differ only where the pets were
      await openCombo(page, combo);
      await startParty(page);
      await advance(page, 600);
      const cx = ((await debug(page, (_d, g) => g.next("shake"))) as [number, number])[0];
      const px = (img: Awaited<ReturnType<typeof grab>>, x: number, y: number) => { const i = ((y + img.h - 120) * img.w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
      const withPets = await grab(page);
      await debug(page, (d) => { d.hero.away = true; if (d.partner) d.partner.away = true; });
      await advance(page, 40);
      const without = await grab(page);
      const hx = Math.round(((await debug(page, (d) => d.hero.x)) as number));
      const changed = (y: number) => { let n = 0; for (let x = hx; x < hx + 26; x++) if (px(withPets, x, y).join() !== px(without, x, y).join()) n++; return n; };
      // the pets' shadow is the lowest row they change; their paws end in the row above it or the one above that
      const shadowRow = [119, 118, 117, 116, 115, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105].find((y) => changed(y) > 0)!;
      const feet = shadowRow - 1; // the ground line
      const pawRow = [feet, feet - 1].find((y) => changed(y) > 0)!;

      // with the pets gone, the glass alone: its foot, and the shadow under it
      expect(px(without, cx, feet), "the glass's foot ends on the ground line, where the pup's and the cat's paws end").toEqual(DARK);
      expect(feet, "its foot is not above their paws").toBeGreaterThanOrEqual(pawRow);
      expect(px(without, cx, feet - 1), "the foot is one row thick").not.toEqual(DARK);
      const petShadow = px(withPets, hx + 9, shadowRow);
      for (const dx of [-4, 0, 4]) expect(px(without, cx + dx, shadowRow), "the glass has the pets' ground shadow").toEqual(petShadow);
      for (const dx of [-7, 7]) expect(px(without, cx + dx, shadowRow), "the shadow is only as wide as the foot").not.toEqual(petShadow);
    });
  }
});

test("the glass still takes a tap, and a sip does not move it", async ({ page }) => {
  const combo = ANNIVERSARY.find((c) => c.id === "anniversary-meadow-pup")!;
  await openCombo(page, combo);
  await startParty(page);
  const before = (await debug(page, (_d, g) => g.next("shake"))) as [number, number];
  await clickWorld(page, before[0], before[1]);
  await until(page, "the sip to start", async () => (await debug(page, (_d, g) => g.next("shake"))) === null, 8_000, 100);
  await until(page, "the sip to end", async () => (await debug(page, (_d, g) => g.next("shake"))) !== null, 12_000, 100);
  expect(await debug(page, (_d, g) => g.next("shake")), "the bowl is where it was, for the next tap").toEqual(before);
});
