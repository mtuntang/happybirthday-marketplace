// The hint line under the game is at least 11 px on every card, and a hint of two or three lines does not move the game or push
// the game or the buttons off a small phone.
import { expect, test, type Page } from "@playwright/test";
import { COMBOS, comboSpec } from "./combos";

// The pixel font is wider than any fallback, so these runs load it: the real clock and the real fonts, not the fixed ones of the
// goldens. A card with no password goes straight to its title screen.
const OPEN = { lock: { opensOn: null, password: null } };

/** Every line the hint can show on this card: the rotation, for a touch screen and for a keyboard, and the surprise's own line. */
const hintTexts = (page: Page) =>
  page.evaluate(() => {
    const HB = (window as any).HB, out: string[] = [];
    for (const coarse of [true, false]) out.push(...HB.pack.occasion.copy.hints(HB.pack.character, { coarse, ground: HB.pack.scenery.ground, sceneryHint: HB.pack.scenery.hint }));
    if (HB.game.moment && HB.game.moment.hint) out.push(HB.game.moment.hint);
    return [...new Set(out)] as string[];
  });

const rect = (page: Page, sel: string) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width }; });

async function start(page: Page, combo: (typeof COMBOS)[number]) {
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: { ...comboSpec(combo, { name: "Mia", age: 7 }), ...OPEN } }));
  await page.goto("/play/?spec=fixtures/inline.json");
  await page.waitForFunction(() => Boolean((window as any).HB?.game));
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.locator("#btn-start").click();
  await page.waitForTimeout(300);
}

for (const combo of COMBOS) {
  test(`hint size on a small phone: ${combo.id}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await start(page, combo);
    expect(await page.locator("#hint").evaluate((e) => parseFloat(getComputedStyle(e).fontSize)), "the hint is at least 11 px").toBeGreaterThanOrEqual(11);

    const stage = await rect(page, "#stage"), hint0 = await rect(page, "#hint");
    for (const text of await hintTexts(page)) {
      await page.locator("#hint").evaluate((e, t) => { e.textContent = t; }, text);
      const [s, h] = [await rect(page, "#stage"), await rect(page, "#hint")];
      expect(s, `the game does not move when the hint reads "${text}"`).toEqual(stage);
      expect(h.height, `the hint line keeps its height for "${text}"`).toBe(hint0.height);
      expect(await page.locator("#hint").evaluate((e) => e.scrollHeight <= e.clientHeight + 1), `"${text}" fits its line`).toBe(true);
    }

    // everything is on the screen at once, with nothing to scroll to
    const room = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, view: window.innerHeight }));
    expect(room.scroll, "the page does not scroll").toBeLessThanOrEqual(room.view);
    const [bar, hint, frame] = [await rect(page, ".toolbar"), await rect(page, "#hint"), await rect(page, ".stage-frame")];
    expect(bar.bottom, "the buttons are on the screen").toBeLessThanOrEqual(664);
    expect(hint.bottom, "the hint is on the screen").toBeLessThanOrEqual(664);
    expect(frame.top).toBeGreaterThanOrEqual(0);
    expect(stage.height, "the game keeps a usable size").toBeGreaterThan(300);
  });
}

// the longest hints, on the other screens where the line shows
const LONGEST = COMBOS.find((c) => c.id === "valentines-moon-bunny")!;
for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1280, 800]]) {
  test(`hint size at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page, LONGEST);
    expect(await page.locator("#hint").evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(11);
    const stage = await rect(page, "#stage"), hint0 = await rect(page, "#hint");
    for (const text of await hintTexts(page)) {
      await page.locator("#hint").evaluate((e, t) => { e.textContent = t; }, text);
      expect(await rect(page, "#stage"), `the game does not move for "${text}"`).toEqual(stage);
      expect((await rect(page, "#hint")).height).toBe(hint0.height);
      expect(await page.locator("#hint").evaluate((e) => e.scrollHeight <= e.clientHeight + 1), `"${text}" fits`).toBe(true);
    }
    expect((await rect(page, ".toolbar")).bottom).toBeLessThanOrEqual(height);
    expect((await rect(page, "#hint")).bottom).toBeLessThanOrEqual(height);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
  });
}

test("a card whose hints are short keeps the one-line room it always had", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await start(page, COMBOS.find((c) => c.id === "birthday-meadow-pup")!);
  expect((await rect(page, "#hint")).height).toBeLessThan(24);
});
