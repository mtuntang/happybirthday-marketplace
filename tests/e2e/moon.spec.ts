// The Moon: what its residents do when tapped, and the space suits.
import { expect, test, type Page } from "@playwright/test";
import { clickWorld, debug } from "./card";
import { COMBOS, openCombo, startParty, watchErrors } from "./combos";
import { advance } from "./determinism";

const combo = (id: string) => COMBOS.find((c) => c.id === id)!;
const hue = (page: Page, box: [number, number, number, number]) =>
  page.locator("#stage").evaluate((el, [x, y, w, h]) => {
    const c = el as HTMLCanvasElement, px = c.getContext("2d")!.getImageData(x, y + c.height - 120, w, h).data;
    const seen = new Set<string>();
    for (let i = 0; i < px.length; i += 4) seen.add(`${px[i]},${px[i + 1]},${px[i + 2]}`);
    return [...seen];
  }, box);

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }])
  test(`greeting all four residents brings a shower of falling stars, ${viewport.width} px wide`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors = watchErrors(page);
    await openCombo(page, combo("birthday-moon-pup"));
    await startParty(page);
    const lw = await page.evaluate(() => (document.getElementById("stage") as HTMLCanvasElement).width), phone = lw < 200;
    const shower = () => page.evaluate(() => (window as any).HB.packs.sceneries.moon.stage.showering());

    for (const [x, y] of [[lw * 0.1, 90], [lw * (phone ? 0.645 : 0.68), 88], [lw * (phone ? 0.31 : 0.26), 76]] as const) { await clickWorld(page, Math.round(x), y); await advance(page, 300); }
    expect(await shower(), "the rover has not been greeted yet").toBe(false);
    const from = Math.round(lw * (phone ? 0.52 : 0.46));
    for (let x = from; x < lw * 0.78 && !(await shower()); x += 6) { await clickWorld(page, x, 80); await advance(page, 50); }
    expect(await shower()).toBe(true);
    await advance(page, 8000);
    expect(await shower(), "it ends by itself").toBe(false);
    expect(errors).toEqual([]);
  });

const SUIT = "226,218,243";
for (const pet of ["pup", "cat", "bunny"])
  test(`the ${pet} wears a suit on the Moon and nowhere else`, async ({ page }) => {
    const around = async () => { const x = await debug(page, (d) => Math.round(d.hero.x)); return hue(page, [Math.max(0, x), 88, 24, 18]); };
    await openCombo(page, combo(`birthday-moon-${pet}`));
    await startParty(page);
    expect(await around()).toContain(SUIT);
    await openCombo(page, combo(`birthday-meadow-${pet}`));
    await startParty(page);
    expect(await around()).not.toContain(SUIT);
  });

test("the cat shakes snow off its paws in the snow, and not on the Moon", async ({ page }) => {
  const said = async (id: string) => {
    await openCombo(page, combo(id));
    await startParty(page);
    const lines: string[] = [];
    for (let n = 0; n < 4; n++) {
      const [x, y] = await debug(page, (_d, game) => game.next("pet") as [number, number]);
      await clickWorld(page, x, y);
      await advance(page, 100);
      lines.push(await debug(page, (d) => d.hero.bubble));
      await advance(page, 3000);
    }
    return lines;
  };
  expect(await said("birthday-snowy-night-cat")).toContain("BLEH");
  expect(await said("birthday-moon-cat")).not.toContain("BLEH");
});

test("the Moon swaps the games that belong on Earth, and only there", async ({ page }) => {
  const words = async (id: string) => {
    await openCombo(page, combo(id));
    return page.evaluate(() => ({ goals: (window as any).HB.game.GOALS.map((g: { name: string }) => g.name) as string[], label: document.getElementById("stage")!.getAttribute("aria-label")! }));
  };
  const orbit = await words("anniversary-moon-cat"), lanterns = await words("anniversary-meadow-cat");
  expect(orbit.goals).toContain("LOVE ORBIT");
  expect(orbit.label).toContain("heart satellites");
  expect(orbit.label).not.toContain("lantern");
  expect(lanterns.goals).toContain("LOVE LANTERNS");
  const ray = await words("valentines-moon-cat"), bow = await words("valentines-meadow-cat");
  expect(ray.goals).toEqual(expect.arrayContaining(["HEART RAY", "ROCKET MAIL"]));
  expect(ray.label).toContain("mail rocket");
  expect(ray.label).not.toContain("bow with");
  expect(bow.goals).toEqual(expect.arrayContaining(["CUPID'S BOW", "AIRMAIL"]));
});
