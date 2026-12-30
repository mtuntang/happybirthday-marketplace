// Renders one thumbnail per active pack into apps/web/public/thumbs/<kind>-<id>.png.
//   bun scripts/thumbs.ts            (or: bun run thumbs)
// Each thumbnail shows what makes its pack different, drawn from the pack's own data:
//   character  a close-up of the sprite, standing, wearing the default occasion's hat
//   scenery    the backdrop alone: sky, hills, ground and what drifts in it, with no character or party
//   occasion   the table with the centerpiece, lit candles and the hat
// A headless page loads the engine's sprites.js, font.js, the three pack files and packs.js (what
// boot.js loads, minus the party), then draws only the wanted part at one logical pixel per pixel and
// scales it by an integer factor. Nothing is random or timed, so every run writes the same bytes.
// The output is committed. A test fails when a pack has no thumbnail or two of a kind are identical.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { serve } from "./serve";
import { KINDS, activePacks, defaultPicks, defaultDraft } from "../apps/web/app/design/draft";

const OUT = join(import.meta.dir, "../apps/web/public/thumbs");
/** Every thumbnail is this big (16:9), whatever its kind. */
const SIZE = { width: 384, height: 216 };
/** The art's own pixel grid per kind, and the whole-number scale that brings it to SIZE. */
const FRAME = {
  character: { w: 48, h: 27, scale: 8 },
  occasion: { w: 96, h: 54, scale: 4 },
  scenery: { w: 192, h: 108, scale: 2 },
} as const;
const DIRS = { character: "characters", occasion: "occasions", scenery: "sceneries" } as const;

/** Runs in the page, so it can use nothing from this file. Throws when the art does not fit its frame. */
function drawThumb({ kind, frame }: { kind: string; frame: { w: number; h: number; scale: number } }): string {
  const HB = (window as any).HB;
  const P = HB.PALETTE;
  const { character, occasion, scenery } = HB.pack;
  const canvas = (w: number, h: number) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const dot = (c: CanvasRenderingContext2D, x: number, y: number, col: string) => {
    c.fillStyle = P[col] || col;
    c.fillRect(Math.round(x), Math.round(y), 1, 1);
  };
  const out = canvas(frame.w, frame.h);
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  const fill = (col: string) => {
    ctx.fillStyle = P[col];
    ctx.fillRect(0, 0, frame.w, frame.h);
  };

  if (kind === "character") {
    // Composed the way the engine's renderHero draws an idle, eyes-open character.
    const A = character.anchors, CS = character.sprites, { ox, oy, h } = character.buffer;
    const buf = canvas(ox * 2 + character.width + 8, h);
    const b = buf.getContext("2d")!;
    HB.draw(b, CS.body, ox, oy);
    HB.draw(b, CS.legs.stand, ox, oy + A.legs.y);
    HB.draw(b, CS.tail[0], ox + A.tail.x, oy + A.tail.y);
    const hat = A[occasion.hat.anchor];
    HB.draw(b, occasion.hat.sprite, ox + hat.x, oy + hat.y);
    // The tight box around the drawn pixels, so every character is centred the same way.
    const d = b.getImageData(0, 0, buf.width, buf.height).data;
    let x0 = buf.width, y0 = buf.height, x1 = -1, y1 = -1;
    for (let y = 0; y < buf.height; y++)
      for (let x = 0; x < buf.width; x++)
        if (d[(y * buf.width + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0 + 1, ht = y1 - y0 + 1;
    if (w > frame.w - 2 || ht > frame.h - 2) throw new Error(`character ${character.id} is ${w}x${ht}, too big for ${frame.w}x${frame.h}`);
    fill("C");
    const dx = Math.floor((frame.w - w) / 2), dy = Math.floor((frame.h - ht) / 2);
    ctx.fillStyle = P.g; // the ground shadow, as in the party
    ctx.fillRect(Math.floor((frame.w - A.shadowW) / 2), dy + ht, A.shadowW, 1);
    ctx.drawImage(buf, x0, y0, w, ht, dx, dy, w, ht);
  } else if (kind === "scenery") {
    // The scenery's own runtime, given the helpers party.js hands it, with a fixed seed instead of Math.random.
    const LW = frame.w, LH = 120, GROUND = LH - 20;
    const seeded = (seed: number) => () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const r = seeded(1);
    const env = {
      LW, SKY: 0, LH, GROUND, occasion: occasion.id, REDUCED: true, state: { partyT: 0 }, P, draw: HB.draw, dot, seeded,
      rand: (a: number, b: number) => a + r() * (b - a),
      pick: (a: any[]) => a[(r() * a.length) | 0],
      clamp: (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
      inBox: () => false, particles: [], sfx: {}, floatText() {}, burst() {}, rebake() {},
      beat: (rate: number, _cycle = 1, clock = 0) => clock * rate, faller: () => ({ place() {}, end() {} }), film: null, TAU: Math.PI * 2, // a still, never a film
      on: () => () => {}, intent: { tone: "loud", pace: 1 }, partner: null,
      ground: { material: { id: "default", prints: "none", fall: "land", sound: null, smoke: { kind: "smoke", colors: null }, dig: null }, dig: () => null, drop() {}, print() {}, clearPrints() {} },
    };
    const run = scenery.create(env);
    const world = canvas(LW, LH);
    const wc = world.getContext("2d")!;
    run.layout();
    run.bake(wc);
    run.drawBack(wc, 0);
    run.drawMid(wc, 0);
    run.drawFront(wc, 0);
    ctx.drawImage(world, 0, 0); // the top `frame.h` rows: sky down to the first grass
  } else {
    // Leave room above the new cakes for the flames and centre the hat beside them.
    const table = { x: 12, y: frame.h - 9 };
    const cp = occasion.centerpiece.layout(table);
    fill("C");
    const bg = ctx.getImageData(0, 0, 1, 1).data;
    HB.draw(ctx, occasion.sprites.table || HB.SPRITES.TABLE, table.x, table.y);
    for (const p of cp.parts) HB.draw(ctx, p.sprite, p.x, p.y);
    for (const c of occasion.centerpiece.candles(5, cp.anchor)) {
      HB.draw(ctx, occasion.sprites.candle, c.x, c.y, { swaps: { a: c.color } });
      HB.draw(ctx, occasion.sprites.flame[0], c.x + Math.floor(c.w / 2) - 2, c.y - 5);
    }
    const hat = HB.compileSprite(occasion.hat.sprite);
    ctx.imageSmoothingEnabled = false;
    const w = hat.width * 3, h = hat.height * 3;
    ctx.drawImage(hat, Math.round(frame.w * 0.75 - w / 2), Math.round((frame.h - h) / 2), w, h);
    const top = ctx.getImageData(0, 0, frame.w, 1).data;
    for (let i = 0; i < top.length; i += 4)
      if (top[i] !== bg[0] || top[i + 1] !== bg[1] || top[i + 2] !== bg[2]) throw new Error(`occasion ${occasion.id} touches the top edge: its centerpiece does not fit`);
  }

  const big = canvas(frame.w * frame.scale, frame.h * frame.scale);
  const bc = big.getContext("2d")!;
  bc.imageSmoothingEnabled = false;
  bc.drawImage(out, 0, 0, big.width, big.height);
  return big.toDataURL("image/png");
}

const server = serve(join(import.meta.dir, "../apps/web/public"), 0);
const base = `http://127.0.0.1:${server.port}`;
try {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 400, height: 300 }, deviceScaleFactor: 1, timezoneId: "UTC", locale: "en-US", baseURL: base });
    await context.route("**/thumb.html", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>thumbs</title>" }));
    for (const kind of KINDS) {
      const frame = FRAME[kind];
      if (frame.w * frame.scale !== SIZE.width || frame.h * frame.scale !== SIZE.height) throw new Error(`${kind} frame does not scale to ${SIZE.width}x${SIZE.height}`);
      for (const pack of activePacks(kind)) {
        // The other two kinds stay at their defaults, so a thumbnail differs only by its own pack.
        const spec = defaultDraft({ ...defaultPicks(), [kind]: pack.id });
        const page = await context.newPage();
        const problems: string[] = [];
        page.on("pageerror", (e) => problems.push(e.message));
        page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(m.text()));
        await page.goto("/thumb.html");
        await page.evaluate((spec) => {
          (window as any).HB = { spec, packs: { characters: {}, occasions: {}, sceneries: {}, moments: {} } };
        }, spec);
        const scripts = ["sprites", "font", ...KINDS.map((k) => `packs/${DIRS[k]}/${spec[k]}`), "packs"];
        for (const name of scripts) await page.addScriptTag({ url: `/play/js/${name}.js` });
        const url = await page.evaluate(drawThumb, { kind, frame });
        if (problems.length) throw new Error(`${kind}-${pack.id}: ${problems.join("; ")}`);
        const png = Buffer.from(url.split(",")[1], "base64");
        writeFileSync(join(OUT, `${kind}-${pack.id}.png`), png);
        console.log(`${kind}-${pack.id}.png  ${png.length} bytes`);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.stop(true);
}
