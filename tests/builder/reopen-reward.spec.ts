// A card this browser has finished keeps its title screen, and the title screen offers the reward a second time.
// The mark is the one the card page already writes when the reward unlocks: hbm:tally:finished:<path>.
import type { Browser, Page } from "@playwright/test";
import { hashAnswer } from "../../packages/spec/src";
import { createCard, expect, freshContext, seed, signUpViaApi, specFor, test } from "./accounts";
import { openDesign, preview } from "./helpers";

const LETTER = "A letter for Sam only.";
const lockedSpec = () => ({ ...specFor("Sam", LETTER), lock: { opensOn: null, password: { ...hashAnswer("COCONUT", "exact"), hint: "A TREAT" } } });

type Sent = string[];

/** A paid card, and a visitor with a browser of their own who never signed in as its buyer. */
async function paidCard(page: Page, browser: Browser, baseURL: string | undefined, spec: unknown) {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, spec);
  seed("pay", card.id);
  const visitor = await freshContext(browser, baseURL);
  const sent: Sent = [];
  visitor.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (r.method() === "POST" && (path === "/api/tally" || path === "/api/opened")) sent.push(`${path} ${r.postData() ?? ""}`.trim());
  });
  // what the engine announces on this page, counted inside the page so a reload starts at zero
  await visitor.addInitScript(() => {
    const seen: string[] = ((window as any).__events = []);
    for (const name of ["hb:started", "hb:reward"]) addEventListener(name, () => seen.push(name));
  });
  return { card, visitor, sent };
}

const ready = async (view: Page, path: string) => {
  await view.goto(path);
  await view.waitForFunction(() => Boolean((window as any).HB?.game));
};
const events = (view: Page) => view.evaluate(() => (window as any).__events as string[]);
const win = (view: Page) => view.evaluate(() => (window as any).HB.ui.unlockReward());
const closeReward = async (view: Page) => {
  await view.locator("#collage [data-close]").click();
  await expect(view.locator("#collage")).not.toHaveAttribute("open", "");
};

test("a finished card offers its reward again after a reload, without a second finish or a second open", async ({ page, browser, baseURL }) => {
  const { card, visitor, sent } = await paidCard(page, browser, baseURL, specFor("Sam", LETTER));
  const view = await visitor.newPage();
  const path = `/c/${card.slug}`;

  // first visit: the title screen has Press start only
  await ready(view, path);
  await expect(view.locator("#btn-start")).toBeVisible();
  await expect(view.locator("#btn-reopen")).toBeHidden();
  await view.locator("#btn-start").click();
  await win(view);
  await expect(view.locator("#collage")).toHaveAttribute("open", "");
  await expect.poll(() => sent).toEqual(["/api/tally " + '{"event":"opened"}', "/api/opened " + `{"slug":"${card.slug}"}`, "/api/tally " + '{"event":"finished"}']);
  const before = sent.length;

  // later: the same card, a new page load. The reward is locked in the game, and one button away on the title screen.
  await ready(view, path);
  await expect(view.locator("#start")).toBeVisible();
  await expect(view.locator("#btn-start")).toBeVisible();
  await expect(view.locator("#btn-reopen")).toBeVisible();
  await expect(view.locator("#btn-reward")).toHaveText("Reward: locked");

  await view.locator("#btn-reopen").click();
  await expect(view.locator("#collage")).toHaveAttribute("open", "");
  await expect(view.locator("#reward-letter")).toContainText(LETTER);
  await closeReward(view);

  // closing it leaves the party running with the reward still unlocked
  await expect(view.locator("#start")).toBeHidden();
  await expect(view.locator("#btn-reward")).toHaveText("♥ Open reward");
  await expect.poll(() => view.evaluate(() => (window as any).HB.game.debug.state.begun)).toBe(true);
  await view.locator("#btn-reward").click();
  await expect(view.locator("#collage")).toHaveAttribute("open", "");
  await closeReward(view);
  await view.locator("#btn-goals").click();
  await expect(view.locator("#reward-status")).toHaveText("Reward: unlocked!");
  await view.locator("#goals [data-close]").last().click();

  // no finish and no open were announced or sent for it
  expect(await events(view)).toEqual([]);
  await view.waitForTimeout(600);
  expect(sent).toHaveLength(before);

  // Press start is still the way to play again, and it is an open, as before
  await ready(view, path);
  await view.locator("#btn-start").click();
  await expect.poll(() => events(view)).toEqual(["hb:started"]);
  await expect(view.locator("#btn-reward")).toHaveText("Reward: locked");
  await expect.poll(() => sent.length).toBe(before + 1);
  await visitor.close();
});

test("a password card asks for its password first and keeps the reward shut, then offers it on the title screen", async ({ page, browser, baseURL }) => {
  const { card, visitor } = await paidCard(page, browser, baseURL, lockedSpec());
  const view = await visitor.newPage();
  const path = `/c/${card.slug}`;
  const unlock = async () => {
    await view.locator("#lock-canvas").press("K");
    await view.locator("#keybox-input").pressSequentially("COCONUT");
    await view.locator("#keybox-input").press("Enter");
    await expect(view.locator("#lock")).toHaveCount(0, { timeout: 20_000 });
  };

  await ready(view, path);
  await expect(view.locator("#lock")).toBeVisible();
  await unlock();
  await expect(view.locator("#btn-reopen")).toBeHidden(); // never won
  await win(view);
  await expect(view.locator("#collage")).toHaveAttribute("open", "");

  await ready(view, path);
  await expect(view.locator("#lock")).toBeVisible();
  // the button is on the page, but behind the lock: not reachable, and even a forced click opens nothing
  expect(await view.locator("#btn-reopen").evaluate((el) => Boolean(el.closest("[inert]")))).toBe(true);
  await view.locator("#btn-reopen").evaluate((el: HTMLElement) => el.click());
  await view.keyboard.press("Enter");
  await view.waitForTimeout(700);
  await expect(view.locator("#collage")).not.toHaveAttribute("open", "");
  expect(await view.locator("#reward-letter").innerText()).toBe("");
  expect(await view.locator("body").innerText()).not.toContain(LETTER);

  await unlock();
  await expect(view.locator("#start")).toBeVisible();
  await expect(view.locator("#btn-reopen")).toBeVisible();
  await expect(view.locator("#collage")).not.toHaveAttribute("open", "");
  await view.locator("#btn-reopen").click();
  await expect(view.locator("#collage")).toHaveAttribute("open", "");
  await expect(view.locator("#reward-letter")).toContainText(LETTER);
  expect(await events(view)).toEqual([]);
  await visitor.close();
});

test("a first visit has no reward button, and blocked storage only means the button is not there", async ({ page, browser, baseURL }) => {
  const { card, visitor } = await paidCard(page, browser, baseURL, specFor("Mia", LETTER));
  const path = `/c/${card.slug}`;
  const view = await visitor.newPage();
  await ready(view, path);
  await expect(view.locator("#btn-reopen")).toBeHidden();
  await win(view);
  await view.close();

  // the same browser, now with storage that throws on every use
  const blocked = await visitor.newPage();
  const errors: string[] = [];
  blocked.on("pageerror", (e) => errors.push(e.message));
  await blocked.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });
  });
  await ready(blocked, path);
  await expect(blocked.locator("#btn-start")).toBeVisible();
  await expect(blocked.locator("#btn-reopen")).toBeHidden();
  await blocked.locator("#btn-start").click();
  await expect(blocked.locator("#start")).toBeHidden();
  expect(errors).toEqual([]);

  // and the mark is per card: another card in the same browser is a first visit
  const other = await createCard(page.request, baseURL, specFor("Mia", LETTER));
  seed("pay", other.id);
  const fresh = await visitor.newPage();
  await ready(fresh, `/c/${other.slug}`);
  await expect(fresh.locator("#btn-reopen")).toBeHidden();
  await visitor.close();
});

test("the builder's preview never shows the reward button", async ({ page }) => {
  await page.addInitScript(() => { (window as any).HB = { finishedBefore: true }; }); // as if the card page had set it: every frame gets it
  await openDesign(page);
  await expect(preview(page).locator("#btn-start")).toBeVisible();
  await expect(preview(page).locator("#btn-reopen")).toBeHidden();
});

for (const [width, height] of [[375, 667], [390, 664], [1280, 800]] as const) {
  test(`the title screen of a finished card fits ${width}x${height}, and the reward button is 44 px high`, async ({ page, browser, baseURL }) => {
    const { card, visitor } = await paidCard(page, browser, baseURL, specFor("Sam", LETTER));
    const path = `/c/${card.slug}`;
    await visitor.addInitScript(([key]) => localStorage.setItem(key!, "1"), [`hbm:tally:finished:${path}`]);
    const view = await visitor.newPage();
    await view.setViewportSize({ width, height });
    await ready(view, path);
    await expect(view.locator("#btn-reopen")).toBeVisible();
    const box = (sel: string) => view.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height }; });
    const [reopen, start, card_] = [await box("#btn-reopen"), await box("#btn-start"), await box(".start-card")];
    expect(reopen.height).toBeGreaterThanOrEqual(44);
    expect(card_.top).toBeGreaterThanOrEqual(0);
    expect(card_.bottom).toBeLessThanOrEqual(height);
    expect(card_.left).toBeGreaterThanOrEqual(0);
    expect(card_.right).toBeLessThanOrEqual(width);
    expect(start.bottom).toBeLessThanOrEqual(reopen.top); // two buttons, not one on the other
    await visitor.close();
  });
}

for (const key of ["Enter", "Space"]) {
  test(`${key} on the reward button opens the reward, not the game`, async ({ page, browser, baseURL }) => {
    await signUpViaApi(page.request, baseURL);
    const card = await createCard(page.request, baseURL, specFor("Sam"));
    seed("pay", card.id, 0);
    const visitor = await freshContext(browser, baseURL), view = await visitor.newPage();
    await view.addInitScript((path) => localStorage.setItem(`hbm:tally:finished:${path}`, "1"), `/c/${card.slug}`);
    await view.goto(`/c/${card.slug}`);
    await view.waitForFunction(() => Boolean((window as any).HB?.game));
    await view.locator("#btn-reopen").focus();
    await view.keyboard.press(key);
    await expect(view.locator("#collage[open]")).toBeVisible();
    await visitor.close();
  });
}
