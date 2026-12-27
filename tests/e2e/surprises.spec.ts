// Every Valentine's surprise and every city-rooftop and Moon surprise (birthday, Christmas, anniversary) plays to its end:
// one tap starts it, it runs by itself, the pets are on stage again afterwards and the player can start it once more.
// The ones that send a pet off the stage also bring it back when the reward opens in the middle of the act.
import { expect, test, type Page } from "@playwright/test";
import { clickWorld, debug } from "./card";
import { COMBOS, MOON_SURPRISES, openCombo, ROOFTOP_SURPRISES, startParty, until, watchErrors, type Combo } from "./combos";
import { advance } from "./determinism";

const SURPRISES = COMBOS.filter((c) => c.occasion === "valentines" || ROOFTOP_SURPRISES.includes(c.id) || MOON_SURPRISES.includes(c.id));
/** Taps a surprise needs to run through once: the pearl in the beach clam opens on the third knock. */
const KNOCKS: Record<string, number> = { "valentines-beach-sunset-cat": 3 };
const HIDES = [
  "valentines-snowy-night-bunny", "valentines-beach-sunset-bunny", "valentines-city-rooftop-bunny",
  "birthday-city-rooftop-cat", "birthday-city-rooftop-bunny", "christmas-city-rooftop-bunny",
  "birthday-moon-cat", "birthday-moon-bunny", "christmas-moon-bunny", "anniversary-moon-cat", "valentines-moon-cat", "valentines-moon-bunny",
];
/** One surprise per scenery, played on a phone as well. */
const ON_PHONE = [
  "valentines-meadow-pup", "valentines-snowy-night-bunny", "valentines-beach-sunset-cat", "valentines-city-rooftop-bunny",
  "birthday-city-rooftop-bunny", "christmas-city-rooftop-pup", "anniversary-city-rooftop-bunny",
  "birthday-moon-cat", "christmas-moon-cat", "anniversary-moon-bunny", "valentines-moon-pup",
];

const spot = (page: Page) => debug(page, (_d, game) => game.moment.next() as [number, number] | null);
/** Who is on stage. A card with one pet has no partner to lose, so it always counts as on stage. */
const stage = (page: Page) => debug(page, (d) => ({ hero: !d.hero.away, partner: !d.partner || !d.partner.away }));

/** Open the card and play it to the point where a surprise can be tapped. */
async function arrive(page: Page, combo: Combo) {
  const errors = watchErrors(page);
  await openCombo(page, combo, { name: "Mia", age: null });
  await startParty(page);
  expect(await debug(page, (_d, game) => game.moment?.found()), "nobody has found it yet").toBe(false);
  await until(page, "the surprise to be ready", async () => (await spot(page)) !== null);
  return errors;
}

/** Tap what `next()` names until the surprise has started, and return once it is running. */
async function start(page: Page) {
  let found = false;
  for (let tries = 0; tries < 12 && !found; tries++) {
    const at = await spot(page);
    if (at) await clickWorld(page, at[0], at[1]);
    await advance(page, 250);
    found = await debug(page, (_d, game) => game.moment.found());
  }
  expect(found, "tapping the spot next() names finds the surprise").toBe(true);
}

/** Run the clock until the surprise is over and can be played again. */
const finish = (page: Page) => until(page, "the surprise to end", async () => (await spot(page)) !== null, 60_000, 250);

function play(combo: Combo) {
  test(`surprise: ${combo.id}`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await arrive(page, combo);
    for (let knock = 1; knock <= (KNOCKS[combo.id] ?? 1); knock++) {
      if (knock > 1) await until(page, `knock ${knock} to be possible`, async () => (await spot(page)) !== null, 20_000, 250);
      await start(page);
      expect(await spot(page), "the surprise is running: its spot takes no second tap").toBeNull();
    }
    await finish(page);
    expect(await stage(page), "both pets are on stage").toEqual({ hero: true, partner: true });
    expect(await debug(page, (_d, game) => game.moment.found())).toBe(true);
    expect(errors).toEqual([]);
  });
}

for (const combo of SURPRISES) play(combo);

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  for (const combo of SURPRISES) play(combo);
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  for (const combo of SURPRISES.filter((c) => ON_PHONE.includes(c.id))) play(combo);
});

test.describe("the reward opens in the middle of the ride", () => {
  for (const combo of SURPRISES.filter((c) => HIDES.includes(c.id))) {
    test(`the pets come back: ${combo.id}`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors = await arrive(page, combo);
      await start(page);
      await until(page, "the pets to leave the stage", async () => !(await stage(page)).hero, 20_000, 100);
      await advance(page, 700);
      const lonely = await debug(page, (d) => !d.partner);
      expect(await stage(page), "the act has taken them away").toEqual({ hero: false, partner: lonely });

      await page.evaluate(() => (window as any).HB.ui.unlockReward());
      await until(page, "the reward", () => page.locator("#collage").evaluate((d: HTMLDialogElement) => d.open), 5000, 100);
      await advance(page, 1000);
      expect(await stage(page), "the reward brought both pets back").toEqual({ hero: true, partner: true });

      await page.evaluate(() => (document.getElementById("collage") as HTMLDialogElement).close());
      await page.waitForTimeout(150);
      await finish(page);
      expect(await stage(page), "they stay on stage once the reward closes").toEqual({ hero: true, partner: true });
      expect(errors).toEqual([]);
    });
  }
});
