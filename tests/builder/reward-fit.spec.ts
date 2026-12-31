// The recipient's reward print is all on screen, with its buttons, from the very first layout on a short phone.
// The print is sized for the room that is left under the title, so anything that changes the room AFTER that first
// layout leaves the print too tall until the window is resized. With more than four photos the buttons under the print
// grow when the "1/3" between the arrows is filled in.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import demo from "../../apps/web/public/play/fixtures/demo.json" with { type: "json" };

const PHOTO = readFileSync("apps/web/public/sample/dog.webp");
const CARD = "e73dd888-75f6-4908-924e-168d9bd420ba"; // a card's stored photos: they add "Download all" and the line about keeping them

const SHORT_PHONES = [
  { width: 390, height: 664 },
  { width: 375, height: 667 },
  { width: 360, height: 640 },
  { width: 320, height: 568 },
  { width: 844, height: 390 }, // a phone held sideways
];

const photos = (count: number) => ({
  kind: "collage" as const,
  items: Array.from({ length: count }, (_, i) => ({ src: `/assets/cards/${CARD}/photo-${i}.webp`, alt: `Photo ${i + 1} for Sam` })),
});

/** Open a card of Sam's and its reward, the way finishing the goals does. Returns at once: nothing has been resized yet. */
async function openReward(page: Page, reward: unknown) {
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: { ...demo, message: { body: "", from: "Mia" }, reward } }));
  await page.route("**/assets/cards/**", (route) => route.fulfill({ body: PHOTO, contentType: "image/webp" }));
  await page.goto("/play/?spec=fixtures/inline.json");
  await page.waitForFunction(() => Boolean((window as any).HB?.game));
  await page.evaluate(() => (window as any).HB.ui.unlockReward());
  await expect(page.locator("#collage")).toBeVisible();
}

/** How far the print and the buttons run past what is on screen, in CSS px. 0 for all of it in view. */
const overflow = (page: Page) =>
  page.evaluate(() => {
    const tray = document.querySelector<HTMLElement>(".print-tray")!;
    const dialog = document.getElementById("collage")!;
    const buttons = [...dialog.querySelectorAll<HTMLElement>(".frame-plaque .btn, #make-one")].filter((el) => el.offsetParent);
    return {
      print: Math.max(0, tray.scrollHeight - tray.clientHeight),
      dialog: Math.max(0, Math.round(dialog.getBoundingClientRect().bottom - innerHeight)),
      buttons: Math.max(0, Math.round(Math.max(...buttons.map((el) => el.getBoundingClientRect().bottom)) - innerHeight)),
    };
  });

for (const size of SHORT_PHONES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size, hasTouch: true });

    for (const count of [3, 6, 11]) {
      test(`${count} stored photos: the whole print and its buttons are on screen at once, in both shapes`, async ({ page }) => {
        await openReward(page, photos(count));
        expect(await overflow(page)).toEqual({ print: 0, dialog: 0, buttons: 0 });
        for (const shape of ["portrait", "landscape"]) {
          await page.locator(`[data-shape="${shape}"]`).click();
          await expect(page.locator(`[data-shape="${shape}"]`)).toHaveAttribute("aria-pressed", "true");
          expect(await overflow(page), shape).toEqual({ print: 0, dialog: 0, buttons: 0 });
        }
      });
    }

    test("a letter keeps its buttons on screen (a long letter scrolls inside the print, never the buttons)", async ({ page }) => {
      await openReward(page, { kind: "letter", paragraphs: ["Happy birthday, Sam!", "Thank you for a great year."], sign: "with love" });
      const { dialog, buttons } = await overflow(page);
      expect({ dialog, buttons }).toEqual({ dialog: 0, buttons: 0 });
    });
  });
}
