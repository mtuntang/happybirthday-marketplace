// The Moon: what its residents do when tapped.
import { expect, test } from "@playwright/test";
import { clickWorld } from "./card";
import { COMBOS, openCombo, startParty, watchErrors } from "./combos";
import { advance } from "./determinism";

const combo = (id: string) => COMBOS.find((c) => c.id === id)!;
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
