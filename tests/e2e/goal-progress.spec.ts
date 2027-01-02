// The goals list says how far a goal that needs several steps has come: "Pet the pup 5 times", and "2/5" on the right.
// A goal with no count (the wish, the flyby) shows nothing, and a finished goal shows no count either.
import { expect, test, type Page } from "@playwright/test";
import { clickWorld, closeGoals, debug } from "./card";
import { advance } from "./determinism";
import { COMBOS, openCombo, startParty, until, watchErrors } from "./combos";

/** Each card's counted goals and what they count to. Every other goal of the card has no count. */
const COUNTED: Record<string, Record<string, number>> = {
  "birthday-meadow-pup": { pop: 10, pet: 5, fetch: 3, pinata: 9 }, // gifts is counted too: its number is the card's own
  "christmas-snowy-night-cat": { pet: 5, deck: 7, snowman: 3, pounce: 3 },
  "anniversary-city-rooftop-bunny": { pet: 5, lanterns: 5, shake: 5, patch: 3 },
  "valentines-beach-sunset-pup": { pet: 5, mail: 5, cupid: 3, fetch: 3 },
  "anniversary-moon-cat": { pet: 5, lanterns: 5, shake: 5, pounce: 3 },
  "valentines-moon-bunny": { pet: 5, mail: 5, cupid: 3, patch: 3 },
};

/** The goals list as the player reads it, one string per goal, keyed by goal id in the order of `GOALS`. */
async function readList(page: Page) {
  await page.locator("#btn-goals").click();
  await expect(page.locator("#goals")).toBeVisible();
  const lines = await page.locator("#goal-list li").evaluateAll((all) => all.map((li) => [...li.children].map((c) => c.textContent).join(" | ")));
  // every count stands on the first line of its goal, and they all end at the same right edge
  const boxes = await page.locator("#goal-list li").evaluateAll((all) => all.flatMap((li) => {
    const count = li.querySelector(".goal-count");
    if (!count) return [];
    const text = document.createRange();
    text.selectNodeContents(li.firstElementChild!);
    const c = count.getBoundingClientRect(), first = text.getClientRects()[0]!;
    return [{ right: Math.round(c.right), off: Math.round(Math.abs(c.top - first.top)), lines: count.getClientRects().length, clear: c.left >= li.firstElementChild!.getBoundingClientRect().right }];
  }));
  expect(new Set(boxes.map((b) => b.right)).size).toBeLessThanOrEqual(1);
  for (const b of boxes) expect(b).toMatchObject({ lines: 1, clear: true });
  for (const b of boxes) expect(b.off).toBeLessThanOrEqual(4);
  await closeGoals(page);
  const ids = (await debug(page, (_d, game) => game.GOALS.map((g: any) => g.id))) as string[];
  return Object.fromEntries(ids.map((id, i) => [id, lines[i]]));
}

for (const id of Object.keys(COUNTED)) {
  const combo = COMBOS.find((c) => c.id === id)!;
  test(`goal progress: ${id}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await openCombo(page, combo);
    await startParty(page);

    const counted = COUNTED[id];
    const start = await readList(page);
    for (const [goal, line] of Object.entries(start)) {
      const of = goal in counted ? counted[goal] : goal === "gifts" ? Number(/ \| 0\/(\d+)$/.exec(line)?.[1]) : null;
      if (of === null) expect(line, `"${goal}" has no count to show`).not.toMatch(/\d+\/\d+$/);
      else expect(line, `"${goal}" shows what it counts to`).toMatch(new RegExp(`^☆ .* \\| 0/${of}$`));
    }
    expect(start.gifts, "presents are counted").toMatch(/ \| 0\/[2-9]$/);

    // one step of each counted goal, then the list shows the number the game itself reports
    for (const goal of Object.keys(counted)) {
      const now = () => debug(page, (_d, game, g) => game.progress(g), goal) as Promise<[number, number] | null>;
      await until(page, `a first step of "${goal}"`, async () => {
        const at = await debug(page, (_d, game, g) => game.next(g), goal);
        if (at) await clickWorld(page, at[0], at[1]);
        return ((await now()) ?? [0])[0] >= 1;
      }, 30_000, 400);
      const [done, of] = (await now())!;
      expect(of, `"${goal}" counts to ${counted[goal]}`).toBe(counted[goal]);
      const list = await readList(page);
      if (done < of) expect(list[goal]).toMatch(new RegExp(`^☆ .* \\| ${done}/${of}$`));
    }

    // a goal that is finished shows no count
    await until(page, "every counted goal", async () => {
      for (const goal of Object.keys(counted)) {
        if (await debug(page, (_d, game, g) => game.goals().has(g), goal)) continue;
        const at = await debug(page, (_d, game, g) => game.next(g), goal);
        if (at) await clickWorld(page, at[0], at[1]);
        return false;
      }
      return true;
    }, 90_000, 400);
    const end = await readList(page);
    for (const goal of Object.keys(counted)) expect(end[goal], `"${goal}" is done`).toMatch(/^★ [^|]*$/);
    expect(errors).toEqual([]);
  });
}

test("a count never passes its end, and a goal with none gives null", async ({ page }) => {
  await openCombo(page, COMBOS.find((c) => c.id === "birthday-meadow-pup")!);
  await startParty(page);
  await debug(page, (d) => { d.state.pops = 99; d.state.pets = 3; });
  await advance(page, 100);
  expect(await debug(page, (_d, game) => [game.progress("pop"), game.progress("pet"), game.progress("wish"), game.progress("topgun")])).toEqual([[10, 10], [3, 5], null, null]);
});
