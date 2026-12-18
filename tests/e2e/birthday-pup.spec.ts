// The birthday pinata and the pup's own tricks. Both must stay invisible until the player triggers
// them (birthday + meadow + pup is pinned pixel for pixel by parity.spec.ts), so each test also
// checks that nothing has happened before the trigger.
// Set SHOTS=<dir> to write an 8x PNG of the canvas at each step (used for the PR's screenshots).
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";
import { openCard } from "./card";
import { COMBOS, PASSWORD, comboSpec } from "./combos";
import { advance, readCanvas } from "./determinism";
import { unlock } from "./unlock";

const COMBO = COMBOS.find((c) => c.id === "birthday-meadow-pup")!;
const CAT = COMBOS.find((c) => c.id === "birthday-snowy-night-cat")!;

async function openParty(page: Page, combo = COMBO) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.g|packs\/moments\//.test(m.location().url)) errors.push(`console: ${m.text()}`); });
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: comboSpec(combo) }));
  await openCard(page, "fixtures/inline.json");
  await unlock(page, PASSWORD);
  await advance(page, 3100); // the goals popup opens 3 s after the party starts
  await page.locator("#goals [data-close]").click();
  await page.waitForTimeout(150);
  await advance(page, 9000); // the welcome flyby crosses
  await page.evaluate(() => (window as any).HB.game.debug.balloons.splice(0)); // a clear sky
  return errors;
}

const debug = <T, A = undefined>(page: Page, fn: (d: any, game: any, arg: A) => T, arg?: A): Promise<T> =>
  page.evaluate(([src, a]) => (0, eval)(`(${src})`)((window as any).HB.game.debug, (window as any).HB.game, a), [fn.toString(), arg] as const) as Promise<T>;

async function clickWorld(page: Page, x: number, y: number) {
  const p = await page.evaluate(([wx, wy]) => {
    const c = document.getElementById("stage") as HTMLCanvasElement;
    const r = c.getBoundingClientRect();
    const sky = c.height - 120;
    return { x: r.left + (wx / c.width) * r.width, y: r.top + ((wy + sky) / c.height) * r.height };
  }, [x, y]);
  await page.mouse.click(p.x, p.y);
}

/** Tap whatever `HB.game.next(goal)` names, `n` times, 400 ms apart. */
async function tapNext(page: Page, goal: string, n = 1, gap = 400) {
  for (let i = 0; i < n; i++) {
    const at = await debug(page, (_d, game, g) => game.next(g), goal);
    if (at) await clickWorld(page, at[0], at[1]);
    await advance(page, gap);
  }
}

const pinata = (page: Page) => page.evaluate(() => (window as any).HB.packs.occasions.birthday.peek() as { phase: string; hits: number; taps: number; candies: number });

/** The canvas hash of a world-pixel box, to tell whether anything was drawn there. */
const region = (page: Page, x: number, y: number, w: number, h: number) =>
  page.locator("#stage").evaluate((el, [rx, ry, rw, rh]) => {
    const c = el as HTMLCanvasElement;
    const px = c.getContext("2d")!.getImageData(rx, ry + (c.height - 120), rw, rh).data;
    let hash = 0x811c9dc5;
    for (let i = 0; i < px.length; i++) hash = Math.imul(hash ^ px[i], 0x01000193) >>> 0;
    return hash;
  }, [x, y, w, h]);

async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const { png } = await readCanvas(page, "#stage");
  const src = PNG.sync.read(png), k = 8, out = new PNG({ width: src.width * k, height: src.height * k });
  for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) {
    const s = ((Math.floor(y / k) * src.width) + Math.floor(x / k)) * 4, i = (y * out.width + x) * 4;
    for (let j = 0; j < 4; j++) out.data[i + j] = src.data[s + j];
  }
  writeFileSync(join(dir, `${name}.png`), PNG.sync.write(out));
}

for (const combo of [COMBO, CAT]) {
  test.describe(`pinata bash: ${combo.id}`, () => {
    test("drops in after three sky taps, bursts after six whacks, and sparkles can no longer break the goal count", async ({ page }) => {
      test.setTimeout(90_000);
      const errors = await openParty(page, combo);
      const goals = (await debug(page, (_d, game) => game.GOALS.map((g: any) => g.id))) as string[];
      expect(goals.length).toBe(7);
      expect(goals.slice(0, 5)).toEqual(["wish", "pop", "pet", "gifts", "pinata"]);

      // nothing of it on stage before the third tap
      expect((await pinata(page)).phase).toBe("idle");
      await tapNext(page, "pinata", 2, 300);
      expect(await pinata(page)).toMatchObject({ phase: "idle", taps: 2 });

      // the third tap brings it in on a rope
      await tapNext(page, "pinata", 1, 100);
      expect((await pinata(page)).phase).toBe("dropping");
      await advance(page, 400);
      await shot(page, `${combo.id}-pinata-dropping`);
      await advance(page, 2500);
      expect((await pinata(page)).phase).toBe("hanging");
      await shot(page, `${combo.id}-pinata-hanging`);

      // whack it; every whack is a visible change, the sixth bursts it
      for (let hit = 1; hit <= 5; hit++) {
        const at = (await debug(page, (_d, game) => game.next("pinata"))) as [number, number];
        const before = await region(page, Math.round(at[0]) - 14, Math.round(at[1]) - 14, 28, 30);
        await tapNext(page, "pinata", 1, 170); // the stick is at the pinata
        expect((await pinata(page)).hits).toBe(hit);
        expect(await region(page, Math.round(at[0]) - 14, Math.round(at[1]) - 14, 28, 30), `whack ${hit} shows`).not.toBe(before);
        await shot(page, `${combo.id}-pinata-whack-${hit}`);
        await advance(page, 1500);
        expect(await debug(page, (_d, game) => game.goals().has("pinata"))).toBe(false);
      }
      await tapNext(page, "pinata", 1, 250);
      expect(await debug(page, (_d, game) => game.goals().has("pinata")), "the sixth whack bursts it").toBe(true);
      expect((await pinata(page)).candies).toBeGreaterThan(5);
      await shot(page, `${combo.id}-pinata-burst`);
      await advance(page, 900);
      await shot(page, `${combo.id}-pinata-candy`);
      expect(await debug(page, (_d, game) => game.next("pinata"))).toBeNull();

      // the pinata is gone; plain sky taps still make sparkles, any number of them, and break nothing
      await advance(page, 6000);
      for (let i = 0; i < 8; i++) { await clickWorld(page, 20 + i * 17, 14); await advance(page, 200); }
      expect(await debug(page, (_d, game) => game.goals().has("fw"))).toBe(false);
      expect(await debug(page, (d) => d.state.fireworks)).toBeGreaterThanOrEqual(5);
      expect(errors).toEqual([]);
    });

    test("three sky taps spread over more than three seconds do not count", async ({ page }) => {
      await openParty(page, combo);
      for (let i = 0; i < 4; i++) { await clickWorld(page, 150, 8); await advance(page, 3500); }
      expect(await pinata(page)).toMatchObject({ phase: "idle", taps: 1 });
    });
  });
}

test.describe("pup: belly rub, wag, zoomies", () => {
  test("a pet flops it onto its back, the fifth ends in a lap of zoomies", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await openParty(page);
    const peek = () => page.evaluate(() => (window as any).HB.packs.characters.pup.peek());
    const hero = () => debug(page, (d) => ({ x: d.hero.x, state: d.hero.state }));
    expect(await peek(), "calm before it is petted").toBeNull();
    await advance(page, 4000);
    expect(await peek(), "no trick before the player has done anything").toBeNull();

    await tapNext(page, "pet", 1, 250);
    expect(await peek()).toBe("roll");
    await shot(page, "pup-rub-1");
    await advance(page, 120);
    await shot(page, "pup-rub-1b");
    await tapNext(page, "pet", 3, 250); // rubs 2, 3, 4: it stays on its back
    expect(await peek()).toBe("roll");
    expect((await hero()).state).toBe("idle");
    await shot(page, "pup-rub-4");
    expect(await debug(page, (_d, game) => game.goals().has("pet"))).toBe(false);

    const home = (await hero()).x;
    await tapNext(page, "pet", 1, 100); // the fifth
    expect(await debug(page, (_d, game) => game.goals().has("pet"))).toBe(true);
    await advance(page, 1600); // up from the rub
    let ran = 0, far = 0;
    for (let i = 0; i < 80 && (await peek()) === "zoom"; i++) {
      await advance(page, 100);
      far = Math.max(far, Math.abs((await hero()).x - home));
      if (i === 4) await shot(page, "pup-zoomies");
      ran++;
    }
    expect(far, "a lap away from where it lay").toBeGreaterThan(40);
    expect(ran, "the lap takes a few seconds, not forever").toBeLessThan(80);
    expect(await peek()).toBeNull();
    expect(errors).toEqual([]);
  });

  test("a pet while it walks is the usual hearts and hop, not a roll", async ({ page }) => {
    await openParty(page);
    await clickWorld(page, 20, 110); // the ground: it trots over
    await advance(page, 300);
    expect((await debug(page, (d) => d.hero.state))).toBe("walk");
    await tapNext(page, "pet", 1, 50);
    expect(await page.evaluate(() => (window as any).HB.packs.characters.pup.peek())).toBeNull();
  });

  test("once it has been played with, it sniffs the ground and chases its tail", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await openParty(page);
    const peek = () => page.evaluate(() => (window as any).HB.packs.characters.pup.peek());
    await tapNext(page, "pet", 1, 300); // any play at all
    expect(await debug(page, (d) => d.state.pets)).toBe(1);
    await advance(page, 3000);
    const seen = new Set<string>();
    for (let i = 0; i < 1500 && !(seen.has("sniff") && seen.has("chase")); i++) {
      await advance(page, 100);
      const kind = await peek();
      if (kind && !seen.has(kind)) {
        seen.add(kind);
        for (let f = 0; f < 4; f++) { await shot(page, `pup-${kind}-${f}`); await advance(page, 100); } // frames of the trick
      }
      if (i % 80 === 79) await page.keyboard.press("x"); // keep it awake
    }
    expect([...seen]).toEqual(expect.arrayContaining(["sniff", "chase"]));
    expect(errors).toEqual([]);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the pinata hangs without a drop or a swing and still opens; the pup rolls over still and does no lap", async ({ page }) => {
    const errors = await openParty(page);
    const peek = () => page.evaluate(() => (window as any).HB.packs.characters.pup.peek());
    await tapNext(page, "pet", 5, 250);
    expect(await peek()).toBe("roll");
    const home = await debug(page, (d) => d.hero.x);
    await advance(page, 6000);
    expect(await peek(), "no zoomies lap").toBeNull();
    expect(Math.abs((await debug(page, (d) => d.hero.x)) - home)).toBeLessThan(2);

    await tapNext(page, "pinata", 3, 200);
    await advance(page, 100);
    expect((await pinata(page)).phase, "it is simply there").toBe("hanging");
    const at = (await debug(page, (_d, game) => game.next("pinata"))) as [number, number];
    await advance(page, 1000);
    expect(await debug(page, (_d, game) => game.next("pinata")), "it does not swing").toEqual(at);
    await tapNext(page, "pinata", 6, 300);
    expect(await debug(page, (_d, game) => game.goals().has("pinata"))).toBe(true);

    expect(errors).toEqual([]);
  });
});
