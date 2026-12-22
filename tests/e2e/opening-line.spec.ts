// The sender's opening line: the pet says it as the party starts, holds it until the goals popup opens,
// and says it again once that popup is closed. A card without one shows no bubble at all.
import { expect, test, type Page } from "@playwright/test";
import demo from "../../apps/web/public/play/fixtures/demo.json" with { type: "json" };
import { clickWorld, debug, openCard } from "./card";
import { advance } from "./determinism";

const LINE = "Remember the lake? Best day ev"; // 30 characters, the most the card takes

async function openWith(page: Page, line: string | undefined) {
  const message = line === undefined ? demo.message : { ...demo.message, line };
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: { ...demo, message } }));
  await openCard(page, "fixtures/inline.json");
}

/** What the pet's bubble shows right now: its text, or null when no bubble is up. */
const bubble = (page: Page) => debug(page, (d) => (d.hero.bubbleT > 0 ? d.hero.bubble : null));

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test.describe(`motion: ${reducedMotion}`, () => {
    test.use({ reducedMotion });

    test("the pet says the line at the start, until the goals popup opens, and again once it is closed", async ({ page }) => {
      await openWith(page, LINE);
      await page.locator("#btn-start").click();
      await advance(page, 1000);
      expect(await bubble(page)).toBe(LINE);
      await expect(page.locator("#live")).toHaveText(LINE);

      await advance(page, 2000); // 3 s in, the popup is still 0.4 s away
      expect(await bubble(page)).toBe(LINE);

      await advance(page, 1000);
      await expect(page.locator("#goals")).toBeVisible();
      expect(await bubble(page)).toBeNull();

      await page.locator("#goals [data-close]").first().click();
      await advance(page, 300);
      expect(await bubble(page)).toBe(LINE);
      await advance(page, 3000);
      expect(await bubble(page)).toBeNull();
    });
  });
}

test("the line does not move the popup or the flyby", async ({ page }) => {
  await openWith(page, LINE);
  await page.locator("#btn-start").click();
  await advance(page, 3300);
  await expect(page.locator("#goals")).toBeHidden();
  await advance(page, 200);
  await expect(page.locator("#goals")).toBeVisible();
  await page.locator("#goals [data-close]").first().click();
  await advance(page, 1400);
  expect(await debug(page, (d) => d.jet() !== null)).toBe(false);
  await advance(page, 300); // 1.5 s after the popup closed, with the line still up
  expect(await debug(page, (d) => d.jet() !== null)).toBe(true);
});

test("a remark the player did not cause cannot replace the line", async ({ page }) => {
  await openWith(page, LINE);
  await page.locator("#btn-start").click();
  await advance(page, 1000);
  await debug(page, (d) => d.throwBall()); // the pet speaks ("fetch!"), but nobody tapped
  await advance(page, 100);
  expect(await bubble(page)).toBe(LINE);
});

test("a reaction to the player's tap replaces the line", async ({ page }) => {
  await openWith(page, LINE);
  await page.locator("#btn-start").click();
  await advance(page, 1000);
  const ball = await debug(page, (d) => ({ x: d.ball.x + 2, y: d.ball.y + 2 }));
  await clickWorld(page, ball.x, ball.y);
  await advance(page, 100);
  const said = await bubble(page);
  expect(said).not.toBeNull();
  expect(said).not.toBe(LINE);
});

test("a card without a line shows no bubble as the party starts", async ({ page }) => {
  await openWith(page, undefined);
  await page.locator("#btn-start").click();
  await advance(page, 1000);
  expect(await bubble(page)).toBeNull();
  await expect(page.locator("#live")).toHaveText("");
  await advance(page, 1800); // the pet's own chatter starts a little after 3 s, so this is all of the quiet
  expect(await bubble(page)).toBeNull();
});
