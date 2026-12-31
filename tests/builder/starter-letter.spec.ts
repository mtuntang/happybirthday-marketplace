// The letter a new card starts with fits its occasion, and the buyer's own words are never swapped.
import type { Page } from "@playwright/test";
import { DRAFT_KEY, expect, openDesign, test } from "./helpers";

const pick = (page: Page, kind: "Occasion" | "Scenery" | "Character", name: string) => page.getByRole("group", { name: kind, exact: true }).locator("label.pack", { hasText: name }).click();
const firstParagraph = (page: Page) => page.locator("#paragraph-0");

test("a new card starts with a birthday letter, and each occasion you pick brings its own", async ({ page }) => {
  await openDesign(page);
  await expect(firstParagraph(page)).toHaveValue(/birthday/i);
  for (const [name, word] of [["Christmas", /christmas/i], ["Anniversary", /anniversary/i], ["Valentine's", /valentine/i], ["Birthday", /birthday/i]] as const) {
    await pick(page, "Occasion", name);
    await expect(firstParagraph(page)).toHaveValue(word);
  }
  // None of them says cake or birthday on a card that is not a birthday.
  await pick(page, "Occasion", "Christmas");
  await expect(firstParagraph(page)).not.toHaveValue(/cake|birthday/i);
});

test("the Valentine's letter stays the same for both greetings", async ({ page }) => {
  await openDesign(page);
  await pick(page, "Occasion", "Valentine's");
  const letter = await firstParagraph(page).inputValue();
  expect(letter).toMatch(/valentine/i);
  await page.getByRole("radio", { name: /Be my Valentine/ }).check();
  await expect(firstParagraph(page)).toHaveValue(letter);
  await page.getByRole("radio", { name: /Happy Valentine's Day/ }).check();
  await expect(firstParagraph(page)).toHaveValue(letter);
});

test("the buyer's own letter is never swapped, and it is still there after a reload", async ({ page }) => {
  await openDesign(page);
  await pick(page, "Occasion", "Christmas");
  await firstParagraph(page).fill("Thank you for the soup, Mia.");
  await pick(page, "Occasion", "Anniversary");
  await pick(page, "Occasion", "Valentine's");
  await expect(firstParagraph(page)).toHaveValue("Thank you for the soup, Mia.");
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toContain("Thank you for the soup, Mia.");
  await page.reload();
  await expect(firstParagraph(page)).toHaveValue("Thank you for the soup, Mia.");
});

test("the homepage's occasion carries its letter into the builder", async ({ page }) => {
  await openDesign(page, "/design?occasion=christmas");
  await expect(firstParagraph(page)).toHaveValue(/christmas/i);
});
