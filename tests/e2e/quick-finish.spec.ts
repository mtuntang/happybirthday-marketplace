// After the last goal the celebration starts at once, plays to its end, and the reward opens right behind it.
// The game's own clock (`state.t`) times everything, so the fake clock makes these runs exact.
import { expect, test, type Page } from "@playwright/test";
import { debug } from "./card";
import { COMBOS, openCombo, startParty } from "./combos";
import { advance } from "./determinism";

const combo = COMBOS.find((c) => c.id === "birthday-meadow-pup")!;
const now = (page: Page) => debug(page, (d) => d.state.t as number);
const banner = (page: Page) => debug(page, (d) => (d.banners[0] ? { text: d.banners[0].text as string, t: d.banners[0].t as number } : null));
const open = (page: Page, id: string) => page.locator(id).evaluate((d: HTMLDialogElement) => d.open);
const goalIds = (page: Page) => debug(page, (_d, game) => game.GOALS.map((g: any) => g.id as string)) as Promise<string[]>;
const earn = (page: Page, id: string) => debug(page, (d, _g, goal) => d.unlock(goal), id);

/** Earn every goal but `last`, a tenth of a second apart, as a player does who finishes them in a run. */
async function allBut(page: Page, last: string) {
  for (const id of await goalIds(page)) {
    if (id === last) continue;
    await earn(page, id);
    await advance(page, 100);
  }
}

/** Run the clock in tenths until `done`, and say how long after `t0` it took. */
async function secondsUntil(page: Page, t0: number, done: () => Promise<boolean>, maxS = 15) {
  for (let i = 0; i < maxS * 10; i++) {
    if (await done()) return (await now(page)) - t0;
    await advance(page, 100);
  }
  throw new Error("it never happened");
}

test.beforeEach(async ({ page }) => {
  await openCombo(page, combo);
  await startParty(page);
});

test("the celebration starts within half a second, even behind the banners of goals earned just before", async ({ page }) => {
  await allBut(page, "topgun"); // six banners are waiting, 2.6 s each
  expect((await debug(page, (d) => d.banners.length)) as number, "banners are queued from the earlier goals").toBeGreaterThan(3);
  const t0 = await now(page);
  await earn(page, "topgun");
  await advance(page, 400);
  expect(await banner(page), "the celebration is on screen").toMatchObject({ text: "REWARD UNLOCKED!" });
  expect(await debug(page, (d) => d.state.partyT as number), "the party is on").toBeGreaterThan(5);
  expect((await now(page)) - t0).toBeLessThan(0.55);
});

test("the reward opens when the celebration has played, not before and not later", async ({ page }) => {
  await allBut(page, "topgun");
  await advance(page, 400); // the cake and its candles are not needed: only the banners count
  const t0 = await now(page);
  await earn(page, "topgun");
  let seen = 0; // how long the celebration banner stayed on screen
  const took = await secondsUntil(page, t0, async () => {
    if ((await banner(page))?.text === "REWARD UNLOCKED!") seen = (await now(page)) - t0;
    return open(page, "#collage");
  });
  expect(seen, "the banner played to its end (3.5 s)").toBeGreaterThanOrEqual(3.4);
  expect(took, "the reward opens right when it ends").toBeGreaterThanOrEqual(3.4);
  expect(took).toBeLessThan(3.8);
  expect(await debug(page, (d) => d.banners.length), "no banner is across the print").toBe(0);
});

test("a goal that is not the last one is announced as before", async ({ page }) => {
  await earn(page, "pop");
  expect(await banner(page)).toMatchObject({ text: expect.stringMatching(/^\* .+ \*$/) });
  await advance(page, 100);
  expect(await debug(page, (d) => d.state.partyT as number), "no party yet").toBeLessThanOrEqual(0);
});

test("the wish as the last goal: the card follows the cheer, the reward follows the card", async ({ page }) => {
  await allBut(page, "wish");
  await advance(page, 400);
  const t0 = await now(page);
  await debug(page, (_d, game) => game.blowAll());
  const woke = await secondsUntil(page, t0, async () => (await debug(page, (_d, game) => game.goals().has("wish"))) as boolean);
  const unlockedAt = t0 + woke;
  expect(await banner(page)).toMatchObject({ text: "HAPPY BIRTHDAY!" });
  const cardAfter = await secondsUntil(page, unlockedAt, () => open(page, "#card"));
  expect(cardAfter, "the card opens when the cheer has played (3 s)").toBeGreaterThanOrEqual(2.9);
  expect(cardAfter).toBeLessThan(3.3);
  expect(await open(page, "#collage"), "the reward waits behind the card").toBe(false);
  await page.locator("#card [data-close]").click();
  const rewardAfter = await secondsUntil(page, await now(page), () => open(page, "#collage"), 3);
  expect(rewardAfter, "the reward opens right after the card closes").toBeLessThan(0.8);
});

test("the wish when it is not the last goal keeps its own timing", async ({ page }) => {
  const t0 = await now(page);
  await debug(page, (_d, game) => game.blowAll());
  const done = await secondsUntil(page, t0, async () => (await debug(page, (_d, game) => game.goals().has("wish"))) as boolean);
  const cardAfter = await secondsUntil(page, t0 + done, () => open(page, "#card"));
  expect(cardAfter, "4.2 s after the wish, as always").toBeGreaterThanOrEqual(4.1);
  expect(cardAfter).toBeLessThan(4.5);
});
