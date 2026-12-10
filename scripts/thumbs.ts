// Renders one thumbnail per active pack into apps/web/public/thumbs/<kind>-<id>.png.
//   bun scripts/thumbs.ts            (or: bun run thumbs)
// Each thumbnail is the engine's party canvas with that pack swapped into the default card, so the
// pick-lists show the real art. The output is committed, and a test fails when a pack has none.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { serve } from "./serve";
import { KINDS, activePacks, defaultPicks, defaultDraft } from "../apps/web/app/design/draft";
import { openCard } from "../tests/e2e/card";
import { advance, readCanvas } from "../tests/e2e/determinism";

const OUT = join(import.meta.dir, "../apps/web/public/thumbs");
const SETTLE_MS = 2000; // fake time, so the party is mid-scene

const server = serve(join(import.meta.dir, "../apps/web/public"), 0);
const base = `http://127.0.0.1:${server.port}`;
try {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, timezoneId: "UTC", locale: "en-US", baseURL: base });
    for (const kind of KINDS)
      for (const pack of activePacks(kind)) {
        const spec = defaultDraft({ ...defaultPicks(), [kind]: pack.id });
        const page = await context.newPage();
        await page.route("**/play/fixtures/thumb.json", (route) => route.fulfill({ json: spec }));
        await openCard(page, "fixtures/thumb.json");
        await advance(page, SETTLE_MS);
        const { png } = await readCanvas(page, "#stage");
        writeFileSync(join(OUT, `${kind}-${pack.id}.png`), png);
        console.log(`${kind}-${pack.id}.png  ${png.length} bytes`);
        await page.close();
      }
  } finally {
    await browser.close();
  }
} finally {
  await server.stop(true);
}
