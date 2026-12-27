// The christmas rooftop's ferris wheel takes taps in a circle that reaches over the top of the tree.
// A tap on the tree top there must still crown the tree, or the first goal can never be finished.
import { expect, test } from "@playwright/test";
import { clickWorld, debug } from "./card";
import { COMBOS, PASSWORD, openCombo } from "./combos";
import { advance } from "./determinism";
import { unlock } from "./unlock";

test("christmas rooftop: a tap on the tree top inside the ferris wheel's circle crowns the tree", async ({ page }) => {
  const combo = COMBOS.find((c) => c.id === "christmas-city-rooftop-pup")!;
  await openCombo(page, combo);
  await advance(page, 500);
  await unlock(page, PASSWORD);
  await advance(page, 5000);
  await page.locator("#goals [data-close]").click();
  await page.waitForTimeout(150);
  await advance(page, 500);

  const hung = () => debug(page, () => (window as any).HB.christmasTree.hung());
  for (let step = 0; step < 40 && (await hung()) < 6; step++) {
    const at = await debug(page, (_d, game) => game.next("deck"));
    if (at) await clickWorld(page, at[0], at[1]);
    await advance(page, 400);
  }
  expect(await hung(), "every bauble is hung, only the star is left").toBe(6);
  expect(await debug(page, (_d, game) => game.goals().has("deck"))).toBe(false);

  // Where the wheel's tap circle (radius 13) and the tree's box overlap.
  const spot = await page.evaluate(() => {
    const HB = (window as any).HB;
    const { wheel } = HB.packs.sceneries["city-rooftop"].stage;
    const tree = HB.christmasTree.tree();
    return { x: wheel.x, y: tree.y + 4, inWheel: Math.hypot(0, tree.y + 4 - wheel.y) < 13, inTree: tree.y + 4 >= tree.y + 3 };
  });
  expect(spot.inWheel && spot.inTree, "the spot lies in both targets").toBe(true);
  await clickWorld(page, spot.x, spot.y);
  await advance(page, 400);
  expect(await debug(page, (_d, game) => game.goals().has("deck")), "the tap crowned the tree").toBe(true);
});
