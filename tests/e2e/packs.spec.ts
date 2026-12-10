// Every occasion x scenery x character the catalog lists plays the same game.
//  - plays: one scripted session per combination, through real clicks, ends at the reward
//  - candles: the age rule, per occasion
//  - ambient motion: each scenery's sky moves, and stops under reduced motion
//  - sun and moon gags: three taps change the sky
//  - goldens: lock, party and flyby of every combination except the original, which
//    parity.spec.ts pins. They freeze the art, they are not parity goldens.
//    Re-record after a deliberate art change: bunx playwright test packs.spec.ts --update-snapshots
import { expect, test, type Page } from "@playwright/test";
import { capture } from "./checkpoints";
import { openCard } from "./card";
import { COMBOS, ORIGINAL, PASSWORD, comboSpec, comboVariant, type Combo } from "./combos";
import { advance, distinctColors, readCanvas } from "./determinism";
import { unlock } from "./unlock";

const GOAL_IDS = ["fetch", "fw", "gifts", "pet", "pop", "topgun", "wish"];

/** The greeting each occasion puts on the page for the recipient "Mia". */
const GREETING: Record<string, string> = { birthday: "Happy Birthday, Mia!", christmas: "Merry Christmas, Mia!", anniversary: "Happy Anniversary, Mia!" };
/** Where each scenery keeps its sun or moon, in world pixels, for a canvas `lw` wide. */
const CELESTIAL: Record<string, (lw: number) => [number, number]> = {
  meadow: (lw) => [Math.round(lw * 0.12) + 6, 28],
  "snowy-night": (lw) => [Math.round(lw * 0.8) + 6, 20],
  "beach-sunset": (lw) => [Math.round(lw * 0.4) + 6, 59],
};

/** Where `scenery` keeps its sun or moon. A new scenery adds its own row to CELESTIAL above. */
const celestial = (scenery: string, lw: number) => {
  const at = CELESTIAL[scenery];
  if (!at) throw new Error(`add "${scenery}" to CELESTIAL in packs.spec.ts: the plays test taps its sun or moon`);
  return at(lw);
};

/** Open a card that exists only in this test. */
async function openCombo(page: Page, combo: Combo, recipient?: { name: string; age: number | null }) {
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: comboSpec(combo, recipient) }));
  await openCard(page, "fixtures/inline.json");
}

/** Everything that went wrong on the page, except the Google Font the tests block on purpose. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/fonts\.g/.test(m.location().url)) errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Read engine state through `HB.game.debug`. `fn` runs in the page, so it cannot see this file's variables: pass them as `arg`. */
const debug = <T, A = undefined>(page: Page, fn: (d: any, game: any, arg: A) => T, arg?: A): Promise<T> =>
  page.evaluate(([src, a]) => (0, eval)(`(${src})`)((window as any).HB.game.debug, (window as any).HB.game, a), [fn.toString(), arg] as const) as Promise<T>;

/** A click at world pixel (x, y), through the real canvas, so tap boxes and the layout count. */
async function clickWorld(page: Page, x: number, y: number) {
  const p = await page.evaluate(([wx, wy]) => {
    const c = document.getElementById("stage") as HTMLCanvasElement;
    const r = c.getBoundingClientRect();
    const sky = c.height - 120; // the world is 120 px tall; a tall screen adds sky above it
    return { x: r.left + (wx / c.width) * r.width, y: r.top + ((wy + sky) / c.height) * r.height };
  }, [x, y]);
  await page.mouse.click(p.x, p.y);
}

/** Run the fake clock in 100 ms steps until `done` holds. */
async function until(page: Page, what: string, done: () => Promise<boolean>, maxMs = 20_000) {
  for (let waited = 0; waited < maxMs; waited += 100) {
    if (await done()) return;
    await advance(page, 100);
  }
  throw new Error(`gave up waiting for ${what}`);
}

/** Click at the point `where()` names until `done` holds; a tap another thing took (a balloon) is simply retried. */
async function clickUntil(page: Page, what: string, where: () => Promise<[number, number] | null>, done: () => Promise<boolean>, attempts = 12) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const at = await where();
    if (at) await clickWorld(page, at[0], at[1]);
    await advance(page, 400);
    if (await done()) return;
  }
  throw new Error(`clicking never achieved: ${what}`);
}

/** Unlock, sit through the goals popup, close it, and let the welcome flyby pass. */
async function startParty(page: Page) {
  await unlock(page, PASSWORD);
  await advance(page, 3100); // the goals popup opens 3 s after the party starts
  await page.locator("#goals [data-close]").click();
  await page.waitForTimeout(150); // the dialog's close event is a real-time task
  await advance(page, 9000); // closing it schedules the welcome flyby 1.5 s out; let it cross
}

/** The sky tests look for the scenery's own motion, so clear the balloons: their strings sway even under reduced motion. */
const clearBalloons = async (page: Page) => {
  await debug(page, (d) => d.balloons.splice(0).length);
  await advance(page, 50); // the canvas shows the last frame drawn, so draw one without them
};

const goalCount = (page: Page) => debug(page, (_d, game) => game.goals().size);

for (const combo of COMBOS) {
  test(`plays: ${combo.id}`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await openCombo(page, combo);

    // the lock, then the party, worded by the occasion and drawn by the scenery and character
    await advance(page, 500);
    await expect(page.locator("#lock")).toBeVisible();
    expect(await distinctColors(page, "#lock-canvas")).toBeGreaterThan(5);
    await unlock(page, PASSWORD);
    await advance(page, 1000);
    await expect(page.locator("#greeting")).toHaveText(GREETING[combo.occasion]);
    await expect(page.locator("#stage")).toHaveAttribute("aria-label", new RegExp(`${combo.occasion}`, "i"));
    expect(await distinctColors(page, "#stage")).toBeGreaterThan(10);
    const before = await readCanvas(page, "#stage");
    await advance(page, 500);
    expect((await readCanvas(page, "#stage")).png.equals(before.png), "the party canvas animates").toBe(false);
    await advance(page, 1700);
    await page.locator("#goals [data-close]").click();
    await page.waitForTimeout(150);
    await advance(page, 500);

    // the sun or the moon takes the tap, so it is not a sky sparkle; a plain sky tap is
    const lw = await page.evaluate(() => (document.getElementById("stage") as HTMLCanvasElement).width);
    const [sx, sy] = celestial(combo.scenery, lw);
    for (let i = 0; i < 3; i++) { await clickWorld(page, sx, sy); await advance(page, 300); }
    expect(await debug(page, (d) => d.state.fireworks), "celestial clicks are not sparkles").toBe(0);

    // sky sparkles x5
    let tap = 0;
    await clickUntil(page, "5 sky sparkles", async () => [25 + ((tap++ * 37) % (lw - 50)), 45], async () => (await debug(page, (d) => d.state.fireworks)) >= 5);
    // pet x5
    await clickUntil(page, "5 pets", () => debug(page, (d) => [d.hero.x + 12, 98 + d.hero.jy] as [number, number]),
      async () => (await debug(page, (d) => d.state.pets)) >= 5, 20);
    // all three presents
    for (let i = 0; i < 3; i++) {
      await clickUntil(page, `present ${i + 1}`,
        () => debug(page, (d) => { const g = d.gifts().find((x: any) => !x.open); return g ? ([g.x + 5, g.y + 5] as [number, number]) : null; }),
        async () => (await debug(page, (d) => d.gifts().filter((x: any) => x.open).length)) >= i + 1);
    }
    // fetch x3: tap the ball, the character chases it, carries it back and drops it
    for (let i = 0; i < 3; i++) {
      await until(page, "the ball at rest", () => debug(page, (d) => d.ball.state === "rest" && d.hero.state !== "eat"));
      await clickUntil(page, `throw ${i + 1}`, () => debug(page, (d) => [d.ball.x + 2, d.ball.y + 2] as [number, number]),
        async () => (await debug(page, (d) => d.ball.state)) !== "rest");
      await until(page, `fetch ${i + 1}`, async () => (await debug(page, (d) => d.state.fetches)) >= i + 1, 40_000);
    }
    // pop 10 balloons
    for (let guard = 0; guard < 60 && (await debug(page, (d) => d.state.pops)) < 10; guard++) {
      const at = await debug(page, (d) => { const b = d.balloons.find((x: any) => x.y > 4 && x.y < 100); return b ? [b.x + 4, b.y + 5] as [number, number] : null; });
      if (at) await clickWorld(page, at[0], at[1]);
      await advance(page, 300);
    }
    expect(await debug(page, (d) => d.state.pops)).toBeGreaterThanOrEqual(10);
    // the flyer, then its barrel roll
    await page.locator("#btn-jet").click();
    await until(page, "the flyer", () => debug(page, (d) => !!d.jet()));
    await clickUntil(page, "the barrel roll", () => debug(page, (d) => (d.jet() ? [d.jet().x + 20, d.jet().y + 7] as [number, number] : null)),
      () => debug(page, (_d, game) => game.goals().has("topgun")));
    expect(await goalCount(page)).toBe(6);

    // the wish: blow out every candle by hand
    for (let guard = 0; guard < 20; guard++) {
      const c = await debug(page, (d) => { const x = d.candles().find((k: any) => k.lit); return x ? [x.x + x.w / 2, x.y + 3] as [number, number] : null; });
      if (!c) break;
      await clickWorld(page, c[0], c[1]);
      await advance(page, 150);
    }
    expect(await debug(page, (d) => d.candles().every((k: any) => !k.lit))).toBe(true);

    // the wish card opens first; the reward opens after it, with no help from the test
    await until(page, "the wish card", () => page.locator("#card").evaluate((d: HTMLDialogElement) => d.open));
    await page.locator("#card [data-close]").click();
    await page.waitForTimeout(150);
    await until(page, "the reward", () => page.locator("#collage").evaluate((d: HTMLDialogElement) => d.open), 12_000);
    await expect(page.locator("#collage")).toBeVisible();
    expect((await debug(page, (_d, game) => [...game.goals()].sort())) as string[]).toEqual(GOAL_IDS);
    await expect(page.locator("#btn-goals")).toHaveText("★ 7/7");
    expect(errors).toEqual([]);
  });
}

test("fixtures/christmas-cat-snowy.json opens and is worded by the christmas pack", async ({ page }) => {
  await openCard(page, "fixtures/christmas-cat-snowy.json");
  await expect(page.locator("#start-title")).toHaveText("MerryChristmas!"); // two lines
  await unlock(page, PASSWORD);
  await advance(page, 1000);
  await expect(page.locator("#greeting")).toHaveText("Merry Christmas, Mia!");
  await expect(page.locator("#subtitle")).toHaveText("8 years of Christmas magic!");
  await expect(page.locator("#btn-jet")).toHaveText("Sleigh flyby");
  await expect(page.locator(".goal-intro")).toContainText("special Christmas reward");
  expect(await debug(page, (d) => d.candles().map((c: any) => c.ch))).toEqual(["8"]); // age 8: one number candle
});

test("fixtures/anniversary-bunny-beach.json opens and is worded by the anniversary pack", async ({ page }) => {
  await openCard(page, "fixtures/anniversary-bunny-beach.json");
  await expect(page.locator("#start-title")).toHaveText("HappyAnniversary!"); // two lines
  await unlock(page, "SUNSET");
  await advance(page, 1000);
  await expect(page.locator("#greeting")).toHaveText("Happy Anniversary, Sam!");
  await expect(page.locator("#subtitle")).toHaveText("10 years together, and counting!");
  await expect(page.locator("#btn-jet")).toHaveText("Biplane flyby");
  await expect(page.locator(".goal-intro")).toContainText("special anniversary reward");
  expect(await debug(page, (d) => d.candles().map((c: any) => c.ch))).toEqual(["1", "0"]); // 10 years: one number candle per digit
});

/** The age rule: 1-7 stick candles, 8 or more one number candle per digit, none given 5. */
for (const occasion of [...new Set(COMBOS.map((c) => c.occasion))]) {
  const combo = COMBOS.find((c) => c.occasion === occasion)!;
  for (const [age, kind, count] of [[1, "stick", 1], [3, "stick", 3], [7, "stick", 7], [8, "digit", 1], [12, "digit", 2], [120, "digit", 3], [null, "stick", 5]] as const) {
    test(`candles: ${occasion} age ${age}`, async ({ page }) => {
      await openCombo(page, combo, { name: "Mia", age });
      const candles = (await debug(page, (d) => d.candles())) as { kind: string; lit: boolean }[];
      expect(candles.map((c) => c.kind)).toEqual(Array(count).fill(kind));
      expect(candles.every((c) => c.lit)).toBe(true);
    });
  }
}

/** Sky pixels in the top 60 rows. Nothing but the scenery draws there once the flyby has passed. */
const sky = (page: Page) =>
  page.locator("#stage").evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const px = c.getContext("2d")!.getImageData(0, 0, c.width, 60).data;
    let h = 0x811c9dc5;
    for (let i = 0; i < px.length; i++) h = Math.imul(h ^ px[i], 0x01000193) >>> 0;
    return h;
  });

/** The first combination of each scenery, to open it on its own. */
const SCENERIES = [...new Set(COMBOS.map((c) => c.scenery))].map((scenery) => ({ scenery, combo: COMBOS.find((c) => c.scenery === scenery)! }));

for (const { scenery, combo } of SCENERIES) {
  test(`${scenery}: the sky moves while motion is allowed`, async ({ page }) => {
    await openCombo(page, combo);
    await startParty(page);
    await clearBalloons(page);
    const a = await sky(page);
    await advance(page, 3000);
    expect(await sky(page), "the sky moves").not.toBe(a);
  });
}

const SNOWY = COMBOS.find((c) => c.id === "christmas-snowy-night-cat")!;
const BEACH = COMBOS.find((c) => c.id === "anniversary-beach-sunset-bunny")!;

/** Sea pixels in the dolphin's lane: the rows it leaps through, to the right of the sun and clear of the character's speech bubble. */
const sea = (page: Page) =>
  page.locator("#stage").evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const x0 = Math.round(c.width * 0.4) + 12;
    const px = c.getContext("2d")!.getImageData(x0, c.height - 120 + 40, 70, 44).data;
    let h = 0x811c9dc5;
    for (let i = 0; i < px.length; i++) h = Math.imul(h ^ px[i], 0x01000193) >>> 0;
    return h;
  });

test.describe("prefers-reduced-motion", () => {
  test.use({ reducedMotion: "reduce" });

  for (const { scenery, combo } of SCENERIES) {
    test(`${scenery}: the sky is still`, async ({ page }) => {
      await openCombo(page, combo);
      await startParty(page);
      await clearBalloons(page);
      const a = await sky(page);
      await advance(page, 3000);
      expect(await sky(page), "the sky is still").toBe(a);
    });
  }

  test("the moon's gag: three taps put on a nightcap and paint an aurora", async ({ page }) => {
    await openCombo(page, SNOWY);
    await startParty(page);
    await clearBalloons(page);
    const lw = await page.evaluate(() => (document.getElementById("stage") as HTMLCanvasElement).width);
    const [mx, my] = celestial("snowy-night", lw);
    const still = await sky(page);
    for (let i = 0; i < 3; i++) { await clickWorld(page, mx, my); await advance(page, 400); }
    await advance(page, 3000); // the floating text and sparks are gone by now
    expect(await sky(page)).not.toBe(still);
    expect(await debug(page, (d) => d.state.fireworks)).toBe(0);
  });

  test("the sun's gag: three taps set the sun while a dolphin leaps, a fourth brings it back", async ({ page }) => {
    await openCombo(page, BEACH);
    await startParty(page);
    const lw = await page.evaluate(() => (document.getElementById("stage") as HTMLCanvasElement).width);
    const [sx, sy] = celestial("beach-sunset", lw);
    /** Hashes of the sky and the sea with no balloon in front of either. */
    const look = async () => { await clearBalloons(page); return { sky: await sky(page), sea: await sea(page) }; };
    const before = await look();
    for (let i = 0; i < 3; i++) { await clickWorld(page, sx, sy); await advance(page, 300); }
    await advance(page, 400); // mid-leap
    const midLeap = (await look()).sea;
    await advance(page, 3000); // landed, and the floating text and sparks are gone
    const set = await look();
    expect(set.sky, "the sun has set").not.toBe(before.sky);
    expect(midLeap, "a dolphin was in the air").not.toBe(set.sea);
    await clickWorld(page, sx, sy);
    await advance(page, 3000);
    expect(await look(), "the sun is back and the sea is as it was").toEqual(before);
    expect(await debug(page, (d) => d.state.fireworks)).toBe(0);
  });
});

// goldens: the art of every combination the parity goldens do not cover
for (const combo of COMBOS.filter((c) => c.id !== ORIGINAL)) {
  for (const step of ["lock", "party", "flyby"] as const) {
    test(`golden: ${combo.id} ${step}`, async ({ browser, baseURL }) => {
      test.setTimeout(60_000); // a whole session in a fresh context; a busy machine can stretch it past 30 s
      const shot = await capture(browser, {
        url: `${baseURL}/play/?spec=fixtures/inline.json`,
        variant: comboVariant(combo),
        viewport: "desktop",
        step,
        spec: comboSpec(combo),
      });
      expect(shot.png).toMatchSnapshot(`${combo.id}-${step}.png`, { maxDiffPixels: 0, threshold: 0 });
    });
  }
}
