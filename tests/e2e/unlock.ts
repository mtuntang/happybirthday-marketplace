// Unlocks the card the way a user does: press K on the lock, type the password, submit.
import type { Page } from "@playwright/test";
import { advance } from "./determinism";

/** From apps/web/public/play/js/lock.js (ANSWER_HASH is its FNV-1a hash). */
export const PASSWORD = "COCONUT";

export async function enterPassword(page: Page, password: string) {
  await page.locator("#lock-canvas").press("K");
  const input = page.locator("#keybox-input");
  await input.pressSequentially(password);
  await input.press("Enter");
}

/**
 * Enter the right password, then run the fake clock until the lock has faded
 * out and the party has started (the engine fires `hb:unlocked` then).
 */
export async function unlock(page: Page, password = PASSWORD) {
  await enterPassword(page, password);
  for (let waited = 0; waited < 10_000; waited += 100) {
    if ((await page.locator("#lock").count()) === 0) return;
    await advance(page, 100);
  }
  throw new Error("lock did not open within 10s of fake time");
}
