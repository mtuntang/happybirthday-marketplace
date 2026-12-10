// Pixel parity: the spec-driven engine, fed each fixture, must draw exactly what
// the original repos drew. Goldens come from `bun run record-goldens`; CI only
// needs the goldens, not the originals.
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { capture, diffPixels, goldenName, GOLDEN_SUBDIR, STEPS, VARIANTS, VIEWPORTS, type ViewportName } from "./checkpoints";

for (const variant of VARIANTS) {
  for (const viewport of Object.keys(VIEWPORTS) as ViewportName[]) {
    for (const step of STEPS) {
      test(`parity: ${variant.name} ${viewport} ${step}`, async ({ browser, baseURL }, testInfo) => {
        const shot = await capture(browser, {
          url: `${baseURL}/play/?spec=${variant.spec}`,
          variant,
          viewport,
          step,
        });
        const golden = readFileSync(join(testInfo.project.testDir, GOLDEN_SUBDIR, goldenName(variant, viewport, step)));
        const differing = diffPixels(shot.png, golden);
        if (differing) await testInfo.attach("actual.png", { body: shot.png, contentType: "image/png" });
        expect(differing, `${differing} pixels differ from the original (canvas ${shot.width}x${shot.height})`).toBe(0);
      });
    }
  }
}
