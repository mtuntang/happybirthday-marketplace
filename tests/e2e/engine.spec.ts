// What the spec drives, checked in the DOM: the reward, the lock, the song, and
// each way the engine gets its spec. Pixels are covered by parity.spec.ts.
import { expect, test, type Page } from "@playwright/test";
import fixtures from "../../apps/web/public/play/fixtures/site.json" with { type: "json" };
import { debug, engineReady, openCard } from "./card";
import { advance, openDeterministic } from "./determinism";
import { enterPassword, unlock } from "./unlock";

const SITE = "fixtures/site.json";
const SHIM = "fixtures/shim.json";
const DEMO = "fixtures/demo.json";

/** Open a spec that exists only in this test. */
async function openInline(page: Page, spec: unknown) {
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: spec }));
  await openCard(page, "fixtures/inline.json");
}

/** The reward opens through `HB.ui.unlockReward`, the same call party.js makes after the last goal. */
async function openReward(page: Page) {
  await page.evaluate(() => (window as any).HB.ui.unlockReward());
  await advance(page, 1000);
  await expect(page.locator("#collage")).toBeVisible();
}

test("letter reward: shim paragraphs and sign render, the collage does not", async ({ page }) => {
  await openCard(page, SHIM);
  await unlock(page, "WARCRIME");
  await openReward(page);
  const paragraphs = page.locator("#reward-letter p:not(.letter-sign)");
  await expect(paragraphs).toHaveCount(4);
  await expect(paragraphs.first()).toHaveText("Happy birthday, Shim!");
  await expect(page.locator("#reward-letter .letter-sign")).toHaveText("your friend ♥");
  await expect(page.locator("#collage-grid")).toBeHidden();
  await expect(page.locator("#collage-title")).toHaveText("Happy Birthday, Shim ♥");
});

test("collage reward: site figures render, the letter does not", async ({ page }) => {
  await openCard(page, SITE);
  await unlock(page);
  await openReward(page);
  const figures = page.locator("#collage-grid figure.polaroid");
  await expect(figures).toHaveCount(6);
  await expect(page.locator("#collage-grid figure.wide")).toHaveCount(1);
  await expect(page.locator("#collage-grid figure.is-gif")).toHaveCount(2);
  await expect(figures.first().locator("img")).toHaveAttribute("src", "/assets/cards/e73dd888-75f6-4908-924e-168d9bd420ba/c4fbef63-865c-4fae-9809-4fdf5f20b65c.png");
  // The `/assets/<key>` paths resolve, so every image decodes.
  await expect
    .poll(() => page.locator("#collage-grid img").evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).naturalWidth > 0)))
    .toEqual(Array(6).fill(true));
  await expect(page.locator("#reward-letter")).toBeHidden();
  await expect(page.locator("#collage-title")).toHaveText("Happy Birthday ♥"); // the site card has no name
  await expect(page.locator("#btn-save-gif")).toHaveCount(0);
});

test("password: null skips the lock and lands on the title screen", async ({ page }) => {
  await openCard(page, DEMO);
  await expect(page.locator("#lock")).toHaveCount(0);
  await expect(page.locator("#start")).toBeVisible();
  await expect(page.locator("#btn-relock")).toBeHidden();
  await expect(page.locator("#greeting")).toHaveText("Happy Birthday, Sam!");
  await expect(page.locator("#subtitle")).toHaveText("7 looks good on you!");
  await page.locator("#btn-start").click();
  await advance(page, 1000);
  await expect(page.locator("#start")).toBeHidden();
});

for (const [name, spec] of [["site", SITE], ["shim", SHIM], ["demo", DEMO]] as const) {
  test(`no welcome song: Replay song is hidden and there is no audio element (${name})`, async ({ page }) => {
    await openCard(page, spec);
    await expect(page.locator("#btn-song")).toBeHidden();
    await expect(page.locator("#welcome-song")).toHaveCount(0);
  });
}

test("the unlock date shows in the lock copy", async ({ page }) => {
  for (const [spec, label] of [
    [SITE, "MONDAY, OCTOBER 12, 2026"],
    [SHIM, "FRIDAY, OCTOBER 16, 2026"],
  ] as const) {
    await openCard(page, spec);
    await page.locator("#lock-canvas").click(); // pokes the present
    await expect(page.locator("#lock-msg")).toContainText(label);
  }
});

test("opensOn: null behaves as if the date has passed", async ({ page }) => {
  await openInline(page, { ...fixtures, lock: { ...fixtures.lock, opensOn: null } });
  await expect(page.locator("#lock-title")).toHaveText("IT'S THE BIG DAY!");
  await expect(page.locator("#lock-count")).toHaveText("★ BIRTHDAY STAR ONLY ★");
});

test("the party ignores the keyboard while the card is locked", async ({ page }) => {
  await openCard(page, SITE);
  const party = () => debug(page, (d) => ({ hero: d.hero.state, sparkles: d.state.fireworks, jet: Boolean(d.jet) }));
  const before = await party();
  for (const key of ["f", "Space", "j"]) await page.locator("#lock-canvas").press(key);
  expect(await party()).toEqual({ ...before, hero: "idle", sparkles: 0 });
  await unlock(page);
  await page.keyboard.press("f");
  expect((await party()).sparkles).toBe(1);
});

test("exact match: the right password opens, a near miss does not", async ({ page }) => {
  await openCard(page, SITE);
  await enterPassword(page, "COCONUTS");
  await expect(page.locator("#keybox-err")).toHaveText("NOPE! TRY AGAIN");
  await expect(page.locator("#keybox-hint")).toHaveText("HINT: THE FLAVOUR OF THE CUPCAKES I BAKED IN 2019");
  await expect(page.locator("#keybox-input")).toHaveAttribute("maxlength", "40");
  await unlock(page, "coconut"); // typed lowercase: the field upper-cases it
  await expect(page.locator("#lock")).toHaveCount(0);
});

test("forgiving match: punctuation and a plural still open, a partial word does not", async ({ page }) => {
  await openCard(page, SHIM);
  await enterPassword(page, "WAR CRI");
  await expect(page.locator("#keybox-err")).toHaveText("NOPE! TRY AGAIN");
  await page.locator("#keybox-input").fill("");
  await page.locator("#keybox-input").pressSequentially("war-crimes!!");
  await page.locator("#keybox-input").press("Enter");
  for (let i = 0; i < 60 && (await page.locator("#lock").count()); i++) await advance(page, 100);
  await expect(page.locator("#lock")).toHaveCount(0);
});

test("recipient and message come from the spec, not the URL", async ({ page }) => {
  await openDeterministic(page, "/play/?spec=fixtures/demo.json&name=Mallory&age=99&msg=hijack");
  await engineReady(page);
  await expect(page.locator("#greeting")).toHaveText("Happy Birthday, Sam!");
  await expect(page).toHaveTitle("Happy Birthday, Sam!");
});

test("the engine loads the three selected packs and their matching moment", async ({ page }) => {
  const packs: string[] = [];
  page.on("request", (r) => { const m = r.url().match(/\/js\/(packs\/[^?]+)/); if (m) packs.push(m[1]); });
  await openCard(page, DEMO);
  expect(packs.sort()).toEqual(["packs/characters/pup.js", "packs/moments/birthday-meadow-pup.js", "packs/occasions/birthday.js", "packs/sceneries/meadow.js"]);
});

test("one failed frame does not stop the party", async ({ page }) => {
  await openCard(page, DEMO);
  await page.locator("#btn-start").click();
  await advance(page, 500);
  const time = () => debug(page, (d) => d.state.t as number);
  await page.evaluate(() => {
    const canvas = CanvasRenderingContext2D.prototype, real = canvas.drawImage;
    canvas.drawImage = () => { canvas.drawImage = real; throw new Error("one bad frame"); };
  });
  await expect(advance(page, 200)).rejects.toThrow("one bad frame"); // the fake clock reports what a frame throws
  const then = await time();
  await advance(page, 1000);
  expect(await time()).toBeGreaterThan(then + 0.9);
});

test.describe("spec sources", () => {
  for (const [what, spec] of [
    ["a data: URL", `data:application/json,${encodeURIComponent(JSON.stringify(fixtures))}`],
    ["another host", "https://evil.example/fixtures/demo.json"],
    ["a protocol-relative host", "//evil.example/fixtures/demo.json"],
    ["a path out of the fixtures", "fixtures/../fixtures/demo.json"],
  ] as const) {
    test(`?spec= refuses ${what}`, async ({ page }) => {
      const refused = page.waitForEvent("console", (m) => m.type() === "error" && m.text().includes("could not load the card spec"));
      await page.goto(`/play/?spec=${encodeURIComponent(spec)}`);
      await refused;
      expect(await page.evaluate(() => (window as any).HB.spec)).toBeUndefined();
    });
  }

  test("window.CARD_SPEC wins over ?spec", async ({ page }) => {
    await page.addInitScript((spec) => ((window as any).CARD_SPEC = spec), { ...fixtures, recipient: { name: "Inline", age: null } });
    await openCard(page, DEMO);
    await expect(page.locator("#greeting")).toHaveText("Happy Birthday, Inline!");
  });

  test("no spec: the demo card", async ({ page }) => {
    await openDeterministic(page, "/play/");
    await engineReady(page);
    await expect(page.locator("#greeting")).toHaveText("Happy Birthday, Sam!");
  });

  test("?preview: the parent posts the spec", async ({ page }) => {
    // A stand-in for the builder: answers hb:ready with a spec.
    await page.route("**/host.html", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<iframe id="f" src="/play/?preview" width="1000" height="700"></iframe>
          <script>addEventListener("message", (e) => {
            if (e.data && e.data.type === "hb:ready")
              e.source.postMessage({ type: "hb:spec", spec: ${JSON.stringify({ ...fixtures, recipient: { name: "Preview", age: 9 } })} }, location.origin);
          });</script>`,
      }),
    );
    await openDeterministic(page, "/host.html");
    const frame = page.frameLocator("#f");
    await expect(frame.locator("#greeting")).toHaveText("Happy Birthday, Preview!");
    await expect(frame.locator("#subtitle")).toHaveText("9 looks good on you!");
  });
});
