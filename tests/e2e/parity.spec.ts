// Pin the current artwork for both legacy cards at desktop and portrait sizes.
// The recordings from the original repos stay in the parent snapshot directory.
import { expect, test } from "@playwright/test";
import { capture, goldenName, STEPS, VARIANTS, VIEWPORTS, type ViewportName } from "./checkpoints";

for (const variant of VARIANTS) {
  for (const viewport of Object.keys(VIEWPORTS) as ViewportName[]) {
    for (const step of STEPS) {
      test(`parity: ${variant.name} ${viewport} ${step}`, async ({ browser, baseURL }) => {
        const shot = await capture(browser, {
          url: `${baseURL}/play/?spec=${variant.spec}`,
          variant,
          viewport,
          step,
        });
        expect(shot.png).toMatchSnapshot(["retro", goldenName(variant, viewport, step)], { maxDiffPixels: 0, threshold: 0 });
      });
    }
  }
}
