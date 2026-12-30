// Draws the pictures that show a card outside the game: the one a chat app shows for a link, one per active occasion and one
// for the site (apps/web/public/share), and for the emails the three title bars and a looping GIF of every occasion, scenery
// and character in the catalog, retired packs too (apps/web/public/mail).
//   bun scripts/share-pictures.ts [filter]   (or: bun run share-pictures [filter])
// The filter draws again only the pictures whose file name contains it: `birthday-moon-cat`, `title-ready`, `share/`.
// It is the real party of that card, at 1200x630 for a link, with words in the pixel font. It never shows a name, a photo or the
// message of a card: a chat shows it to everyone in the room. The output is committed, and a test fails when one is missing.
import { chromium } from "@playwright/test";
import { CATALOG } from "../packages/spec/src/catalog";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { activePacks, defaultDraft, defaultPicks, type Picks } from "../apps/web/app/design/draft";
// @ts-expect-error the engine is plain JavaScript with no types
import { createGif } from "../apps/web/public/play/js/gif.js";
import { serve } from "./serve";

const OUT = join(import.meta.dir, "../apps/web/public");
const LOOKS: Record<string, Partial<Picks>> = {
  birthday: { scenery: "meadow", character: "pup" },
  christmas: { scenery: "snowy-night", character: "bunny" },
  anniversary: { scenery: "beach-sunset", character: "cat" },
  valentines: { scenery: "city-rooftop", character: "bunny" },
};
const cards = activePacks("occasion").map((o) => ({ file: `share/${o.id}`, picks: { ...defaultPicks(), ...LOOKS[o.id], occasion: o.id } as Picks, words: ["A CARD FOR YOU!", "TAP TO PLAY"] }));
/** A window in which the stage comes out 240 wide, with sky to spare. */
const VIEW = { width: 650, height: 530 };
const pictures = [...cards, { file: "share/site", picks: defaultPicks(), words: ["PIXEL PARTY", "CARDS YOU CAN PLAY"] }];

// The top of each email (lib/letter-mail.ts): the words in a bar of their own, then the scene of the card.
// Mail apps block fonts, so the words are a picture too.
const TITLES = { ready: ["CARD IS READY!", "TIME TO SEND IT"], opened: ["CARD OPENED!", "THE PARTY HAS STARTED"], thanks: ["THANK YOU!", "A NOTE FOR YOU"] };
const INK = "#241c3a";
const scenes = CATALOG.occasion.flatMap((o) =>
  CATALOG.scenery.flatMap((s) => CATALOG.character.map((c) => ({ file: `mail/${o.id}-${s.id}-${c.id}`, picks: { ...defaultPicks(), occasion: o.id, scenery: s.id, character: c.id } as Picks }))),
);

const WIDTH = 240, HEIGHT = 126, TITLE_HEIGHT = 44;

/** Runs in the page: the stage, cut to 240x126 world pixels, with the words over the sky, as a PNG five times as large. */
function draw({ words }: { words: string[] }): string {
  const HB = (window as any).HB, stage = document.getElementById("stage") as HTMLCanvasElement, W = 240, H = 126;
  const small = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = small.getContext("2d")!;
  // The stage must be exactly as wide, or the table is cut, and taller by the rows that hold the goal counter.
  if (stage.width !== W || stage.height < H + 10) throw new Error(`the stage is ${stage.width}x${stage.height}: change VIEW`);
  x.drawImage(stage, 0, H - stage.height);
  HB.font.text(x, words[0], W / 2 + 2, 14, { color: "m", outline: "K", scale: 3, align: "center" });
  HB.font.text(x, words[0], W / 2, 12, { color: "Y", outline: "K", scale: 3, align: "center" });
  HB.font.text(x, words[1], W / 2, 34, { color: "W", outline: "K", scale: 1, align: "center" });
  const big = Object.assign(document.createElement("canvas"), { width: W * 5, height: H * 5 }), b = big.getContext("2d")!;
  b.imageSmoothingEnabled = false;
  b.drawImage(small, 0, 0, big.width, big.height);
  return big.toDataURL("image/png");
}

/** Runs in the page: the title bar, as a PNG `scale` times as large as its world pixels. */
function title({ words, ink, scale, W, H }: { words: string[]; ink: string; scale: number; W: number; H: number }): string {
  const HB = (window as any).HB;
  const small = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = small.getContext("2d")!;
  x.fillStyle = ink;
  x.fillRect(0, 0, W, H);
  HB.font.text(x, words[0], W / 2, 8, { color: "Y", outline: "K", scale: 3, align: "center" });
  HB.font.text(x, words[1], W / 2, 33, { color: "W", outline: "K", scale: 1, align: "center" });
  const big = Object.assign(document.createElement("canvas"), { width: W * scale, height: H * scale }), b = big.getContext("2d")!;
  b.imageSmoothingEnabled = false;
  b.drawImage(small, 0, 0, big.width, big.height);
  return big.toDataURL("image/png");
}

/** Eleven seconds: in a shorter loop the balloons have no time to rise through the picture, and only bob. */
const FRAMES = 110, FRAME_MS = 100, SCALE = 4;

/** Runs in the page: the party as a loop of `n` frames, drawn by the engine as for the reward's GIF, each as the bare 240x126 pixels in base64. */
function shoot({ n, W, H }: { n: number; W: number; H: number }): string[] {
  const stage = document.getElementById("stage") as HTMLCanvasElement;
  if (stage.width !== W || stage.height < H + 10) throw new Error(`the stage is ${stage.width}x${stage.height}: change VIEW`);
  const film: HTMLCanvasElement[] = (window as any).HB.game.film(n, stage.height - H, n + 1); // and frame n, which must be frame 0
  return film.map((c) => btoa(Array.from(c.getContext("2d")!.getImageData(0, 0, W, H).data, (v) => String.fromCharCode(v)).join("")));
}

/** The GIF of a film that ends where it began. Mail apps show its first frame when they do not play GIFs. */
async function gif(film: Buffer[]): Promise<Buffer> {
  const W = WIDTH * SCALE, big = film.map((d) => {
    const to = new Uint32Array(W * HEIGHT * SCALE), from = new Uint32Array(new Uint8Array(d).buffer);
    for (let i = 0; i < to.length; i++) to[i] = from[(((i / W / SCALE) | 0) * WIDTH) + (((i % W) / SCALE) | 0)]!;
    return new Uint8ClampedArray(to.buffer);
  });
  const out = createGif(W, HEIGHT * SCALE, FRAME_MS);
  await out.shot(film.length, (i: number) => big[i]!, new Uint8Array(W * HEIGHT * SCALE), film);
  return Buffer.from(await out.finish().arrayBuffer());
}

const only = process.argv[2] ?? "";
const server = serve(join(import.meta.dir, "../apps/web/public"), 0);
const browser = await chromium.launch();
const open = async (picks: Picks, reducedMotion: "reduce" | "no-preference") => {
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 1, reducedMotion });
  await page.clock.install({ time: new Date("2026-02-01T11:59:00Z") });
  await page.clock.pauseAt(new Date("2026-02-01T12:00:00Z")); // time moves only in `runFor`
  await page.addInitScript((spec) => {
    let seed = 7;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // every run draws the same picture
    (window as any).CARD_SPEC = spec;
  }, defaultDraft(picks));
  await page.goto(`http://127.0.0.1:${server.port}/play/?attract`);
  await page.waitForFunction(() => Boolean((window as any).HB?.game));
  await page.waitForLoadState("networkidle"); // what loads late must not decide when the first frame is drawn
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise<void>((done) => new ResizeObserver(() => done()).observe(document.getElementById("stage")!.parentElement!))); // the engine has laid out again
  return page;
};
const save = (file: string, bytes: Buffer) => {
  writeFileSync(join(OUT, file), bytes);
  console.log(`${file}  ${bytes.length} bytes`);
};
try {
  for (const folder of ["share", "mail"]) mkdirSync(join(OUT, folder), { recursive: true });
  for (const { file, picks, words } of pictures.filter((p) => p.file.includes(only))) {
    const page = await open(picks, "reduce");
    await page.clock.runFor(1500);
    save(`${file}.png`, Buffer.from((await page.evaluate(draw, { words })).split(",")[1]!, "base64"));
    await page.close();
  }
  const bars = Object.entries(TITLES).filter(([kind]) => `mail/title-${kind}`.includes(only));
  if (bars.length) {
    const page = await open(defaultPicks(), "reduce");
    for (const [kind, words] of bars) save(`mail/title-${kind}.png`, Buffer.from((await page.evaluate(title, { words, ink: INK, scale: SCALE, W: WIDTH, H: TITLE_HEIGHT })).split(",")[1]!, "base64"));
    await page.close();
  }
  for (const { file, picks } of scenes.filter((s) => s.file.includes(only))) {
    const page = await open(picks, "no-preference");
    await page.evaluate(() => (window as any).HB.game.pose(true)); // the pets hold their spots from the start
    // The engine takes a step of 1/60 s per frame, and a run may be one step ahead of another. Count the steps instead of the time.
    const steps = () => page.evaluate(() => Math.round((window as any).HB.game.debug.state.t * 60));
    const present = () => page.evaluate(() => { const p = (window as any).HB.game.debug.partner; return !p || p.present; });
    for (let wait = 0; wait < 3000 && !(await present()); wait++) await page.clock.runFor(5); // never a whole frame, so never two steps at once
    const arrived = await steps();
    while ((await steps()) < arrived + 120) await page.clock.runFor(5);
    const film = (await page.evaluate(shoot, { n: FRAMES, W: WIDTH, H: HEIGHT })).map((frame) => Buffer.from(frame, "base64"));
    const last = film.pop()!;
    if (!last.equals(film[0]!)) throw new Error(`${file}: the film does not come back to its first frame`);
    save(`${file}.gif`, await gif(film));
    await page.close();
  }
} finally {
  await browser.close();
  await server.stop(true);
}
