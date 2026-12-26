import { createCard, expect, seed, signUpViaApi, specFor, test } from "./accounts";
import { preview } from "./helpers";

test("a card needs no other website, and its engine files can be kept for good", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Zed"));
  seed("pay", card.id);
  const hosts = new Set<string>();
  const caching = new Map<string, string | undefined>();
  page.on("request", (request) => hosts.add(new URL(request.url()).host));
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    if (pathname.startsWith("/engine/")) caching.set(pathname, response.headers()["cache-control"]);
  });

  await page.goto(`/c/${card.slug}`);
  await page.waitForFunction(() => Boolean((window as any).HB?.game));

  expect([...hosts]).toEqual([new URL(baseURL!).host]);
  expect(caching.size).toBeGreaterThan(0);
  for (const [path, header] of caching) expect(header, path).toBe("public, max-age=31536000, immutable");
});

test("a page from before a deploy still finds its engine files, and does not keep them", async ({ request }) => {
  for (const file of ["js/after-packs.js", "js/packs/characters/pup.js"]) {
    const response = await request.get(`/engine/000000000000/${file}`);
    expect(response.status(), file).toBe(200);
    expect(response.headers()["cache-control"], file).not.toContain("immutable");
  }
});

test("the homepage demo plays without waiting for React", async ({ page }) => {
  await page.route("**/_next/static/chunks/*.js", (route) => route.abort());
  await page.goto("/");
  await expect(preview(page).locator("#greeting")).toContainText(/happy birthday/i);
  const demo = page.frames().find((frame) => frame.url().includes("/play/"))!;
  await demo.waitForFunction(() => Boolean((window as any).HB?.game));
});
