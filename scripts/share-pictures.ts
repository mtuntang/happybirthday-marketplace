// Draws the picture a chat app shows for a link, one per active occasion and one for the site, into apps/web/public/share.
//   bun scripts/share-pictures.ts            (or: bun run share-pictures)
// It is the real party of that occasion, at 1200x630, with words in the pixel font. It never shows a name, a photo or the
// message of a card: a chat shows it to everyone in the room. The output is committed, and a test fails when one is missing.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { activePacks, defaultDraft, defaultPicks, type Picks } from "../apps/web/app/design/draft";
import { serve } from "./serve";

const OUT = join(import.meta.dir, "../apps/web/public/share");
const LOOKS: Record<string, Partial<Picks>> = {
  birthday: { scenery: "meadow", character: "pup" },
  christmas: { scenery: "snowy-night", character: "bunny" },
  anniversary: { scenery: "beach-sunset", character: "cat" },
  valentines: { scenery: "city-rooftop", character: "bunny" },
};
const cards = activePacks("occasion").map((o) => ({ file: o.id, picks: { ...defaultPicks(), ...LOOKS[o.id], occasion: o.id } as Picks, words: ["A CARD FOR YOU!", "TAP TO PLAY"] }));
/** A window in which the stage comes out 240 wide, with sky to spare. */
const VIEW = { width: 650, height: 530 };
const pictures = [...cards, { file: "site", picks: defaultPicks(), words: ["PIXEL PARTY", "CARDS YOU CAN PLAY"] }];

/** Runs in the page: the stage, cut to 240x126 world pixels and drawn five times as large, with the words over the sky. */
function draw(words: string[]): string {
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

const server = serve(join(import.meta.dir, "../apps/web/public"), 0);
const browser = await chromium.launch();
try {
  mkdirSync(OUT, { recursive: true });
  for (const { file, picks, words } of pictures) {
    const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 1, reducedMotion: "reduce" });
    await page.clock.install({ time: new Date("2026-02-01T11:59:00Z") });
    await page.clock.pauseAt(new Date("2026-02-01T12:00:00Z")); // time moves only in `runFor`
    await page.addInitScript((spec) => {
      let seed = 7;
      Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // every run draws the same picture
      (window as any).CARD_SPEC = spec;
    }, defaultDraft(picks));
    await page.goto(`http://127.0.0.1:${server.port}/play/?attract`);
    await page.waitForFunction(() => Boolean((window as any).HB?.game));
    await page.clock.runFor(1500);
    const png = Buffer.from((await page.evaluate(draw, words)).split(",")[1]!, "base64");
    writeFileSync(join(OUT, `${file}.png`), png);
    console.log(`${file}.png  ${png.length} bytes`);
    await page.close();
  }
} finally {
  await browser.close();
  await server.stop(true);
}
