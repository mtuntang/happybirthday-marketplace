// A player who cannot finish a game can still get the gift: after 10 minutes of play the goals list offers "Skip to your gift".
// The minutes are the game's own clock, so these tests drive the fake clock and never wait.
import { expect, test, type Page } from "@playwright/test";
import demo from "../../apps/web/public/play/fixtures/demo.json" with { type: "json" };
import { debug, openCard } from "./card";
import { advance } from "./determinism";

const DEMO = "fixtures/demo.json";
const SITE = "fixtures/site.json"; // has a password
const MINUTES = 10;

const played = (page: Page) => page.evaluate(() => { const { state } = (window as any).HB.game.debug; return state.begun ? state.t - state.beganAt : 0; }); // seconds of the game's clock since the title screen went
const skip = (page: Page) => page.getByRole("button", { name: "Skip to your gift" });

/** Run the game until `seconds` of play have passed on its clock, in 5 s steps and then the rest. */
async function playUntil(page: Page, seconds: number) {
  while ((await played(page)) < seconds - 10) await advance(page, 5000);
  await advance(page, Math.max(0, Math.round((seconds - (await played(page))) * 1000)));
}

/** Press start, wait for the goals to pop up as they do after 3 s, and close them. */
async function start(page: Page) {
  await page.locator("#btn-start").click();
  await advance(page, 4500);
  await page.locator("#goals [data-close]").first().click();
  await advance(page, 500);
}

/** Open the goals list, the way the star button does. */
async function openGoals(page: Page) {
  await page.locator("#btn-goals").click();
  await expect(page.locator("#goals")).toBeVisible();
}

test.describe("on a card", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test(`the button is not there just before ${MINUTES} minutes of play and is there just after`, async ({ page }) => {
    test.setTimeout(240_000);
    await openCard(page, DEMO);
    await page.evaluate(() => { (window as any).rewards = 0; addEventListener("hb:reward", () => (window as any).rewards++); });
    await start(page);

    // the goals list on its first visit, and after 5 minutes, has no way round the games
    await openGoals(page);
    await expect(skip(page)).toBeHidden();
    await page.locator("#goals [data-close]").first().click();
    await playUntil(page, 5 * 60);
    await openGoals(page);
    await expect(skip(page)).toBeHidden();
    await page.locator("#goals [data-close]").first().click();

    // 9 minutes 59 seconds: still not
    await playUntil(page, MINUTES * 60 - 1);
    expect(await played(page)).toBeLessThan(MINUTES * 60);
    await openGoals(page);
    await expect(skip(page)).toBeHidden();

    // the list is open when the time comes: the button turns up in it
    await advance(page, 2000);
    expect(await played(page)).toBeGreaterThanOrEqual(MINUTES * 60);
    await expect(skip(page)).toBeVisible();
    const box = (await skip(page).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(await debug(page, (d) => d.state.goals.size)).toBe(0); // nothing was earned: the goals are as they were

    // one tap: no question, the goals list closes, and the reward opens as a win opens it
    await skip(page).click();
    await expect(page.locator("#goals")).toBeHidden();
    await expect(page.locator("#collage")).toBeVisible();
    expect(await page.evaluate(() => (window as any).rewards)).toBe(1); // the card page counts the card as finished on this event
    await expect(page.locator("#btn-reward")).toHaveText("♥ Open reward");

    // the party waits behind it and goes on after it, and the goals list now offers the reward, no skip
    const before = await played(page);
    await advance(page, 1000);
    expect(await played(page)).toBe(before);
    await page.locator("#collage [data-close]").click();
    await advance(page, 500);
    expect(await played(page)).toBeGreaterThan(before);
    await openGoals(page);
    await expect(skip(page)).toBeHidden();
    await expect(page.locator("#reward-status")).toHaveText("Reward: unlocked!");
    await page.locator("#btn-open-reward").click();
    await expect(page.locator("#collage")).toBeVisible();
  });

  test("a card left in a hidden tab does not count: the browser stops its frames, and the game's clock with them", async ({ page }) => {
    await openCard(page, DEMO);
    await start(page);
    const before = await played(page);
    await page.clock.fastForward(`${MINUTES + 1}:00`); // the wall clock jumps; no frame runs in a hidden tab
    await advance(page, 100);
    expect(await played(page) - before).toBeLessThan(5);
    await openGoals(page);
    await expect(skip(page)).toBeHidden();
  });

  test("the button is 44 px high at 320 px wide too", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openCard(page, DEMO);
    await start(page);
    await page.evaluate(() => { (window as any).HB.game.debug.state.t += 700; });
    await openGoals(page);
    await expect(skip(page)).toBeVisible();
    expect((await skip(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(page.locator("#goals")).toHaveJSProperty("open", true);
    const within = await page.evaluate(() => { const r = document.getElementById("btn-skip")!.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
    expect(within).toBe(true);
  });
});

/** Make the game believe 11 minutes have gone by, without waiting, in whatever page the engine is in. */
const wind = (where: { evaluate: Page["evaluate"] }) =>
  where.evaluate(() => {
    const { state } = (window as any).HB.game.debug;
    state.begun = true; state.beganAt = 0; state.t += 11 * 60;
    (window as any).HB.ui.updateGoals((window as any).HB.game.GOALS, (window as any).HB.game.goals());
    return { played: state.t - state.beganAt, hidden: document.getElementById("btn-skip")?.hidden ?? true };
  });

test.describe("where there is no gift to skip to", () => {
  test("a card behind its password keeps the lock: the time does not matter", async ({ page }) => {
    await openCard(page, SITE);
    await expect(page.locator("#lock")).toBeVisible();
    const { played, hidden } = await wind(page);
    expect(played).toBeGreaterThanOrEqual(MINUTES * 60); // the game believes it has run long enough
    expect(hidden).toBe(true); // and the lock is still shut
  });

  test("the landing page's demo window, which runs without a title screen, never offers it", async ({ page }) => {
    await openCard(page, `${DEMO}&attract`);
    await advance(page, 1000);
    const { played, hidden } = await wind(page);
    expect(played).toBeGreaterThanOrEqual(MINUTES * 60);
    expect(hidden).toBe(true);
  });

  test("the sample card, when the page opens with no card of its own, never offers it", async ({ page }) => {
    await page.goto("/play/");
    await page.waitForFunction(() => Boolean((window as any).HB?.game));
    const { played, hidden } = await wind(page);
    expect(played).toBeGreaterThanOrEqual(MINUTES * 60);
    expect(hidden).toBe(true);
  });

  test("a preview inside the builder never offers it", async ({ page }) => {
    await page.route("**/host.html", (route) => route.fulfill({ contentType: "text/html", body: '<iframe id="card" src="/play/?preview" style="width:390px;height:700px"></iframe>' }));
    await page.goto("/host.html");
    const frame = page.frameLocator("#card");
    await page.evaluate((spec) => {
      const card = document.getElementById("card") as HTMLIFrameElement;
      addEventListener("message", (e) => { if (e.data?.type === "hb:ready") card.contentWindow!.postMessage({ type: "hb:spec", spec }, location.origin); });
      card.contentWindow!.postMessage({ type: "hb:spec", spec }, location.origin);
    }, demo);
    const inner = page.frames().find((f) => f.url().includes("/play/?preview"))!;
    await inner.waitForFunction(() => Boolean((window as any).HB?.game));
    expect(await inner.evaluate(() => (window as any).HB.preview)).toBe(true);
    const { played, hidden } = await wind(inner);
    expect(played).toBeGreaterThanOrEqual(MINUTES * 60);
    expect(hidden).toBe(true);
    await expect(frame.locator("#btn-skip")).toBeHidden();
  });
});
