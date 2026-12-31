// What the countdown date (`lock.opensOn`) really does, so the builder's note can say it plainly: it changes the lock screen's words and nothing else.
import { expect, test, type Page } from "@playwright/test";
import fixtures from "../../apps/web/public/play/fixtures/site.json" with { type: "json" };
import { openCard } from "./card";
import { advance } from "./determinism";
import { enterPassword, unlock } from "./unlock";

const FAR = "2099-01-01"; // long after the test clock

async function openInline(page: Page, lock: Record<string, unknown>) {
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: { ...fixtures, lock: { ...fixtures.lock, ...lock } } }));
  await openCard(page, "fixtures/inline.json");
}

test("with a password and a day far ahead, the lock counts down, and the password still opens the card before that day", async ({ page }) => {
  await openInline(page, { opensOn: FAR });
  await expect(page.locator("#lock-count")).toContainText("OPENS IN");
  await enterPassword(page, "COCONUT");
  for (let waited = 0; waited < 10_000 && (await page.locator("#lock").count()); waited += 100) await advance(page, 100);
  await expect(page.locator("#lock")).toHaveCount(0); // open, 73 years early
});

test("with a password and a day far ahead, a wrong password does not open it", async ({ page }) => {
  await openInline(page, { opensOn: FAR });
  await enterPassword(page, "NOPE");
  await expect(page.locator("#keybox-err")).toHaveText("NOPE! TRY AGAIN");
  await expect(page.locator("#lock")).toHaveCount(1);
});

test("with a day and no password there is no lock at all, so the day is never shown", async ({ page }) => {
  await openInline(page, { opensOn: FAR, password: null });
  await expect(page.locator("#lock")).toHaveCount(0);
  await expect(page.locator("#start")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("JANUARY 1, 2099");
  await expect(page.locator("body")).not.toContainText("OPENS IN");
});

test("the same card with the day and the password shows the day on the lock", async ({ page }) => {
  await openInline(page, { opensOn: FAR });
  await page.locator("#lock-canvas").click();
  await expect(page.locator("#lock-msg")).toContainText("THURSDAY, JANUARY 1, 2099");
  await unlock(page);
});
