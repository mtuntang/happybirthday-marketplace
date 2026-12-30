import { expect, test } from "./helpers";

test("the reading font draws f and i as two letters", async ({ page }) => {
  await page.goto("/design");
  await page.evaluate(() => document.fonts.ready);
  const line = page.locator("#checkout-note");
  const drawn = async (text: string) => {
    await line.evaluate((el, t) => (el.textContent = t), text);
    return line.screenshot();
  };
  // U+200C between two letters stops a font from joining them.
  expect((await drawn("not finished, first")).equals(await drawn("not f\u200Cinished, f\u200Cirst"))).toBe(true);
});
