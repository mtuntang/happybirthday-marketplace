// A card whose stored content cannot be read: the owner is told what is damaged, why, and can repair it; the recipient gets a plain page.
import type { Page } from "@playwright/test";
import { api, createCard, damage, expect, freshContext, seed, signUpViaApi, specFor, test } from "./accounts";
import { collageSpec, headOf, makePng, uploadFile } from "./photos";

type Part = "look" | "name" | "age" | "message" | "password" | "letter" | "whole";

const WHAT: Record<Part | "photos", string> = {
  look: "What is damaged: the look (occasion, place or pet).",
  name: "What is damaged: the name.",
  age: "What is damaged: the age.",
  message: "What is damaged: the message.",
  password: "What is damaged: the password.",
  letter: "What is damaged: the letter.",
  photos: "What is damaged: a photo or clip.",
  whole: "Nothing in this card can be read.",
};
const CAUSE = "This is a fault on our side, most likely after an update. You did nothing wrong.";

const withPassword = () => ({ ...specFor("Mia"), lock: { opensOn: null, password: { match: "exact", hint: "a sweet", hash: 1234 } } });

/** A damaged card of someone signed in on `page`. `paid` days ago, or still a draft. */
async function damaged(page: Page, baseURL: string | undefined, part: Part | "photos", paid: number | null = null, spec: unknown = part === "password" ? withPassword() : specFor("Mia")) {
  const card = await createCard(page.request, baseURL, spec);
  if (paid !== null) seed("pay", card.id, paid);
  damage(card.id, part === "photos" ? "photos" : part);
  return card;
}

/** The lines of each paragraph, as lists of words, in the way the browser really wrapped them. */
const lines = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) =>
    els.map((el) => {
      const rows = new Map<number, string[]>();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const match of (node.textContent ?? "").matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index!);
          range.setEnd(node, match.index! + match[0].length);
          const top = Math.round(range.getClientRects()[0]?.top ?? 0);
          rows.set(top, [...(rows.get(top) ?? []), match[0]]);
        }
      }
      return [...rows.values()];
    }),
  );

/** No paragraph that wraps leaves a single word on a line. */
async function expectNoLoneWords(page: Page, selector: string) {
  for (const paragraph of await lines(page, selector)) if (paragraph.length > 1) for (const words of paragraph) expect(words.length, `"${words.join(" ")}" hangs alone`).toBeGreaterThan(1);
}

/** The WCAG ratio of a button's text on the colour behind it. */
const contrastOf = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const parse = (c: string) => c.match(/[\d.]+/g)!.map(Number);
    const lum = ([r, g, b]: number[]) => 0.2126 * ((r! / 255) ** 2.2) + 0.7152 * ((g! / 255) ** 2.2) + 0.0722 * ((b! / 255) ** 2.2);
    const style = getComputedStyle(el);
    const [a, b] = [lum(parse(style.color)), lum(parse(style.backgroundColor))];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });

const row = (page: Page) => page.locator(".card-row[data-problem]");

test.describe("My Cards, for each damaged part", () => {
  for (const part of ["look", "name", "age", "message", "password", "letter", "whole"] as const) {
    test(`${part}: says what is damaged and why, with a way to repair it, and no status or send buttons`, async ({ page, baseURL }) => {
      await signUpViaApi(page.request, baseURL, "Sam");
      await damaged(page, baseURL, part, 1);
      await page.goto("/dashboard");
      await expect(row(page)).toHaveCount(1);
      await expect(row(page)).toContainText("There is a problem with this card");
      await expect(row(page).locator(".damage-what")).toHaveText(WHAT[part]);
      await expect(row(page).locator(".damage-why")).toHaveText(CAUSE);
      await expect(row(page).locator(".damage-way")).toContainText("You can repair it.");
      await expect(row(page).locator(".damage-way")).toContainText("Your card stays paid, with the same link and time to edit.");
      await expect(row(page).getByRole("link", { name: "Repair this card" })).toBeVisible();
      await expect(row(page).getByRole("link", { name: "Check again" })).toHaveAttribute("href", "/dashboard");
      await expect(row(page).locator(".card-state")).toHaveCount(0);
      await expect(row(page).getByRole("button")).toHaveCount(0);
      await expect(row(page).getByRole("link", { name: /See the card|^Edit$/ })).toHaveCount(0);
      await expect(row(page).getByText("Payment")).toBeVisible();
      // No field name, fault code or stored value, and no invented help address.
      await expect(row(page)).not.toContainText(/recipient|hash|zod|invalid|undefined|1234|\{|@/i);
      await expect(row(page).locator('a[href^="mailto:"]')).toHaveCount(0);
    });
  }

  test("two parts are named together", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const card = await damaged(page, baseURL, "name");
    damage(card.id, "message");
    await page.goto("/dashboard");
    await expect(row(page).locator(".damage-what")).toHaveText("What is damaged: the name and the message.");
  });

  test("a photo that cannot be read is named, and the photos beside it stay", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const card = await createCard(page.request, baseURL, specFor("Mia"));
    const srcs = [await uploadFile(page.request, baseURL, card.id, makePng(), "image/png"), await uploadFile(page.request, baseURL, card.id, makePng(40, 30), "image/png")];
    expect((await api(page.request, baseURL).put(card.id, collageSpec("Mia", srcs))).status()).toBe(200);
    seed("pay", card.id);
    damage(card.id, "photos");
    await page.goto("/dashboard");
    await expect(row(page).locator(".damage-what")).toHaveText(WHAT.photos);

    await row(page).getByRole("link", { name: "Repair this card" }).click();
    await expect(page.locator(".repair-note")).toContainText("We could not read a photo or clip.");
    await expect(page.locator(".photo")).toHaveCount(1); // the one that was damaged is out, and the other is in
    await page.getByRole("button", { name: "Save the repaired card" }).click();
    await expect(page.locator(".save-status")).toHaveText("Saved to your account");
    await page.goto("/dashboard");
    await expect(row(page)).toHaveCount(0);
    for (const src of srcs) expect(await headOf(src), "no file of the card is deleted").not.toBeNull();
  });
});

test("the other cards stay as they are beside a damaged one", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  await damaged(page, baseURL, "name", 1);
  const good = await createCard(page.request, baseURL, specFor("Leo"));
  seed("pay", good.id);
  await page.goto("/dashboard");
  await expect(page.locator(".card-row")).toHaveCount(2);
  const fine = page.locator(".card-row:not([data-problem])");
  await expect(fine).toContainText("Leo");
  await expect(fine).toContainText("Sent");
  await expect(fine.getByRole("button", { name: /Copy link/ })).toBeVisible();
  await expect(fine.locator(".damage")).toHaveCount(0);
  await expect(fine.getByRole("link", { name: "Check again" })).toHaveCount(0);
  expect((await api(page.request, baseURL).get(good.id)).status()).toBe(200);
});

test("My Cards at 390 and 320: no word hangs alone, and the pink button reads on its pink", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  await damaged(page, baseURL, "name", 1);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/dashboard");
    await expect(row(page)).toBeVisible();
    await expectNoLoneWords(page, ".card-row[data-problem] :is(.card-name, .damage p)");
    const button = await row(page).getByRole("link", { name: "Repair this card" }).boundingBox();
    expect(button!.height).toBeGreaterThanOrEqual(44);
    expect(button!.x + button!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  expect(await contrastOf(page, ".card-row[data-problem] .btn-pink")).toBeGreaterThanOrEqual(4.5);
  expect(await page.locator(".card-row[data-problem] .btn-pink").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 148, 187)");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await expect(row(page).getByRole("link", { name: "Repair this card" })).toBeVisible();
});

test("a closed card says it cannot be repaired and that the payment is safe, and offers no repair", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await damaged(page, baseURL, "name", 8);
  await page.goto("/dashboard");
  await expect(row(page).locator(".damage-what")).toHaveText(WHAT.name);
  await expect(row(page).locator(".damage-why")).toHaveText(CAUSE);
  await expect(row(page).locator(".damage-way")).toHaveText("This card can't be changed any more, so it can't be repaired. Your payment is safe on record.");
  await expect(row(page).getByRole("link", { name: "Repair this card" })).toHaveCount(0);
  await expect(row(page).getByRole("link", { name: "Check again" })).toBeVisible();
  await expect(row(page).locator(".damage-help")).toHaveCount(0); // there is no help address yet
  await expect(row(page).locator(".btn-pink")).toHaveCount(0);

  const open = await page.goto(`/design/repair?card=${card.id}`); // it cannot be changed: back to My Cards
  expect(new URL(page.url()).pathname).toBe("/dashboard");
  expect(open!.status()).toBe(200);
  const put = await api(page.request, baseURL).put(card.id, specFor("Mia"));
  expect(put.status()).toBe(409);
  expect((await put.json()).error).toBe("closed");
});

test("someone else's damaged card answers like one that does not exist", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await damaged(page, baseURL, "name");
  const other = await freshContext(browser, baseURL);
  const stranger = await other.newPage();
  await signUpViaApi(stranger.request, baseURL, "Leo");
  const real = await stranger.goto(`/design/repair?card=${card.id}`);
  const unknown = await stranger.goto(`/design/repair?card=${crypto.randomUUID()}`);
  expect(real!.status()).toBe(404);
  expect(unknown!.status()).toBe(404);
  const shown = async (id: string) => ((await (await stranger.goto(`/design/repair?card=${id}`))!.text()).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "ID")); // the page, but for the id it echoes
  expect(await shown(card.id)).toBe(await shown(crypto.randomUUID()));
  const put = await api(stranger.request, baseURL).put(card.id, specFor("Leo"));
  const putUnknown = await api(stranger.request, baseURL).put(crypto.randomUUID(), specFor("Leo"));
  expect([put.status(), await put.json()]).toEqual([putUnknown.status(), await putUnknown.json()]);
  await stranger.goto("/dashboard");
  await expect(stranger.locator(".card-row")).toHaveCount(0);
  await other.close();
});

test("a refunded damaged card is a draft again: it can be repaired, and its link is gone", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await damaged(page, baseURL, "message", 0);
  seed("refund", card.id);
  await page.goto("/dashboard");
  await expect(row(page).locator(".damage-what")).toHaveText(WHAT.message);
  await expect(row(page).locator(".damage-way")).toHaveText("You can repair it. What we can still read stays. You enter the rest again.");
  await expect(row(page).getByRole("link", { name: "Repair this card" })).toBeVisible();
  await row(page).getByText("Payment").click();
  await expect(row(page).locator(".order")).toContainText("refunded");
  const recipient = await freshContext(browser, baseURL);
  expect((await (await recipient.newPage()).goto(`/c/${card.slug}`))!.status()).toBe(404);
  await recipient.close();
});

test("the builder's own address for a damaged card opens the repair", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await damaged(page, baseURL, "name");
  await page.goto(`/design?card=${card.id}`);
  await expect(page).toHaveURL(new RegExp(`/design/repair\\?card=${card.id}$`));
  await expect(page.locator(".repair-note")).toBeVisible();
});

test.describe("the repair", () => {
  test("a paid card: the readable parts are there, nothing is stored until Save, and then the same link opens it", async ({ page, browser, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const card = await damaged(page, baseURL, "name", 2);
    await page.goto("/dashboard");
    await row(page).getByRole("link", { name: "Repair this card" }).click();
    await expect(page).toHaveURL(/\/design\/repair\?card=/);

    await expect(page.locator(".repair-note")).toContainText("We could not read the name. Please set it again below, then save the card.");
    await expect(page.getByLabel("Wish")).toHaveValue("Cake, naps and zoomies."); // what could be read stays
    await expect(page.getByLabel("From")).toHaveValue("Alex");
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("");
    await expect(page.getByRole("button", { name: "Continue to checkout" })).toHaveCount(0); // paid already
    expect(await contrastOf(page, ".repair-note .btn-pink")).toBeGreaterThanOrEqual(4.5);

    const puts: string[] = [];
    page.on("request", (r) => r.method() === "PUT" && puts.push(r.url()));
    await page.getByLabel("Name", { exact: true }).fill("Mia");
    await page.waitForTimeout(1600); // longer than the autosave pause: still nothing goes out
    expect(puts).toEqual([]);
    expect(await page.locator(".save-status").count()).toBe(0); // no "Saved" that is not true
    await page.goto("/dashboard"); // leave without saving
    await expect(row(page)).toHaveCount(1);

    await row(page).getByRole("link", { name: "Repair this card" }).click();
    await page.getByLabel("Name", { exact: true }).fill("Mia");
    const saved = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith(`/api/cards/${card.id}`));
    await page.getByRole("button", { name: "Save the repaired card" }).click();
    expect((await saved).status()).toBe(200);
    await expect(page.locator(".repair-note")).toContainText("Your card is repaired and saved.");

    await page.goto("/dashboard");
    await expect(row(page)).toHaveCount(0);
    const fixed = page.locator(".card-row").first();
    await expect(fixed).toContainText("Mia");
    await expect(fixed).toContainText("Sent"); // still paid
    await expect(fixed).toContainText("Edit until"); // the same editing time
    await expect(fixed.getByRole("button", { name: /Copy link/ })).toBeVisible();

    const recipient = await freshContext(browser, baseURL);
    const view = await recipient.newPage();
    const res = await view.goto(`/c/${card.slug}`); // the link did not change
    expect(res!.status()).toBe(200);
    expect(await res!.text()).toContain('"name":"Mia"');
    await recipient.close();
  });

  test("a draft: Continue to checkout waits for the repair, and then it is there", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const card = await damaged(page, baseURL, "message");
    await page.goto(`/design/repair?card=${card.id}`);
    await expect(page.getByRole("button", { name: "Continue to checkout" })).toHaveCount(0);
    await expect(page.locator(".repair-note .btn-pink")).toHaveCount(0); // one pink button on the screen, and it is the checkout
    await page.getByLabel("Wish").fill("Cake!");
    await page.getByRole("button", { name: "Save the repaired card" }).click();
    await expect(page.getByRole("button", { name: "Continue to checkout" })).toBeVisible();
    await expect(page.locator(".save-status")).toHaveText("Saved to your account");
    await page.goto("/dashboard");
    await expect(page.locator(".card-row").first()).toContainText("Draft");
  });

  test("when only the age was lost, the card can be saved as it is, and once it reads the repair page goes to the builder", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const card = await damaged(page, baseURL, "age", 1);
    await page.goto(`/design/repair?card=${card.id}`);
    await expect(page.locator(".repair-note")).toContainText("We could not read the age.");
    await page.getByRole("button", { name: "Save the repaired card" }).click();
    await expect(page.locator(".save-status")).toHaveText("Saved to your account");
    await page.goto(`/design/repair?card=${card.id}`);
    await expect(page).toHaveURL(new RegExp(`/design\\?card=${card.id}$`)); // nothing to repair now
  });

  test("the whole card: it starts again, and the buyer fills it in", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const card = await damaged(page, baseURL, "whole", 0);
    await page.goto("/dashboard");
    await expect(row(page).locator(".damage-way")).toContainText("You enter the whole card again.");
    await row(page).getByRole("link", { name: "Repair this card" }).click();
    await expect(page.locator(".repair-note")).toContainText("We could not read this card. Please make it again below, then save it.");
    await page.getByLabel("Name", { exact: true }).fill("Leo");
    // every text the status shows, however short: it must not say "Saved" before the card is stored
    await page.evaluate(() => {
      const seen: string[] = ((window as any).seen = []);
      const look = () => {
        const text = document.querySelector(".save-status")?.textContent;
        if (text && seen.at(-1) !== text) seen.push(text);
      };
      new MutationObserver(look).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    await page.getByRole("button", { name: "Save the repaired card" }).click();
    await expect(page.locator(".save-status")).toHaveText("Saved to your account");
    expect((await api(page.request, baseURL).get(card.id)).status()).toBe(200);
    expect(await page.evaluate(() => (window as any).seen)).toEqual(["Saving…", "Saved to your account"]);
  });

  test("a password that cannot be read is never dropped on its own: the buyer types a new one or removes it", async ({ page, browser, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const card = await damaged(page, baseURL, "password", 1);
    await page.goto(`/design/repair?card=${card.id}`);
    await expect(page.locator(".repair-note")).toContainText("We could not read the password. Under Lock, type a new one or remove it. Until then the card can't be saved.");
    await expect(page.locator(".repair-note")).not.toContainText("set it again"); // the password has its own words: it waits for the buyer to decide
    const save = page.getByRole("button", { name: "Save the repaired card" });
    await expect(save).toBeDisabled();
    await expect(page.getByText("Password is set")).toHaveCount(0); // it is not "set": it is lost
    await expect(page.getByLabel("New password")).toBeVisible();

    await page.getByLabel("New password").fill("cake");
    await page.getByLabel("New password").fill(""); // clearing the box does not mean "no password"
    await expect(save).toBeDisabled();
    await page.getByLabel("New password").fill("cake");
    await page.getByLabel("Hint").fill("a sweet");
    await expect(save).toBeEnabled();
    const saved = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith(`/api/cards/${card.id}`));
    await save.click();
    expect((await saved).status()).toBe(200);

    const recipient = await freshContext(browser, baseURL);
    const html = await (await (await recipient.newPage()).goto(`/c/${card.slug}`))!.text();
    expect(html).toContain('"hint":"a sweet"'); // locked again, with the new password
    await recipient.close();
  });

  test("the buyer can also choose to have no password", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const card = await damaged(page, baseURL, "password", 1);
    await page.goto(`/design/repair?card=${card.id}`);
    await expect(page.getByRole("button", { name: "Save the repaired card" })).toBeDisabled();
    await page.getByRole("button", { name: "Remove password" }).click();
    await expect(page.getByRole("button", { name: "Save the repaired card" })).toBeEnabled();
    await page.getByRole("button", { name: "Save the repaired card" }).click();
    await expect(page.locator(".save-status")).toHaveText("Saved to your account");
    const stored = await (await api(page.request, baseURL).get(card.id)).json();
    expect(stored.spec.lock.password).toBeNull();
  });

  test("a readable password is kept as it is", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const card = await damaged(page, baseURL, "name", 1, withPassword());
    await page.goto(`/design/repair?card=${card.id}`);
    await expect(page.getByText("Password is set (exact).")).toBeVisible();
    await page.getByLabel("Name", { exact: true }).fill("Mia");
    await page.getByRole("button", { name: "Save the repaired card" }).click();
    await expect(page.locator(".save-status")).toHaveText("Saved to your account");
    expect((await (await api(page.request, baseURL).get(card.id)).json()).spec.lock.password).toEqual({ match: "exact", hint: "a sweet", hash: 1234 });
  });

  test("the repair page at 390 and 320: nothing runs off the screen and no word hangs alone", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const card = await damaged(page, baseURL, "password", 1);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/design/repair?card=${card.id}`);
      await expect(page.locator(".repair-note")).toBeVisible();
      await expectNoLoneWords(page, ".repair-note p");
      const note = (await page.locator(".repair-note").boundingBox())!;
      expect(note.y + note.height, "the notice and its button are on the first screen, above the preview").toBeLessThanOrEqual(844);
      expect(note.y).toBeLessThan((await page.locator(".preview, .form").first().boundingBox())!.y + 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect((await page.getByRole("button", { name: "Save the repaired card" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test("on a wide screen the notice runs across the top, above the preview and the form", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await damaged(page, baseURL, "name", 1);
  await page.goto(`/design/repair?card=${card.id}`);
  await expect(page.locator(".repair-note")).toBeVisible();
  await expect(page.locator(".builder .preview")).toBeVisible();
  const [note, preview, form] = await Promise.all(["note", "preview", "form"].map(async (name) => (await page.locator(name === "note" ? ".repair-note" : `.builder .${name}`).boundingBox())!));
  expect(note.y + note.height).toBeLessThanOrEqual(Math.min(preview.y, form.y) + 1);
  expect(note.x).toBeLessThan(preview.x);
  expect(preview.x).toBeGreaterThan(form.x); // the two columns keep their places
});

test("the recipient of any damaged card learns nothing about the damage: the same short page, with a 5xx status", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const recipient = await freshContext(browser, baseURL);
  const view = await recipient.newPage();
  const bodies = new Set<string>();
  for (const part of ["look", "name", "message", "password", "letter", "whole"] as const) {
    const card = await damaged(page, baseURL, part, 1);
    const res = await view.goto(`/c/${card.slug}`);
    expect(res!.status(), part).toBe(500);
    expect(res!.headers()["cache-control"]).toContain("no-store");
    await expect(view.getByText("This card can't be opened right now.")).toBeVisible();
    await expect(view.getByText("Please tell the person who sent it to you.")).toBeVisible();
    await expect(view.locator("body")).not.toContainText(/damaged|fault|update|name|message|password|repair|Mia/i);
    bodies.add(await view.locator("body").innerText());
  }
  expect(bodies.size, "the same page for every kind of damage").toBe(1);
  await recipient.close();
});
