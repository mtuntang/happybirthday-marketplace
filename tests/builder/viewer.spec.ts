// /c/<slug>: the paid card at its permanent link.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { openDesign } from "./helpers";
import { api, createCard, expect, freshContext, seed, signUpViaApi, signUpViaUi, specFor, test } from "./accounts";

const SHOTS = resolve("test-results/screenshots");

/** Console errors and uncaught exceptions from the app's own origin. The suite blocks third-party fonts, which log their own errors. */
function watch(page: import("@playwright/test").Page) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/packs\/moments\//.test(m.location().url) && new URL(m.location().url || "http://x/").hostname === "127.0.0.1" && problems.push(`console: ${m.text()}`));
  page.on("dialog", (d) => {
    problems.push(`dialog: ${d.message()}`);
    void d.dismiss();
  });
  return problems;
}

test("/c/<slug> is a 404 while unpaid, serves the stored card once paid, and ignores ?spec=", { tag: "@safari" }, async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Zed"));

  const visitor = await freshContext(browser, baseURL); // the link is public: no cookie needed
  const view = await visitor.newPage();
  const unpaid = await view.goto(`/c/${card.slug}`);
  expect(unpaid?.status()).toBe(404);
  await expect(view.getByRole("heading", { name: "404" })).toBeVisible();
  expect(await view.content()).not.toContain("Zed"); // the 404 does not leak the card

  seed("pay", card.id);

  const requested: string[] = [];
  view.on("request", (r) => requested.push(new URL(r.url()).pathname + new URL(r.url()).search));
  const problems = watch(view);
  const res = (await view.goto(`/c/${card.slug}?spec=fixtures/demo.json`))!;
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toBe("private, no-store");
  expect(res.headers()["x-robots-tag"]).toBe("noindex");
  expect(res.headers()["referrer-policy"]).toBe("no-referrer");

  // what a chat app reads: our picture, at a full address that answers, and nothing that names the card
  const tag = (name: string) => view.locator(`meta[property="${name}"]`).getAttribute("content");
  const picture = await visitor.request.get((await tag("og:image"))!);
  expect([picture.status(), picture.headers()["content-type"]]).toEqual([200, "image/png"]);
  expect(`${await tag("og:title")} ${await tag("og:description")}`).not.toMatch(/zed/i);

  await expect(view.locator("#greeting")).toContainText(/zed/i); // the stored card, not demo.json's "Sam"
  await expect(view.locator("#greeting")).not.toContainText(/sam/i);
  expect(await view.evaluate(() => (window as any).HB.spec.recipient.name)).toBe("Zed");
  expect(await view.evaluate(() => (window as any).HB.spec.recipient.age)).toBe(7);

  await view.waitForFunction(() => Boolean((window as any).HB?.game));
  const engineFiles = requested.filter((path) => path.startsWith("/engine/")).map((path) => path.replace(/^\/engine\/[0-9a-f]{12}\//, ""));
  expect(engineFiles.filter((file) => file.endsWith(".js")).sort()).toEqual([
    "js/after-packs.js",
    "js/before-packs.js",
    "js/boot.js",
    "js/packs/characters/pup.js",
    "js/packs/moments/birthday-meadow-pup.js",
    "js/packs/occasions/birthday.js",
    "js/packs/sceneries/meadow.js",
  ]);
  expect(requested.filter((p) => p.startsWith("/play/fixtures/"))).toEqual([]); // ?spec= was never fetched
  expect(problems).toEqual([]);

  // The same card without the query string.
  await view.goto(`/c/${card.slug}`);
  await expect(view.locator("#greeting")).toContainText(/zed/i);
  await visitor.close();
});

test("slugs that are not live cards are all the same 404", async ({ page }) => {
  for (const slug of ["a".repeat(22), "short", "..%2F..%2Fetc", "a".repeat(40)]) {
    const res = await page.goto(`/c/${slug}`);
    expect(res?.status(), slug).toBe(404);
    expect(res?.headers()["cache-control"]).toBe("private, no-store");
  }
});

test("markup in a letter paragraph is text, and a script-breaking name never gets in", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const mine = api(page.request, baseURL);

  const bad = await mine.post(specFor("</script>"));
  expect(bad.status()).toBe(422); // the pixel font cannot draw "<", so the schema refuses it

  const evil = "</script><img src=x onerror=window.__pwned=1><!-- $& \u2028end";
  const card = await createCard(page.request, baseURL, specFor("Zed", evil));
  seed("pay", card.id);

  const problems = watch(page);
  const res = (await page.goto(`/c/${card.slug}`))!;
  const html = await res.text();
  expect(html).not.toContain("</script><img"); // escaped in the page source...
  expect(html).toContain("\\u003c/script\\u003e\\u003cimg");
  expect(html).not.toContain("\u2028"); // ...including the line separator

  await page.waitForFunction(() => Boolean((window as any).HB?.game));
  await page.evaluate(() => (window as any).HB.ui.unlockReward()); // open the reward the way finishing the goals does
  const letter = page.locator("#reward-letter p").first();
  await expect(letter).toHaveText(evil); // ...and rendered as text
  await expect(page.locator("#reward-letter img, #reward-letter script")).toHaveCount(0);
  await expect(page.locator("img[src='x']")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
  expect(problems).toEqual([]);
});

test("a refund takes the card down at once", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Gone"));
  seed("pay", card.id);

  const visitor = await freshContext(browser, baseURL);
  const view = await visitor.newPage();
  expect((await view.goto(`/c/${card.slug}`))?.status()).toBe(200);

  seed("refund", card.id);
  expect((await view.goto(`/c/${card.slug}`))?.status()).toBe(404); // no CDN or browser cache keeps it alive
  await view.goBack();
  await view.goto(`/c/${card.slug}`);
  await expect(view.getByRole("heading", { name: "404" })).toBeVisible();

  await page.goto("/dashboard"); // the owner's card is a draft again, and editable
  await expect(page.locator(".card-row")).toContainText("Draft");
  await expect(page.locator(".card-row").getByRole("button", { name: "Copy link" })).toHaveCount(0);
  expect((await api(page.request, baseURL).put(card.id, specFor("Fixed"))).status()).toBe(200);
  await visitor.close();
});

// Pictures for a human look, saved to test-results/screenshots/.
test("screenshots: sign-in, a filled dashboard, a read-only card, the phone builder", async ({ page, baseURL }) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.goto("/sign-in");
  await page.screenshot({ path: `${SHOTS}/sign-in.png` });

  await signUpViaUi(page, "Dana");
  const draft = await createCard(page.request, baseURL, specFor("Mira"));
  const open = await createCard(page.request, baseURL, specFor("Theo"));
  const final = await createCard(page.request, baseURL, specFor("Locked"));
  seed("pay", open.id, 1);
  seed("pay", final.id, 9);
  expect(draft.id).not.toBe(open.id);
  await page.goto("/dashboard");
  await expect(page.locator(".card-row")).toHaveCount(3);
  await page.screenshot({ path: `${SHOTS}/dashboard.png`, fullPage: true });

  await openDesign(page, `/design?card=${final.id}`);
  await expect(page.locator(".save-status")).toContainText("final");
  await page.screenshot({ path: `${SHOTS}/design-read-only.png`, fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await openDesign(page, `/design?card=${open.id}`);
  await page.getByLabel("Wish").scrollIntoViewIfNeeded();
  await page.getByLabel("Name", { exact: true }).fill("Theodore");
  await expect(page.frameLocator("iframe[title='Live card preview']").locator("#greeting")).toContainText(/theodore/i);
  await page.screenshot({ path: `${SHOTS}/design-phone-account.png` });
});

test("a card's page counts one open, one finish and one tap, sends nothing about the card, and the new card is marked as coming from it", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Zed"));
  seed("pay", card.id);

  const visitor = await freshContext(browser, baseURL);
  await signUpViaApi(visitor.request, baseURL);
  const counted: string[] = [];
  visitor.on("response", (r) => {
    if (new URL(r.url()).pathname === "/api/tally") counted.push(`${r.request().postData()} ${r.status()}`);
  });
  const view = await visitor.newPage();
  const open = async () => {
    await view.goto(`/c/${card.slug}`);
    await view.waitForFunction(() => Boolean((window as any).HB?.game));
  };
  await open();
  await expect.poll(() => counted).toEqual(['{"event":"opened"} 204']);
  await open(); // again, in the same browser
  await view.evaluate(() => (window as any).HB.ui.unlockReward());
  await expect.poll(() => counted).toEqual(['{"event":"opened"} 204', '{"event":"finished"} 204']);

  const second = visitor.waitForEvent("page");
  await view.getByRole("link", { name: "Make a card for someone" }).click();
  const builder = await second;
  await expect.poll(() => counted.at(-1)).toBe('{"event":"make_tapped"} 204');
  expect(counted).toHaveLength(3);

  const created = builder.waitForRequest((r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/cards");
  await builder.getByRole("button", { name: "Save to my account" }).click();
  expect(new URL((await created).url()).search).toBe("?via=card");

  // anything that is not one of the three events is refused, and so is another site
  const send = (data: unknown, origin = new URL(baseURL!).origin) => visitor.request.post("/api/tally", { headers: { origin }, data });
  expect((await send({ event: "Zed" })).status()).toBe(422);
  expect((await send(null)).status()).toBe(422);
  expect((await send({ event: "opened" }, "https://evil.example")).status()).toBe(403);
  await visitor.close();
});

test("My cards says Sent until someone other than the buyer starts the card, then Opened", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Zed"));
  seed("pay", card.id);
  const badge = async () => {
    await page.goto("/dashboard");
    return page.locator(".card-state").textContent();
  };
  const start = async (view: import("@playwright/test").Page) => {
    await view.goto(`/c/${card.slug}`);
    await view.waitForFunction(() => Boolean((window as any).HB?.game));
    expect(await badge()).toBe("Sent"); // looking at the title screen is not opening it
    const told = view.waitForResponse((r) => new URL(r.url()).pathname === "/api/opened");
    await view.locator("#btn-start").click();
    expect((await told).status()).toBe(204);
  };
  const own = await page.context().newPage();
  await start(own); // the buyer tries their own card
  expect(await badge()).toBe("Sent");

  const visitor = await freshContext(browser, baseURL);
  await start(await visitor.newPage());
  expect(await badge()).toBe("Opened");

  // the answer does not tell which cards exist, and only a slug from our own pages is taken
  const send = (data: unknown, origin = new URL(baseURL!).origin) => visitor.request.post("/api/opened", { headers: { origin }, data });
  expect((await send({ slug: "A".repeat(card.slug.length) })).status()).toBe(204);
  expect((await send({ slug: "../x" })).status()).toBe(422);
  expect((await send({ slug: card.slug }, "https://evil.example")).status()).toBe(403);
  await visitor.close();
});
