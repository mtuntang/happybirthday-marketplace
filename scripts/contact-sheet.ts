// One PNG that tiles every pack combination at the lock, the party and the flyby, upscaled 3x
// with nearest neighbour and labelled, so a reviewer can judge the art at a glance.
//   bun scripts/contact-sheet.ts [out.png]      (default test-results/contact-sheet.png)
//   COMBOS=christmas-snowy-night-cat,... bun scripts/contact-sheet.ts   (only these rows)
//   PACK=bunny bun scripts/contact-sheet.ts docs/screens/contact-sheet-bunny.png   (every combination with that pack)
// It captures with the same code as the e2e goldens (tests/e2e/checkpoints.ts), at the desktop viewport.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, resolve } from "node:path";
import { capture, type Step } from "../tests/e2e/checkpoints";
import { COMBOS, comboSpec, comboVariant } from "../tests/e2e/combos";
import type { CanvasShot } from "../tests/e2e/determinism";

const SCALE = 3;
const STEPS: Step[] = ["lock", "party", "flyby"];
const out = resolve(process.argv[2] ?? "test-results/contact-sheet.png");
const only = process.env.COMBOS?.split(",");
const pack = process.env.PACK;
const combos = COMBOS.filter((c) => (only ? only.includes(c.id) : true) && (pack ? [c.occasion, c.scenery, c.character].includes(pack) : true));
if (!combos.length) throw new Error(`no combination matches COMBOS=${only} PACK=${pack}`);

const freePort = () =>
  new Promise<number>((ok) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => ok(port));
    });
  });

const port = await freePort();
const server = Bun.spawn(["bun", "scripts/serve.ts", "apps/web/public", String(port)], { stdout: "ignore", stderr: "ignore" });
const browser = await chromium.launch();
try {
  for (let i = 0; i < 50; i++) {
    if (await fetch(`http://127.0.0.1:${port}/play/`).then((r) => r.ok, () => false)) break;
    await Bun.sleep(100);
  }
  const shots = new Map<string, CanvasShot>();
  const jobs = combos.flatMap((c) => STEPS.map((step) => ({ c, step })));
  for (let i = 0; i < jobs.length; i += 6) {
    await Promise.all(
      jobs.slice(i, i + 6).map(async ({ c, step }) => {
        const shot = await capture(browser, {
          url: `http://127.0.0.1:${port}/play/?spec=fixtures/inline.json`,
          variant: comboVariant(c),
          viewport: "desktop",
          step,
          spec: comboSpec(c),
        });
        shots.set(`${c.id}/${step}`, shot);
      }),
    );
  }

  const cell = (id: string, step: Step) => {
    const s = shots.get(`${id}/${step}`)!;
    return `<figure><img src="data:image/png;base64,${s.png.toString("base64")}" width="${s.width * SCALE}" height="${s.height * SCALE}"><figcaption>${step}</figcaption></figure>`;
  };
  const html = `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; padding: 16px; background: #2a2540; color: #f4efff; font: 14px/1.3 ui-monospace, Consolas, monospace; }
    section { margin: 0 0 20px; } h2 { margin: 0 0 6px; font-size: 16px; }
    .row { display: flex; gap: 12px; align-items: flex-start; }
    figure { margin: 0; } figcaption { color: #b9b0d8; }
    img { display: block; image-rendering: pixelated; }
  </style>${combos
    .map((c) => `<section><h2>${c.occasion} · ${c.scenery} · ${c.character}</h2><div class="row">${STEPS.map((s) => cell(c.id, s)).join("")}</div></section>`)
    .join("")}`;
  const page = await browser.newPage({ viewport: { width: 1900, height: 800 }, deviceScaleFactor: 1 });
  await page.setContent(html);
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out, fullPage: true });
  console.log(`${out}: ${combos.length} combinations x ${STEPS.length} steps`);
} finally {
  await browser.close();
  server.kill();
}
