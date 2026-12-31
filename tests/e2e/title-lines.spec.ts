import { expect, test, type Page } from "@playwright/test";
import demo from "../../apps/web/public/play/fixtures/demo.json" with { type: "json" };

const CARDS = [
  ["birthday", "Sam", ["Happy Birthday,", "Sam!"]],
  ["birthday", "Sam ♥", ["Happy Birthday,", "Sam ♥!"]],
  ["birthday", "Maximiliana Rose ♥", ["Happy Birthday,", "Maximiliana Rose ♥!"]],
  ["christmas", "Leo", ["Merry Christmas,", "Leo!"]],
  ["anniversary", "Mia", ["Happy Anniversary,", "Mia!"]],
  ["valentines", "Mia Rose ♥", ["Happy Valentine's Day,", "Mia Rose ♥!"]],
  ["birthday", "", ["Happy Birthday!"]],
] as const;

async function open(page: Page, occasion: string, name: string) {
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: { ...demo, occasion, recipient: { ...demo.recipient, name } } }));
  await page.goto("/play/?spec=fixtures/inline.json");
  await page.waitForFunction(() => (window as any).HB?.ui?.openCard && (window as any).HB.game);
  await page.evaluate(() => document.fonts.ready);
}

/** The words of an element, one string for each line on the screen. */
const lines = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => {
    const rows = new Map<number, string>();
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode() as Text | null; node; node = walk.nextNode() as Text | null)
      for (const word of node.data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const row = Math.round(range.getClientRects()[0]!.bottom / 8);
        rows.set(row, `${rows.get(row) ?? ""} ${word[0]}`.trim());
      }
    return [...rows.values()];
  });

for (const width of [390, 360, 320])
  test(`at ${width} px, a title is the greeting on one line and the name on the next`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    for (const [occasion, name, expected] of CARDS) {
      await open(page, occasion, name);
      expect(await lines(page, "#greeting"), `${occasion} ${name}`).toEqual([...expected]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  });

test("on a desktop, a title that fits stays on one line, and a long one breaks before the name", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, "birthday", "Sam ♥");
  expect(await lines(page, "#greeting")).toEqual(["Happy Birthday, Sam ♥!"]);
  await open(page, "valentines", "Mia Rose ♥");
  expect(await lines(page, "#greeting")).toEqual(["Happy Valentine's Day,", "Mia Rose ♥!"]);
});

test("the wish card's title breaks before the name too", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, "valentines", "Mia Rose ♥");
  await page.evaluate(() => (window as any).HB.ui.openCard());
  expect(await lines(page, "#card-title")).toEqual(["Happy Valentine's Day,", "Mia Rose ♥!"]);
});
