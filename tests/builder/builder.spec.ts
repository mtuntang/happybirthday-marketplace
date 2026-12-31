import { PACK_DIRS } from "../../packages/spec/src";
import { KINDS, activePacks, defaultPicks } from "../../apps/web/app/design/draft";
import { DRAFT_KEY, expect, openDesign, preview, readEngine, test } from "./helpers";

const group = (page: import("@playwright/test").Page, kind: string) => page.getByRole("group", { name: kind, exact: true });
const pick = (page: import("@playwright/test").Page, kind: (typeof KINDS)[number], name: string) =>
  group(page, kind.charAt(0).toUpperCase() + kind.slice(1)).locator("label.pack", { hasText: name }).click();

test("the demo switches devices and opens the latest wish even when clicked immediately", async ({ page }) => {
  await page.goto("/");
  for (const [device, width] of [["Phone", 390], ["Desktop", 960]] as const) {
    await page.getByRole("button", { name: device, exact: true }).click();
    await expect.poll(() => preview(page).locator("body").evaluate(() => window.innerWidth)).toBe(width);
  }
  await page.getByLabel("Their name").fill("Mia");
  await page.getByLabel("Your message").fill("Save me a slice!");
  await page.getByRole("button", { name: "Open the wish card" }).click();
  await expect(preview(page).locator("#card-msg")).toHaveText("Save me a slice!");
  await expect(preview(page).locator("#card")).toBeVisible();
  await page.getByRole("link", { name: "Continue with this card" }).click();
  await expect(page.locator("#name")).toHaveValue("Mia");
  await expect(page.locator("#body")).toHaveValue("Save me a slice!");
});

test("landing shows every active pack, and the picks carry into /design", async ({ page }) => {
  await page.goto("/");
  const wanted: Record<string, { id: string; name: string }> = {};
  for (const kind of KINDS) {
    const packs = activePacks(kind);
    const radios = group(page, kind.charAt(0).toUpperCase() + kind.slice(1)).getByRole("radio");
    await expect(radios).toHaveCount(packs.length);
    for (const p of packs) await expect(group(page, kind.charAt(0).toUpperCase() + kind.slice(1)).getByText(p.name, { exact: true })).toBeVisible();
    const last = packs[packs.length - 1]!;
    wanted[kind] = last;
    await pick(page, kind, last.name);
  }
  await page.getByRole("link", { name: "Design your card" }).first().click(); // the title screen's START; the castle repeats it
  await expect(page).toHaveURL(/\/design/);
  for (const kind of KINDS) {
    const name = wanted[kind]!.name;
    await expect(group(page, kind.charAt(0).toUpperCase() + kind.slice(1)).getByRole("radio", { name, checked: true })).toBeVisible();
  }
  await expect(page).toHaveURL(/\/design$/); // the picks are applied, then dropped from the URL
});

// The thumbnail repeats the label beside it, so it is decoration: with a real `alt` the radio read "Cat character Cat".
for (const path of ["/", "/design"]) {
  test(`${path}: every pack radio is named by its label alone, and its thumbnail is decorative`, async ({ page }) => {
    await page.goto(path);
    for (const kind of KINDS) {
      const picker = group(page, kind.charAt(0).toUpperCase() + kind.slice(1));
      for (const p of activePacks(kind)) {
        const radio = picker.getByRole("radio", { name: p.name, exact: true });
        await expect(radio, `${kind} ${p.id} has a radio named exactly "${p.name}"`).toHaveCount(1);
        const thumb = picker.locator(`img[src="/thumbs/${kind}-${p.id}.png"]`);
        await expect(thumb).toHaveAttribute("alt", "");
        await expect(thumb).toHaveAttribute("width", "384"); // the size stays, so the page does not jump as thumbnails load
        await expect(thumb).toHaveAttribute("height", "216");
      }
    }
  });
}

test("an edit never blanks the preview: the card on screen stays until the next one has booted", async ({ page }) => {
  await openDesign(page);
  // Start from a settled preview: one iframe with a running engine. Only the first boot of the page may show nothing.
  await expect(page.locator(".preview iframe")).toHaveCount(1);
  await expect.poll(() => readEngine(page, () => Boolean((window as unknown as { HB?: { game?: unknown } }).HB?.game), null)).toBe(true);
  // Sample every 4 ms whether some visible iframe holds a running engine (`HB.game`, set by its last script).
  await page.evaluate(() => {
    const w = window as unknown as { blanks: number; samples: number };
    w.blanks = w.samples = 0;
    setInterval(() => {
      const shown = [...document.querySelectorAll<HTMLIFrameElement>(".preview iframe")].filter((f) => getComputedStyle(f).opacity !== "0");
      const running = shown.some((f) => Boolean((f.contentWindow as (Window & { HB?: { game?: unknown } }) | null)?.HB?.game));
      w.samples++;
      if (!running) w.blanks++;
    }, 4);
  });
  await page.getByLabel("Name", { exact: true }).fill("Zed");
  await expect(preview(page).locator("#start-name")).toContainText(/zed/i);
  await pick(page, "scenery", "Snowy night");
  await expect.poll(() => readEngine(page, () => (window as unknown as { HB: { pack: { scenery: { id: string } } } }).HB.pack.scenery.id, null)).toBe("snowy-night");
  await expect(page.locator(".preview iframe")).toHaveCount(1); // the outgoing card is gone once the swap ends
  const { blanks, samples } = await page.evaluate(() => {
    const w = window as unknown as { blanks: number; samples: number };
    return { blanks: w.blanks, samples: w.samples };
  });
  expect(samples).toBeGreaterThan(50);
  expect(blanks).toBe(0);
});

test("typing a name updates the preview", { tag: "@safari" }, async ({ page }) => {
  await openDesign(page);
  const greeting = preview(page).locator("#greeting");
  await expect(greeting).not.toContainText(/zed/i);
  await page.getByLabel("Name", { exact: true }).fill("Zed");
  await expect(greeting).toContainText(/zed/i);
  await expect(preview(page).locator("#start-name")).toContainText(/zed/i);
});

test("a glyph the pixel font cannot draw shows an error and keeps the last valid preview", async ({ page }) => {
  await openDesign(page);
  const name = page.getByLabel("Name", { exact: true });
  const greeting = preview(page).locator("#greeting");
  await name.fill("Zed");
  await expect(greeting).toContainText(/zed/i);

  await name.fill("Zed~");
  await expect(page.locator("#name-error")).toHaveText('The pixel font cannot draw "~"'); // the checkout button repeats it, so look in the box's own line
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await page.waitForTimeout(900); // longer than the 400 ms debounce: a bad spec must still not reach the engine
  await expect(greeting).toContainText(/zed/i);
  await expect(greeting).not.toContainText("~");

  await name.fill("Zed2");
  await expect(page.getByText("The pixel font cannot draw")).toHaveCount(0);
  await expect(greeting).toContainText(/zed2/i);
});

test("abandoning a password change keeps the old password, and an answer fits the lock's key box", async ({ page }) => {
  const stored = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").lock?.password, DRAFT_KEY);
  await openDesign(page);
  await page.getByLabel("Password (optional)").fill("coconut");
  await page.getByLabel("Hint", { exact: true }).fill("A TREAT");
  await expect.poll(async () => (await stored())?.hint).toBe("A TREAT");
  const original = await stored();

  await openDesign(page); // a reload forgets the plain answer, so the form offers to change it
  await page.getByRole("button", { name: "Change password" }).click();
  const box = page.getByLabel("New password");
  await box.pressSequentially("HELLO");
  await expect.poll(stored).not.toEqual(original);
  for (let i = 0; i < 5; i++) await box.press("Backspace");
  await expect(box).toHaveValue("");
  await expect.poll(stored).toEqual(original);

  // Forgiving needs a letter. Until there is one the old password stays too.
  await box.pressSequentially("H");
  await expect.poll(stored).not.toEqual(original);
  await page.getByLabel("Forgiving", { exact: true }).click();
  await box.fill("123");
  await expect(page.getByText("needs at least one letter")).toBeVisible();
  await expect.poll(stored).toEqual(original);

  const engine = await (await page.request.get("/play/")).text();
  const keyBox = Number(engine.match(/id="keybox-input"[^>]*maxlength="(\d+)"/)![1]);
  await box.fill("");
  await box.pressSequentially("A".repeat(keyBox + 5));
  await expect(box).toHaveValue("A".repeat(keyBox));
});

test("a password, the lock-screen preview and its hint", async ({ page }) => {
  await openDesign(page);
  await expect(page.getByRole("button", { name: "Lock screen" })).toBeDisabled();

  await page.getByLabel("Password (optional)").fill("coconut");
  await page.getByLabel("Hint", { exact: true }).fill("A TREAT");
  await expect(page.getByRole("button", { name: "Lock screen" })).toBeEnabled();
  await page.getByRole("button", { name: "Lock screen" }).click();

  // The preview reloads about 400 ms after the last edit, and the lock's markup is in the page before
  // the engine starts. Wait until the reloaded engine is running (HB.game) with the new spec.
  await expect
    .poll(() => readEngine(page, () => ((window as any).HB?.game ? (window as any).HB.spec.lock.password?.hint : null), null))
    .toBe("A TREAT");
  const frame = preview(page);
  await expect(frame.locator("#lock")).toBeVisible();
  await frame.locator("#lock-canvas").press("K");
  await expect(frame.locator("#keybox")).toBeVisible(); // the hint text is in the DOM before it opens
  await expect(frame.locator("#keybox-hint")).toContainText("A TREAT");

  await frame.locator("#keybox-input").pressSequentially("WRONG");
  await frame.locator("#keybox-input").press("Enter");
  await expect(frame.locator("#keybox-err")).toHaveText("NOPE! TRY AGAIN");

  await frame.locator("#keybox-input").fill("");
  await frame.locator("#keybox-input").pressSequentially("COCONUT");
  await frame.locator("#keybox-input").press("Enter");
  await expect(frame.locator("#lock")).toHaveCount(0, { timeout: 20_000 }); // the key turns and the lock fades in real time
  await expect(frame.locator("#stage")).toBeVisible();

  // The draft keeps the hash, never the answer.
  const stored = await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY);
  expect(stored).toContain('"hint":"A TREAT"');
  expect(stored!.toUpperCase()).not.toContain("COCONUT");
});

test("the preview loads exactly the picked pack files", async ({ page }) => {
  const loaded: string[] = [];
  page.on("request", (r) => {
    const m = new URL(r.url()).pathname.match(/\/engine\/[^/]+\/js\/packs\/([^/]+)\/([^/]+)\.js$/);
    if (m && r.frame() !== page.mainFrame()) loaded.push(`${m[1]}/${m[2]}`);
  });
  await openDesign(page);
  const p = defaultPicks();
  // the three picked packs, plus the combo's own moment (every combo has one)
  const files = [...KINDS.map((kind) => `${PACK_DIRS[kind]}/${p[kind]}`), `moments/${p.occasion}-${p.scenery}-${p.character}`].sort();
  await expect.poll(() => [...new Set(loaded)].sort()).toEqual(files);
});

for (const kind of KINDS) {
  const packs = activePacks(kind);
  const alt = packs.find((p) => p.id !== defaultPicks()[kind]);
  test(`choosing another ${kind} reloads the preview with that pack`, async ({ page }) => {
    test.skip(!alt, `the catalog has one active ${kind} pack`);
    const loaded: string[] = [];
    page.on("request", (r) => {
      const m = new URL(r.url()).pathname.match(/\/engine\/[^/]+\/js\/packs\/([^/]+)\/([^/]+)\.js$/);
      if (m && r.frame() !== page.mainFrame()) loaded.push(`${m[1]}/${m[2]}`);
    });
    await openDesign(page);
    await expect.poll(() => loaded.length).toBe(KINDS.length + 1); // the three packs and the combo's moment
    loaded.length = 0;

    await pick(page, kind, alt!.name);
    await expect.poll(() => loaded).toContain(`${PACK_DIRS[kind]}/${alt!.id}`);
    expect(loaded).not.toContain(`${PACK_DIRS[kind]}/${defaultPicks()[kind]}`);
    await expect.poll(() => readEngine(page, (k) => (window as any).HB?.spec?.[k], kind)).toBe(alt!.id);
  });
}

test("a reload keeps the draft", async ({ page }) => {
  await openDesign(page);
  await page.getByLabel("Name", { exact: true }).fill("Zed");
  await page.getByLabel("From", { exact: true }).fill("Ann");
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toContain('"name":"Zed"');

  await page.reload();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Zed");
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("Ann");
  await expect(preview(page).locator("#greeting")).toContainText(/zed/i);
});

for (const [label, value] of [
  ["not JSON", "{oops"],
  ["JSON that is not a card", '{"v":1}'],
  ["a card with a collage reward", JSON.stringify({ v: 1, occasion: "birthday", scenery: "meadow", character: "pup", recipient: { name: "Evil", age: null }, message: { body: "", from: "" }, lock: { opensOn: null, password: null }, reward: { kind: "collage", items: [{ src: "https://example.com/a.png", alt: "a" }] } })],
] as const) {
  test(`corrupted storage (${label}) falls back to the default draft`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/design");
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [DRAFT_KEY, value] as const);
    await page.reload();

    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("");
    await expect(preview(page).locator("#greeting")).toBeAttached();
    for (const kind of KINDS) {
      const name = activePacks(kind).find((p) => p.id === defaultPicks()[kind])!.name;
      await expect(group(page, kind.charAt(0).toUpperCase() + kind.slice(1)).getByRole("radio", { name, checked: true })).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}

const slowScripts = (page: import("@playwright/test").Page) =>
  page.route("**/_next/static/**/*.js*", async (route) => {
    await new Promise((done) => setTimeout(done, 1000));
    await route.continue();
  });

test("on a slow connection, a name typed on the landing page as soon as the field takes it reaches the builder link", async ({ page }) => {
  await slowScripts(page);
  await page.goto("/", { waitUntil: "commit" });
  await page.getByLabel("Their name").fill("Maya"); // waits until the field is enabled
  await expect(page.getByRole("link", { name: "Continue with this card" })).toHaveAttribute("href", /#name=Maya$/);
});

test("on a slow connection, a name typed as soon as the form takes it is kept", async ({ page }) => {
  await slowScripts(page);
  await page.goto("/design", { waitUntil: "commit" });
  const name = page.getByLabel("Name", { exact: true });
  await name.fill("Maya"); // waits until the field is enabled
  await expect(preview(page).locator("#greeting")).toBeAttached();
  await expect(name).toHaveValue("Maya");
});

test("typing slowly keeps focus in the field while the preview reloads", async ({ page }) => {
  await openDesign(page);
  const name = page.getByLabel("Name", { exact: true });
  await name.click();
  // The engine focuses its own start button each time it boots, and every edit reboots it.
  await name.pressSequentially("Maya Jo", { delay: 250 });
  await expect(name).toHaveValue("Maya Jo");
  await expect(preview(page).locator("#greeting")).toContainText(/maya jo/i);
});

test("the age field follows the occasion: an anniversary counts years together", async ({ page }) => {
  await openDesign(page);
  await expect(page.getByLabel("Age (optional)")).toBeVisible();
  await pick(page, "occasion", "Anniversary");
  await expect(page.getByLabel("Years together (optional)")).toBeVisible();
  await pick(page, "occasion", "Birthday");
  await expect(page.getByLabel("Age (optional)")).toBeVisible();
});

const greeting = (page: import("@playwright/test").Page) => page.getByRole("radiogroup", { name: "Greeting" });
const checkout = (page: import("@playwright/test").Page) => page.getByRole("button", { name: "Continue to checkout" });

test("Valentine's offers a Greeting with Happy selected, and no Age box", async ({ page }) => {
  await openDesign(page);
  await expect(greeting(page)).toHaveCount(0);
  await pick(page, "occasion", "Valentine's");
  await expect(greeting(page).getByRole("radio")).toHaveCount(2);
  await expect(greeting(page).getByRole("radio", { name: "Happy Valentine's Day", checked: true })).toBeVisible();
  await expect(greeting(page).getByRole("radio", { name: "Be my Valentine", checked: false })).toBeVisible();
  await expect(greeting(page).getByRole("radio", { name: "Happy Valentine's Day" })).toHaveAccessibleDescription("For a partner, a friend or family.");
  await expect(page.locator("#age")).toHaveCount(0);
  await expect(preview(page).locator("#greeting")).toHaveText("Happy Valentine's Day!");
});

test("choosing Be my Valentine rewords the preview, and the choice survives a reload", async ({ page }) => {
  await openDesign(page);
  await pick(page, "occasion", "Valentine's");
  await greeting(page).getByRole("radio", { name: "Be my Valentine" }).check();
  await expect(preview(page).locator("#greeting")).toHaveText("Be my Valentine!");
  await expect.poll(async () => JSON.parse((await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)) ?? "{}").wording).toBe("ask");
  await openDesign(page);
  await expect(greeting(page).getByRole("radio", { name: "Be my Valentine", checked: true })).toBeVisible();
  await expect(preview(page).locator("#greeting")).toHaveText("Be my Valentine!");
  await pick(page, "occasion", "Birthday");
  await pick(page, "occasion", "Valentine's");
  await expect(greeting(page).getByRole("radio", { name: "Be my Valentine", checked: true })).toBeVisible();
  await greeting(page).getByRole("radio", { name: "Happy Valentine's Day" }).check();
  await expect(preview(page).locator("#greeting")).toHaveText("Happy Valentine's Day!");
});

test("Birthday hides Greeting and brings the Age back with its value; the pick waits for the way back", async ({ page }) => {
  await openDesign(page);
  await page.getByLabel("Age (optional)").fill("30");
  await pick(page, "occasion", "Valentine's");
  await greeting(page).getByRole("radio", { name: "Be my Valentine" }).check();
  await pick(page, "occasion", "Birthday");
  await expect(greeting(page)).toHaveCount(0);
  await expect(page.getByLabel("Age (optional)")).toHaveValue("30");
  await expect.poll(async () => "wording" in JSON.parse((await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)) ?? "{}")).toBe(false);
  await pick(page, "occasion", "Valentine's");
  await expect(greeting(page).getByRole("radio", { name: "Be my Valentine", checked: true })).toBeVisible();
});

test("an invalid age typed for a birthday does not block a Valentine's card nobody can fix it on", async ({ page }) => {
  await openDesign(page);
  await page.getByLabel("Age (optional)").fill("200");
  await expect(page.locator("#age-error")).not.toBeEmpty();
  await expect(checkout(page)).toBeDisabled();
  await pick(page, "occasion", "Valentine's");
  await expect(page.locator("#age")).toHaveCount(0);
  await expect(page.locator(".field-error:not(:empty)")).toHaveCount(0);
  await expect(checkout(page)).toBeEnabled();
  await expect(preview(page).locator("#greeting")).toHaveText("Happy Valentine's Day!");
  await pick(page, "occasion", "Birthday");
  await expect(page.getByLabel("Age (optional)")).toHaveValue("");
  await expect(checkout(page)).toBeEnabled();
});
