import { DRAFT_KEY, openDesign, preview } from "./helpers";
import { fakeEmailsFor } from "./stripe";
import { PASSWORD, api, bodyOf, createCard, expect, freshContext, nextAutosave, seed, signUpViaApi, signUpViaUi, specFor, test, uniqueEmail } from "./accounts";

const nameField = (page: import("@playwright/test").Page) => page.getByLabel("Name", { exact: true });

test("a sign-up with a huge name is refused, and no account is made", async ({ request, baseURL }) => {
  const email = uniqueEmail();
  const signUp = (name: string) => request.post("/api/auth/sign-up/email", { headers: { origin: new URL(baseURL!).origin }, data: { email, password: PASSWORD, name } });
  expect((await signUp("x".repeat(5000))).status()).toBe(413);
  expect((await signUp("Ada")).status()).toBe(200); // the address was still free
});

test("sign up, sign out, and sign in again", async ({ page }) => {
  const { email } = await signUpViaUi(page, "Ada");
  const nav = page.getByRole("navigation", { name: "Account" });
  await expect(nav).toContainText("Ada");
  await expect(page.getByText("No cards yet")).toBeVisible();

  await nav.getByRole("button", { name: "Sign out" }).click();
  await expect(nav.getByRole("link", { name: "Sign in" })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("form [role='alert']")).toContainText(/invalid/i);
  await expect(page).toHaveURL(/\/sign-in/);

  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/); // `?next=/dashboard` brought the buyer back
  await expect(nav).toContainText("Ada");
});

test("a forgotten password is reset by an emailed link that works once and signs out other browsers", async ({ page, browser, baseURL }) => {
  const other = await freshContext(browser, baseURL); // still signed in somewhere else
  const { email } = await signUpViaApi(other.request, baseURL);

  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/); // the page before it has an Email box too
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByRole("status")).toContainText("a link is on its way");

  await expect.poll(async () => (await fakeEmailsFor(page.request, email)).length).toBe(1);
  const link = (await fakeEmailsFor(page.request, email))[0]!.text.match(/https?:\/\/\S+/)![0];
  await page.goto(link);
  await page.getByLabel("Password").fill("a brand new password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("status")).toContainText("Your password is changed");
  expect((await other.request.get("/api/cards/x")).status()).toBe(401);
  await other.close();

  await page.goto(link); // used up
  await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("form [role='alert']")).toContainText(/invalid/i);
  await page.getByLabel("Password").fill("a brand new password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("once a password is reset, an older unused link does not work either", async ({ request, baseURL }) => {
  const { email } = await signUpViaApi(request, baseURL);
  const bystander = await signUpViaApi(request, baseURL);
  const post = (path: string, data: object) => request.post(`/api/auth/${path}`, { headers: { origin: new URL(baseURL!).origin }, data });
  const linkFor = async (address: string, nth: number) => {
    expect((await post("request-password-reset", { email: address, redirectTo: "/reset-password" })).status()).toBe(200);
    await expect.poll(async () => (await fakeEmailsFor(request, address)).length).toBe(nth);
    return (await fakeEmailsFor(request, address)).map((m) => m.text.match(/reset-password\/([^?\s]+)/)![1]!);
  };
  await linkFor(email, 1);
  const tokens = await linkFor(email, 2);
  const [other] = await linkFor(bystander.email, 1);
  const reset = async (token: string) => (await post("reset-password", { token, newPassword: "a brand new password" })).status();
  expect(await reset(tokens[0]!)).toBe(200);
  expect(await reset(tokens[1]!)).toBe(400);
  expect(await reset(other!), "another account's link is untouched").toBe(200);
});

test("asking to reset an unknown address looks the same and sends nothing", async ({ page }) => {
  const email = uniqueEmail("nobody");
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByRole("status")).toContainText("a link is on its way");
  expect(await fakeEmailsFor(page.request, email)).toEqual([]);
});

test("a design saved to the account comes back from the server, not from localStorage", async ({ page }) => {
  await signUpViaUi(page);
  await openDesign(page);
  await nameField(page).fill("Maya");
  await expect(preview(page).locator("#greeting")).toContainText(/maya/i);
  await page.getByRole("button", { name: "Save to my account" }).click();

  await expect(page).toHaveURL(/\/design\?card=[0-9a-f-]{36}$/);
  await expect(page.locator(".save-status")).toHaveText("Saved to your account");
  expect(await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toBeNull(); // saved, so the browser copy is gone

  // Plant a different draft in localStorage. If the page read it, the name would change.
  await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [DRAFT_KEY, JSON.stringify(specFor("LOCALONLY"))]);
  await page.reload();
  await expect(nameField(page)).toHaveValue("Maya");
  await expect(preview(page).locator("#greeting")).toContainText(/maya/i);
  expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY))!).recipient.name).toBe("LOCALONLY"); // untouched

  await page.goto("/dashboard");
  const row = page.locator(".card-row");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Maya");
  await expect(row).toContainText("Birthday");
  await expect(row).toContainText("Draft");
  await expect(row.getByRole("link", { name: "Edit" })).toHaveAttribute("href", /\/design\?card=/);
});

test("signed out, the builder still works from localStorage and offers sign-in", async ({ page }) => {
  await openDesign(page);
  await nameField(page).fill("Solo");
  await expect(page.getByRole("button", { name: "Save to my account" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toContain("Solo");
  await page.reload();
  await expect(nameField(page)).toHaveValue("Solo");
});

test("after signing in, the browser draft is offered once and cleared when saved", async ({ page, baseURL }) => {
  await openDesign(page);
  await nameField(page).fill("Carry");
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toContain("Carry");

  await signUpViaApi(page.request, baseURL);
  await page.goto("/design");
  await expect(nameField(page)).toHaveValue("Carry");
  await expect(page.getByText("This draft is only in this browser.")).toBeVisible();
  await page.getByRole("button", { name: "Save to my account" }).click();
  await expect(page).toHaveURL(/\/design\?card=/);
  expect(await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).toBeNull();

  await page.goto("/design"); // a new card starts from the default, the saved one is not offered again
  await expect(nameField(page)).toHaveValue("");
});

test("autosave persists an edit, and only a valid spec is sent", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Before"));
  const puts: string[] = [];
  page.on("request", (r) => r.method() === "PUT" && puts.push(r.postData() ?? ""));
  await openDesign(page, `/design?card=${card.id}`);
  await page.waitForTimeout(1600); // longer than the autosave pause: merely opening a card must not save it
  expect(puts).toEqual([]);

  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith(card.id));
  await nameField(page).fill("After");
  await expect(page.locator(".save-status")).toHaveText(/Saving|Saved/);
  expect((await saved).status()).toBe(200);
  await expect(page.locator(".save-status")).toHaveText("Saved to your account");
  expect((await api(page.request, baseURL).get(card.id).then((r) => r.json())).spec.recipient.name).toBe("After");

  const sent = puts.length;
  await nameField(page).fill("After~"); // the pixel font cannot draw "~"
  await page.waitForTimeout(1600); // longer than the autosave pause
  expect(puts.length).toBe(sent);
  expect((await api(page.request, baseURL).get(card.id).then((r) => r.json())).spec.recipient.name).toBe("After");

  const later = nextAutosave(page, card.id);
  await nameField(page).fill("Later");
  await later();
  expect((await api(page.request, baseURL).get(card.id).then((r) => r.json())).spec.recipient.name).toBe("Later");
  await page.reload();
  await expect(nameField(page)).toHaveValue("Later");
});

test("undoing an edit before it is sent clears the Saving message and sends nothing", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Before"));
  const puts: string[] = [];
  page.on("request", (r) => r.method() === "PUT" && puts.push(r.url()));
  await openDesign(page, `/design?card=${card.id}`);
  await nameField(page).press("End");
  await nameField(page).pressSequentially("x");
  await expect(page.locator(".save-status")).toHaveText("Saving…");
  await nameField(page).press("Backspace");
  await expect(page.locator(".save-status")).toHaveText("Saved to your account");
  expect(puts).toEqual([]);
});

test("an error typed before an edit is sent does not leave the Saving message", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Before"));
  await openDesign(page, `/design?card=${card.id}`);
  await nameField(page).press("End");
  await nameField(page).pressSequentially("x");
  await expect(page.locator(".save-status")).toHaveText("Saving…");
  await nameField(page).pressSequentially("~"); // the pixel font cannot draw it
  await expect(page.locator(".save-status")).toHaveText("Latest change not saved. Name: The pixel font cannot draw \"~\"");
  await nameField(page).press("Backspace");
  await expect(page.locator(".save-status")).toHaveText("Saved to your account");
  expect((await api(page.request, baseURL).get(card.id).then((r) => r.json())).spec.recipient.name).toBe("Beforex");
});

test("undoing an edit while it is being sent saves the card again", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Before"));
  await openDesign(page, `/design?card=${card.id}`);
  let answer = () => {};
  const held = new Promise<void>((done) => (answer = done));
  await page.route(`**/api/cards/${card.id}`, async (route) => {
    if (route.request().method() === "PUT") await held;
    await route.continue();
  });
  const sent = page.waitForRequest((r) => r.method() === "PUT");
  await nameField(page).fill("After");
  await sent;
  await nameField(page).fill("Before");
  answer();
  const onServer = () => api(page.request, baseURL).get(card.id).then((r) => r.json()).then((c) => c.spec.recipient.name);
  await expect.poll(onServer).toBe("After"); // the first save lands,
  await expect.poll(onServer).toBe("Before"); // and the form's text follows it
  await expect(page.locator(".save-status")).toHaveText("Saved to your account");
});

test("a second user gets 404 on the first user's card, and does not see it", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Alice");
  const card = await createCard(page.request, baseURL, specFor("Alpha"));

  const other = await freshContext(browser, baseURL);
  await signUpViaApi(other.request, baseURL, "Bob");
  const bob = api(other.request, baseURL);
  const missing = crypto.randomUUID();

  const get = await bodyOf(await bob.get(card.id));
  expect(get).toEqual({ status: 404, body: { error: "not_found" } });
  expect(await bodyOf(await bob.get(missing))).toEqual(get); // a missing id answers the same, so ids cannot be probed
  expect(await bodyOf(await bob.put(card.id, specFor("Hijack")))).toEqual(get);
  expect(await bodyOf(await bob.put(missing, specFor("Hijack")))).toEqual(get);

  const owner = await api(page.request, baseURL).get(card.id).then((r) => r.json());
  expect(owner.spec.recipient.name).toBe("Alpha"); // Bob's PUT changed nothing

  const bobPage = await other.newPage();
  await bobPage.goto("/dashboard");
  await expect(bobPage.getByText("No cards yet")).toBeVisible();
  await expect(bobPage.getByText("Alpha")).toHaveCount(0);
  const design = await bobPage.goto(`/design?card=${card.id}`);
  expect(design?.status()).toBe(404);
  await other.close();

  const stranger = await freshContext(browser, baseURL);
  expect((await api(stranger.request, baseURL).get(card.id)).status()).toBe(401);
  await stranger.close();
});

test("signed-out access to /dashboard and to a saved card redirects to sign-in", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fdashboard$/);
  await page.goto("/design?card=whatever");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fdesign%3Fcard%3Dwhatever$/);

  const email = uniqueEmail();
  await page.goto("/sign-up?next=//evil.example"); // an off-site `next` is ignored
  await page.getByLabel("Name", { exact: true }).fill("Eve");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("mutating calls need JSON and a same-site Origin", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Guarded"));
  const mine = api(page.request, baseURL);
  const refused = (res: Awaited<ReturnType<typeof mine.post>>) => bodyOf(res).then((r) => [r.status, r.body.error]);

  expect(await refused(await mine.post(specFor("X"), { "content-type": "text/plain" }))).toEqual([415, "unsupported_media_type"]);
  expect(await refused(await mine.put(card.id, specFor("X"), { "content-type": "application/x-www-form-urlencoded" }))).toEqual([415, "unsupported_media_type"]);
  expect(await refused(await mine.post(specFor("X"), { origin: "https://evil.example" }))).toEqual([403, "forbidden_origin"]);
  expect(await refused(await mine.put(card.id, specFor("X"), { origin: "https://evil.example" }))).toEqual([403, "forbidden_origin"]);
  const noOrigin = await page.request.post("/api/cards", { headers: { "content-type": "application/json" }, data: JSON.stringify(specFor("X")) });
  expect(await refused(noOrigin)).toEqual([403, "forbidden_origin"]);
  const notJson = await page.request.post("/api/cards", { headers: { origin: new URL(baseURL!).origin, "content-type": "application/json" }, data: Buffer.from("{not json") });
  expect(await refused(notJson)).toEqual([400, "invalid_json"]);
  expect(await refused(await mine.post({ ...specFor("X"), v: 2 }))).toEqual([422, "invalid_spec"]);

  const signedOut = await freshContext(page.context().browser()!, baseURL);
  expect(await refused(await api(signedOut.request, baseURL).post(specFor("X")))).toEqual([401, "unauthorized"]);
  await signedOut.close();

  await page.goto("/dashboard"); // none of the refused calls created or changed a card
  await expect(page.locator(".card-row")).toHaveCount(1);
  await expect(page.locator(".card-row")).toContainText("Guarded");
});

test("a closed card is read-only in the builder, refused by the API, and final on the dashboard", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Locked"));
  seed("pay", card.id, 8); // paid 8 days ago, so the 7-day window ended yesterday
  const mine = api(page.request, baseURL);

  const put = await mine.put(card.id, specFor("Changed"));
  expect(await bodyOf(put)).toEqual({ status: 409, body: { error: "closed", reason: "closed" } });
  const stored = await mine.get(card.id).then((r) => r.json());
  expect(stored.spec.recipient.name).toBe("Locked");
  expect(stored.editState).toEqual({ kind: "closed" });

  const puts: string[] = [];
  page.on("request", (r) => r.method() === "PUT" && puts.push(r.url()));
  await openDesign(page, `/design?card=${card.id}`);
  await expect(nameField(page)).toBeDisabled();
  await expect(nameField(page)).toHaveValue("Locked");
  await expect(page.getByRole("button", { name: "Add paragraph" })).toBeDisabled();
  await expect(page.locator(".save-status")).toContainText("final");
  await page.waitForTimeout(1600); // opening a closed card must not try to save it
  expect(puts).toEqual([]);
  await expect(page.getByRole("button", { name: "Save to my account" })).toHaveCount(0);

  await page.goto("/dashboard");
  await expect(page.locator(".card-row")).toContainText("It can't be changed any more");
  await expect(page.locator(".card-row").getByRole("link", { name: "Edit" })).toHaveCount(0);
});

test("while the window is open the builder keeps saving, and the dashboard shows the date and the link", async ({ page, context, baseURL }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Open"));
  seed("pay", card.id, 0);

  await openDesign(page, `/design?card=${card.id}`);
  await expect(nameField(page)).toBeEnabled();
  await expect(page.getByText(/You can edit this card until \w{3}\.? \d+, \d{4}.*UTC/)).toBeVisible();
  const opened = nextAutosave(page, card.id);
  await nameField(page).fill("Opened");
  await opened();
  expect((await api(page.request, baseURL).get(card.id).then((r) => r.json())).spec.recipient.name).toBe("Opened");

  await page.goto("/dashboard");
  const row = page.locator(".card-row");
  await expect(row).toContainText(/Edit until \w{3}\.? \d+, \d+:\d{2}/);
  await expect(row.getByRole("link", { name: "See the card" })).toHaveAttribute("href", `/c/${card.slug}`);
  await row.getByRole("button", { name: "Copy link" }).click();
  await expect(row.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${new URL(baseURL!).origin}/c/${card.slug}`);
});

test("a live card can be sent with the device's share menu or the buyer's own email app, and a draft cannot", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    navigator.share = async (data) => void ((window as any).shared = data);
  });
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Zed"));
  const row = page.locator(".card-row");
  await page.goto("/dashboard");
  await expect(row).toBeVisible();
  await expect(row.getByRole("link", { name: "Email it" })).toHaveCount(0);

  seed("pay", card.id, 0);
  await page.goto("/dashboard");
  const link = `${new URL(baseURL!).origin}/c/${card.slug}`;
  await row.getByRole("button", { name: "Share" }).click();
  expect(await page.evaluate(() => (window as any).shared)).toEqual({ text: "I made you a card you can play.", url: link });

  const mail = new URL((await row.getByRole("link", { name: "Email it" }).getAttribute("href"))!);
  expect([mail.protocol, mail.pathname, mail.searchParams.get("subject")]).toEqual(["mailto:", "", "I made you a card"]);
  expect(mail.searchParams.get("body")).toContain(link);
});

test("when the browser refuses the clipboard, the link is shown to copy by hand", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"));
  });
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Zed"));
  seed("pay", card.id, 0);
  await page.goto("/dashboard");
  const link = `${new URL(baseURL!).origin}/c/${card.slug}`;
  await expect(page.getByText(link)).toHaveCount(0);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByText(link)).toBeVisible();
});

test("a browser with no share menu shows no Share button", async ({ page, baseURL }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "share", { value: undefined }));
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Zed"));
  seed("pay", card.id, 0);
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Email it" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share" })).toHaveCount(0);
});

test.describe("a buyer in Vancouver", () => {
  test.use({ timezoneId: "America/Vancouver" });

  test("sees the edit deadline on their own clock", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL);
    const card = await createCard(page.request, baseURL, specFor("Zone"));
    seed("pay", card.id, 0);
    const { editState } = await api(page.request, baseURL).get(card.id).then((r) => r.json());
    const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/Vancouver", day: "numeric" }).format(new Date(editState.until));
    await page.goto("/dashboard");
    const hour = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Vancouver", hour: "numeric", minute: "2-digit" }).format(new Date(editState.until));
    const about = page.locator(".card-about");
    await expect(about).not.toContainText("UTC"); // the server's guess is gone
    await expect(about).toContainText(new RegExp(`until \\w{3}\\.? ${day}, `));
    await expect(about).toContainText(hour);
  });
});
