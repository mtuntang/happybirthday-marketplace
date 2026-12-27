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
import { clickWorld, debug, openCard } from "./card";
import { COMBOS, ORIGINAL, PASSWORD, comboSpec, comboVariant, type Combo } from "./combos";
import { advance, distinctColors, readCanvas } from "./determinism";
import { unlock } from "./unlock";

/** The greeting each occasion puts on the page for the recipient "Mia". */
const GREETING: Record<string, string> = { birthday: "Happy Birthday, Mia!", christmas: "Merry Christmas, Mia!", anniversary: "Happy Anniversary, Mia!", valentines: "Happy Valentine's Day, Mia!" };
/** What each occasion's stage label calls the party. */
const STAGE_LABEL: Record<string, RegExp> = { valentines: /Valentine's party/ };
/** Where each scenery keeps its sun or moon, in world pixels, for a canvas `lw` wide. */
const CELESTIAL: Record<string, (lw: number) => [number, number]> = {
  meadow: (lw) => [Math.round(lw * 0.12) + 6, 28],
  "anniversary-meadow": (lw) => [Math.round(lw * 0.12) + 6, 50],
  "valentines-meadow": (lw) => [Math.round(lw * 0.12) + 6, 52],
  "snowy-night": (lw) => [Math.round(lw * 0.8) + 6, 30],
  "beach-sunset": (lw) => [Math.round(lw * 0.4) + 6, 59],
  // no sun or moon: the ferris wheel takes the tap, and its hub is where the scenery lays it out
  "city-rooftop": (lw) => [Math.round(lw * (lw < 200 ? 0.13 : 0.14)), 57],
};

/** Where `scenery` keeps its sun or moon. A new scenery adds its own row to CELESTIAL above. */
const celestial = (scenery: string, lw: number) => {
  const at = CELESTIAL[scenery];
  if (!at) throw new Error(`add "${scenery}" to CELESTIAL in packs.spec.ts: the plays test taps its sun or moon`);
  return at(lw);
};

/** Open a card that exists only in this test. `extra` adds top-level card fields, such as `wording`. */
async function openCombo(page: Page, combo: Combo, recipient?: { name: string; age: number | null }, extra: Record<string, unknown> = {}) {
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: { ...comboSpec(combo, recipient), ...extra } }));
  await openCard(page, "fixtures/inline.json");
}

/** Everything that went wrong on the page, except the pixel font the tests block on purpose. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/\/fonts\/|packs\/moments\//.test(m.location().url)) errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Run the fake clock in 100 ms steps until `done` holds. */
async function until(page: Page, what: string, done: () => Promise<boolean>, maxMs = 20_000) {
  for (let waited = 0; waited < maxMs; waited += 100) {
    if (await done()) return;
    await advance(page, 100);
  }
  throw new Error(`gave up waiting for ${what}`);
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

function playCombo(combo: Combo) {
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
    await expect(page.locator("#stage")).toHaveAttribute("aria-label", STAGE_LABEL[combo.occasion] ?? new RegExp(combo.occasion, "i"));
    expect(await distinctColors(page, "#stage")).toBeGreaterThan(10);
    const before = await readCanvas(page, "#stage");
    await advance(page, 500);
    expect((await readCanvas(page, "#stage")).png.equals(before.png), "the party canvas animates").toBe(false);
    await advance(page, 1700);
    const goals = await page.locator("#goal-list").innerText();
    const beach = combo.scenery === "beach-sunset", snow = combo.scenery === "snowy-night", roof = combo.scenery === "city-rooftop";
    const target = {
      pup: beach ? "beach ball" : snow ? "snowball" : "the ball",
      cat: beach ? "sea bubble" : snow ? "snowflake" : roof ? "butterfly" : combo.occasion === "christmas" ? "jingle bell" : "butterfly",
      bunny: beach ? "dry sand" : snow ? "snow to uncover" : roof ? "pot a carrot" : "grass to plant",
    };
    expect(goals).toContain(target[combo.character as keyof typeof target]);
    if (combo.occasion === "christmas") {
      expect(goals).toContain(beach ? "BUILD A SAND PAL" : "BUILD A SNOWMAN");
      if (beach) expect(goals).toContain("starfish");
    }
    if (snow) await expect(page.locator("#stage")).toHaveAttribute("aria-label", /crescent moon/);
    if (roof) await expect(page.locator("#stage")).toHaveAttribute("aria-label", /rooftop garden/);
    await page.locator("#goals [data-close]").click();
    await page.waitForTimeout(150);
    await advance(page, 500);

    // the sun or the moon takes the tap, so it is not a sky sparkle; a plain sky tap is
    const lw = await page.evaluate(() => (document.getElementById("stage") as HTMLCanvasElement).width);
    const skyKey = `${combo.occasion}-${combo.scenery}`;
    const [sx, sy] = celestial(skyKey in CELESTIAL ? skyKey : combo.scenery, lw);
    for (let i = 0; i < 3; i++) { await clickWorld(page, sx, sy); await advance(page, 300); }
    expect(await debug(page, (d) => d.state.fireworks), "celestial clicks are not sparkles").toBe(0);

    // every goal but the wish, in the order of the goals sheet: tap what the goal says to tap until it unlocks
    const goalIds = (await debug(page, (_d, game) => game.GOALS.map((g: any) => g.id))) as string[];
    expect(goalIds).toContain("wish");
    for (const id of goalIds.filter((g) => g !== "wish")) {
      const done = () => debug(page, (_d, game, goal) => game.goals().has(goal), id);
      for (let step = 0; step < 200 && !(await done()); step++) {
        const at = await debug(page, (_d, game, goal) => game.next(goal), id);
        if (at) await clickWorld(page, at[0], at[1]);
        await advance(page, 400);
      }
      expect(await done(), `the goal "${id}" unlocks by tapping what next() names`).toBe(true);
    }
    expect(await goalCount(page)).toBe(goalIds.length - 1);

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
    expect((await debug(page, (_d, game) => [...game.goals()].sort())) as string[]).toEqual([...goalIds].sort());
    await expect(page.locator("#btn-goals")).toHaveText(`★ ${goalIds.length}/${goalIds.length}`);
    expect(errors).toEqual([]);
  });
}

for (const combo of COMBOS) playCombo(combo);

// Narrow layouts bring the shore, rose pots and sand pal close to the pet.
test.describe("portrait", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  for (const combo of COMBOS) {
    if (["birthday-beach-sunset-bunny", "anniversary-snowy-night-cat", "christmas-beach-sunset-pup", "valentines-snowy-night-pup", "anniversary-city-rooftop-bunny"].includes(combo.id)) playCombo(combo);
  }
});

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

/** The age rule: 1-7 stick candles, 8 or more one number candle per digit, none given 5. An occasion may own its candles. */
const FOUR_STICKS = new Set(["valentines"]);
for (const occasion of [...new Set(COMBOS.map((c) => c.occasion))]) {
  const combo = COMBOS.find((c) => c.occasion === occasion)!;
  for (const [age, kind, count] of [[1, "stick", 1], [3, "stick", 3], [7, "stick", 7], [8, "digit", 1], [12, "digit", 2], [120, "digit", 3], [null, "stick", 5]] as const) {
    test(`candles: ${occasion} age ${age}`, async ({ page }) => {
      await openCombo(page, combo, { name: "Mia", age });
      const candles = (await debug(page, (d) => d.candles())) as { kind: string; lit: boolean }[];
      if (FOUR_STICKS.has(occasion)) expect(candles.map((c) => c.kind)).toEqual(Array(4).fill("stick"));
      else expect(candles.map((c) => c.kind)).toEqual(Array(count).fill(kind));
      expect(candles.every((c) => c.lit)).toBe(true);
    });
  }
}

test.describe("valentines: the wording choice", () => {
  const VAL = COMBOS.find((c) => c.id === "valentines-meadow-pup")!;
  for (const [wording, name, title] of [
    [undefined, "Mia", "Happy Valentine's Day, Mia!"],
    ["happy", "Mia", "Happy Valentine's Day, Mia!"],
    ["happy", "", "Happy Valentine's Day!"],
    ["ask", "Mia", "Be my Valentine, Mia!"],
    ["ask", "", "Be my Valentine!"],
  ] as const) {
    test(`wording ${wording ?? "missing"}, name "${name}"`, async ({ page }) => {
      await openCombo(page, VAL, { name, age: null }, wording ? { wording } : {});
      await expect(page.locator("#greeting")).toHaveText(title);
    });
  }
});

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

/** The dolphin crosses the horizon at row 62. The bunny's speech starts at row 67. */
const sea = (page: Page) =>
  page.locator("#stage").evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const x0 = Math.round(c.width * 0.4) + 12;
    const px = c.getContext("2d")!.getImageData(x0, c.height - 120 + 40, 70, 26).data;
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

// An occasion may leave a built-in goal off its list. Its trigger still plays (balloons pop, the sky
// sparkles) but reaching its target unlocks nothing, and a pack's own unlock of an unknown id fails loudly.
test("a built-in the occasion leaves out still plays and unlocks nothing", async ({ page }) => {
  test.setTimeout(90_000);
  let patched = false;
  await page.route(/\/js\/packs\/occasions\/birthday\.js(\?.*)?$/, async (route) => {
    const res = await route.fetch();
    const text = await res.text();
    const body = text.replace(/goals: \["wish", "pop", "pet", "gifts", "pinata", "trick", "topgun"\]/, 'goals: ["wish", "pet", "gifts", "pinata", "trick", "topgun"]');
    patched = body !== text;
    await route.fulfill({ response: res, body });
  });
  const errors = watchErrors(page);
  await openCard(page, "fixtures/demo.json");
  expect(patched, "the test served its own goal list").toBe(true);
  await page.locator("#btn-start").click();
  await advance(page, 3500);
  await page.locator("#goals [data-close]").click();
  await page.waitForTimeout(150);
  await advance(page, 500);
  expect(await debug(page, (_d, game) => game.GOALS.map((g: any) => g.id))).toEqual(["wish", "pet", "gifts", "pinata", "fetch", "topgun"]);

  const lw = await page.evaluate(() => (document.getElementById("stage") as HTMLCanvasElement).width);
  for (let i = 0; i < 6; i++) { await clickWorld(page, 25 + ((i * 37) % (lw - 50)), 45); await advance(page, 300); }
  for (let guard = 0; guard < 60 && (await debug(page, (d) => d.state.pops)) < 10; guard++) {
    const at = await debug(page, (d) => { const b = d.balloons.find((x: any) => x.y > 4 && x.y < 100); return b ? [b.x + 4, b.y + 5] as [number, number] : null; });
    if (at) await clickWorld(page, at[0], at[1]);
    await advance(page, 300);
  }
  expect(await debug(page, (d) => [d.state.fireworks >= 5, d.state.pops >= 10])).toEqual([true, true]);
  expect(await goalCount(page)).toBe(0);
  expect(errors).toEqual([]);
});
