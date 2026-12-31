// Stripe Checkout end to end: the real app and Postgres, with a stateful fake Stripe API behind
// STRIPE_API_BASE. The fake checks every request parameter, so a wrong one fails here.
import { openDesign } from "./helpers";
import { bodyOf, createCard, expect, freshContext, signUpViaApi, specFor, test, api } from "./accounts";
import { completedEvent, fakePay, fakeRefund, fakeRefundsFor, fakeSession, fakeSessionsFor, sendWebhook, sessionIdFromUrl } from "./stripe";
import type { APIRequestContext, APIResponse, Page } from "@playwright/test";

const origin = (baseURL: string | undefined) => new URL(baseURL!).origin;
const nameField = (page: Page) => page.getByLabel("Name", { exact: true });
const continueButton = (page: Page) => page.getByRole("button", { name: "Continue to checkout" });
/** A name, a wish and a letter of the buyer's own, so that checkout does not stop to ask about a blank card. */
async function fillCard(page: Page, name: string) {
  await nameField(page).fill(name);
  await page.getByLabel("Wish", { exact: true }).fill("Cake, naps and zoomies.");
  await page.getByLabel("Paragraph 1", { exact: true }).fill("You make every day better.");
}
// The app's COUNTRY_HEADER in playwright.config.ts. A real host sets it from the visitor's IP.
const COUNTRY = "x-test-country";

/** POST /api/checkout as the builder does. */
const checkout = (request: APIRequestContext, baseURL: string | undefined, cardId: unknown, headers: Record<string, string> = {}) =>
  request.post("/api/checkout", { headers: { origin: origin(baseURL), "content-type": "application/json", ...headers }, data: JSON.stringify({ cardId }) });

async function startCheckout(request: APIRequestContext, baseURL: string | undefined, cardId: string, headers: Record<string, string> = {}) {
  const res = await checkout(request, baseURL, cardId, headers);
  expect(res.status()).toBe(200);
  const { url } = await res.json();
  return { url: url as string, sessionId: sessionIdFromUrl(url) };
}

/** A signed-in buyer with a saved card. */
async function buyerWithCard(request: APIRequestContext, baseURL: string | undefined, name = "Maya") {
  await signUpViaApi(request, baseURL);
  return createCard(request, baseURL, specFor(name));
}

const getCard = (request: APIRequestContext, baseURL: string | undefined, id: string) => api(request, baseURL).get(id).then((r) => r.json());

test("Save and then Checkout, before the save has answered, make one card", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  await openDesign(page);
  await fillCard(page, "Once");
  let creates = 0;
  await page.route("**/api/cards", async (route) => {
    creates++;
    await new Promise((r) => setTimeout(r, 1000)); // a slow connection
    await route.continue();
  });
  await page.getByRole("button", { name: "Save to my account" }).click();
  await continueButton(page).click();
  await page.waitForURL(/\/pay\/cs_test_/);
  expect(creates).toBe(1);
});

test("coming back from Stripe to a page the browser kept: the button works again", async ({ page, baseURL }) => {
  await buyerWithCard(page.request, baseURL).then((card) => openDesign(page, `/design?card=${card.id}`));
  await page.route("**/pay/cs_test_*", (route) => route.fulfill({ status: 204 })); // an empty answer: the browser stays on this page
  const left = page.waitForRequest(/\/pay\/cs_test_/);
  await continueButton(page).click();
  await left;
  await expect(page.getByRole("button", { name: "Opening checkout…" })).toBeDisabled();
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect(continueButton(page)).toBeEnabled();
});

test("a buyer in Canada: design, pay 8 CAD at Stripe, and the webhook makes the card live", { tag: "@safari" }, async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  await page.context().setExtraHTTPHeaders({ [COUNTRY]: "CA" }); // every page and fetch of this browser comes from Canada
  await page.goto("/");
  await expect(page.locator(".coin")).toContainText("$8 CAD");
  await expect(page.locator(".gate-terms")).toContainText("Pay once: $8 CAD.");
  await openDesign(page);
  await fillCard(page, "Maya");
  await expect(page.locator("#checkout-note")).toContainText("$8 CAD, paid once");
  await expect(page.locator("#checkout-note")).toContainText("7 days");

  // The card is not saved yet: the button saves it, then asks the server for a session, then follows the redirect.
  await continueButton(page).click();
  await page.waitForURL(/\/pay\/cs_test_/);
  const sessionId = sessionIdFromUrl(page.url());
  await expect(page.locator("#product")).toHaveText("Pixel card for Maya");
  await expect(page.locator("#amount")).toHaveText("8.00 CAD");
  await expect(page.locator("#submit-message")).toContainText("7 days");

  const { params } = await fakeSession(page.request, sessionId);
  expect(params).toMatchObject({
    mode: "payment",
    metadata: { orderId: params.client_reference_id },
    success_url: `${origin(baseURL)}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
  });
  expect(params.cancel_url).toBe(`${origin(baseURL)}/design?card=${params.metadata.cardId}`);
  const card = await getCard(page.request, baseURL, params.metadata.cardId);
  expect(card.editState).toEqual({ kind: "draft" }); // nothing is live until the payment lands

  const visitor = await freshContext(page.context().browser()!, baseURL);
  expect((await visitor.request.get(`/c/${card.slug}`)).status()).toBe(404); // unpaid: not there

  await fakePay(page.request, sessionId);
  const hook = await sendWebhook(page.request, "checkout.session.completed", completedEvent(sessionId));
  expect(await bodyOf(hook)).toEqual({ status: 200, body: { received: true, outcome: "settled" } });

  const live = await visitor.newPage();
  expect((await live.goto(`/c/${card.slug}`))!.status()).toBe(200);
  await expect(live.locator("#greeting")).toContainText(/maya/i);
  await visitor.close();

  await page.goto("/dashboard");
  const row = page.locator(".card-row");
  await expect(row).toContainText("Edit until");
  const order = row.locator(".order");
  await expect(order).toHaveCount(1);
  await row.getByText("Payment", { exact: true }).click();
  await expect(order).toContainText("$8 CAD");
  await expect(order).toContainText("paid");
  await expect(order.getByRole("link", { name: "Receipt" })).toHaveAttribute("href", /^https:\/\/pay\.stripe\.test\/receipts\/ch_/);
  expect((await getCard(page.request, baseURL, card.id)).editState.kind).toBe("open");
});

for (const [label, country] of [["in the US", "US"], ["whose country is not known", null]] as const) {
  test(`a buyer ${label} sees and pays 7 USD`, async ({ page, baseURL }) => {
    const card = await buyerWithCard(page.request, baseURL);
    if (country) await page.context().setExtraHTTPHeaders({ [COUNTRY]: country });
    await page.goto("/");
    await expect(page.locator(".coin")).toContainText("$7 USD");
    await expect(page.locator(".gate-terms")).toContainText("Pay once: $7 USD.");
    await openDesign(page);
    await expect(page.locator("#checkout-note")).toContainText("$7 USD, paid once");

    // The body names no price and no country, so the server's header decides.
    const { url, sessionId } = await startCheckout(page.request, baseURL, card.id, country ? { [COUNTRY]: country } : {});
    await page.goto(url);
    await expect(page.locator("#amount")).toHaveText("7.00 USD");
    await fakePay(page.request, sessionId);
    await sendWebhook(page.request, "checkout.session.completed", completedEvent(sessionId));
    await page.goto("/dashboard");
    await expect(page.locator(".order")).toContainText("$7 USD");
  });
}

test("the success page settles the order itself when it arrives before the webhook, and the late webhook changes nothing", async ({ page, baseURL }) => {
  const card = await buyerWithCard(page.request, baseURL);
  const { sessionId } = await startCheckout(page.request, baseURL, card.id);
  await fakePay(page.request, sessionId, Math.floor(Date.now() / 1000) - 120);

  await page.goto(`/checkout/success?session_id=${sessionId}`);
  await expect(page).toHaveURL(new RegExp(`/dashboard\\?paid=${card.id}$`));
  const notice = page.locator(".paid-notice");
  await expect(notice).toContainText("Payment received");
  await expect(notice).toContainText("ready to send");
  await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
  await expect(page.locator(".card-row[data-just-paid]")).toHaveCount(1);
  const before = await getCard(page.request, baseURL, card.id);
  expect(before.editState.kind).toBe("open");

  const hook = await sendWebhook(page.request, "checkout.session.completed", completedEvent(sessionId));
  expect(await bodyOf(hook)).toEqual({ status: 200, body: { received: true, outcome: "settled" } });
  expect(await getCard(page.request, baseURL, card.id)).toEqual(before); // same window, nothing rewritten
  await page.goto("/dashboard");
  await expect(page.locator(".order")).toHaveCount(1);

  // Reloading the success page, as a buyer might, is harmless too.
  await page.goto(`/checkout/success?session_id=${sessionId}`);
  await expect(page).toHaveURL(/\/dashboard\?paid=/);
});

test("the edit window counts from Stripe's payment time, not from when the page was opened", async ({ page, baseURL }) => {
  const card = await buyerWithCard(page.request, baseURL);
  const { sessionId } = await startCheckout(page.request, baseURL, card.id);
  const paidAt = Math.floor(Date.now() / 1000) - 3 * 86_400;
  await fakePay(page.request, sessionId, paidAt);
  await page.goto(`/checkout/success?session_id=${sessionId}`);
  await expect(page).toHaveURL(/\/dashboard\?paid=/);
  const { editState } = await getCard(page.request, baseURL, card.id);
  expect(editState).toEqual({ kind: "open", until: new Date((paidAt + 7 * 86_400) * 1000).toISOString() });
});

test("an unpaid success page says it is processing, then moves on by itself once Stripe reports the payment", async ({ page, baseURL }) => {
  const card = await buyerWithCard(page.request, baseURL);
  const { sessionId } = await startCheckout(page.request, baseURL, card.id);
  await page.goto(`/checkout/success?session_id=${sessionId}`);
  await expect(page.getByRole("heading", { name: "Payment processing" })).toBeVisible();
  expect((await getCard(page.request, baseURL, card.id)).editState.kind).toBe("draft");

  await fakePay(page.request, sessionId);
  await expect(page).toHaveURL(/\/dashboard\?paid=/, { timeout: 15_000 });
  expect((await getCard(page.request, baseURL, card.id)).editState.kind).toBe("open");
});

test("the success page ignores ids that are not a Stripe session of ours", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  await page.goto("/checkout/success?session_id=cs_test_doesnotexist");
  await expect(page.getByRole("heading", { name: "Payment not found" })).toBeVisible();
  await page.goto("/checkout/success?session_id=../../v1/refunds");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/checkout/success");
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("a card that is already live answers 409 with its link, and no second session is made", async ({ page, baseURL }) => {
  const card = await buyerWithCard(page.request, baseURL);
  const { sessionId } = await startCheckout(page.request, baseURL, card.id);
  await fakePay(page.request, sessionId);
  await sendWebhook(page.request, "checkout.session.completed", completedEvent(sessionId));

  const again = await checkout(page.request, baseURL, card.id);
  expect(await bodyOf(again)).toEqual({ status: 409, body: { error: "already_live", link: `/c/${card.slug}` } });
  expect(await fakeSessionsFor(page.request, card.id)).toEqual([sessionId]); // no second session

  await openDesign(page, `/design?card=${card.id}`);
  await expect(continueButton(page)).toHaveCount(0); // nothing to buy
});

test("another user cannot check out someone else's card, and an unknown id looks the same", async ({ page, browser, baseURL }) => {
  const card = await buyerWithCard(page.request, baseURL, "Private");
  const other = await freshContext(browser, baseURL);
  await signUpViaApi(other.request, baseURL, "Mallory");

  const theirs = await bodyOf(await checkout(other.request, baseURL, card.id));
  expect(theirs).toEqual({ status: 404, body: { error: "not_found" } });
  expect(await bodyOf(await checkout(other.request, baseURL, crypto.randomUUID()))).toEqual(theirs);
  expect(await fakeSessionsFor(page.request, card.id)).toEqual([]); // Stripe was never asked

  await other.close();
  expect((await getCard(page.request, baseURL, card.id)).editState.kind).toBe("draft");
});

test("a refund webhook takes /c/<slug> down", async ({ page, browser, baseURL }) => {
  const card = await buyerWithCard(page.request, baseURL);
  const { sessionId } = await startCheckout(page.request, baseURL, card.id);
  const { paymentIntentId } = await fakePay(page.request, sessionId);
  await sendWebhook(page.request, "checkout.session.completed", completedEvent(sessionId));

  const visitor = await freshContext(browser, baseURL);
  expect((await visitor.request.get(`/c/${card.slug}`)).status()).toBe(200);

  await fakeRefund(page.request, paymentIntentId);
  const hook = await sendWebhook(page.request, "charge.refunded", { id: "ch_1", object: "charge", refunded: true, payment_intent: paymentIntentId });
  expect(await bodyOf(hook)).toEqual({ status: 200, body: { received: true, outcome: "refunded" } });
  expect((await visitor.request.get(`/c/${card.slug}`)).status()).toBe(404);
  await visitor.close();

  await page.goto("/dashboard");
  await expect(page.locator(".order")).toContainText("refunded");
  expect((await getCard(page.request, baseURL, card.id)).editState.kind).toBe("draft"); // editable again, and it can be bought again
  expect((await checkout(page.request, baseURL, card.id)).status()).toBe(200);
});

test("a second checkout closes the first session at Stripe, so it can no longer be paid", async ({ page, baseURL }) => {
  const card = await buyerWithCard(page.request, baseURL);
  const first = await startCheckout(page.request, baseURL, card.id);
  const second = await startCheckout(page.request, baseURL, card.id);
  expect(second.sessionId).not.toBe(first.sessionId);
  expect((await fakeSession(page.request, first.sessionId)).session.status).toBe("expired");
  expect((await fakeSession(page.request, second.sessionId)).session.status).toBe("open");

  await page.goto("/dashboard");
  const statuses = await page.locator(".order .order-status").allTextContents();
  expect(statuses.sort()).toEqual(["expired, not charged", "not finished"]);
});

/** Two concurrent checkouts of one card both get an open session. Whether they do depends on timing, so a round that closed one is retried on a new card. */
async function twoOpenSessions(request: APIRequestContext, baseURL: string | undefined): Promise<{ cardId: string; slug: string; sessions: string[] }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const card = await createCard(request, baseURL, specFor("Maya"));
    await Promise.all([checkout(request, baseURL, card.id), checkout(request, baseURL, card.id)]);
    const sessions = await fakeSessionsFor(request, card.id);
    const open = (await Promise.all(sessions.map((id) => fakeSession(request, id)))).filter((s) => s.session.status === "open");
    if (open.length === 2) return { cardId: card.id, slug: card.slug, sessions: open.map((s) => s.session.id) };
  }
  throw new Error("two concurrent checkouts never left two open sessions");
}

test("20 callers settle a duplicate payment at once, 20 rounds: no 5xx, one refund at Stripe, the first payment stays live", async ({ browser, baseURL }) => {
  test.setTimeout(240_000);
  let conflicts = 0; // times the fake answered 409 idempotency_key_in_use, as Stripe does while the first refund request still runs

  for (let round = 0; round < 20; round++) {
    const context = await freshContext(browser, baseURL); // a new buyer, because one may only start 10 checkouts in 10 minutes
    const { request } = context;
    await signUpViaApi(request, baseURL);
    const { cardId, slug, sessions } = await twoOpenSessions(request, baseURL);
    const [first, second] = sessions as [string, string];
    await fakePay(request, first);
    const { paymentIntentId } = await fakePay(request, second);
    expect((await sendWebhook(request, "checkout.session.completed", completedEvent(first))).status()).toBe(200);

    const webhooks = Array.from({ length: 10 }, () => sendWebhook(request, "checkout.session.completed", completedEvent(second)));
    const successPages = Array.from({ length: 10 }, () => request.get(`/checkout/success?session_id=${second}`, { maxRedirects: 0 }));
    const responses = await Promise.all([...webhooks, ...successPages]);
    expect(responses.map((r) => r.status()).filter((s) => s >= 500), `round ${round}: 5xx answers`).toEqual([]);
    for (const hook of await Promise.all(webhooks)) expect(["duplicate_refunded", "settled"]).toContain((await hook.json()).outcome);

    const refunds = await fakeRefundsFor(request, paymentIntentId);
    expect(refunds.executed, `round ${round}: refunds executed at Stripe`).toHaveLength(1);
    conflicts += refunds.conflicts;

    expect((await getCard(request, baseURL, cardId)).editState.kind).toBe("open"); // live with the first payment
    expect((await request.get(`/c/${slug}`)).status()).toBe(200);
    await context.close();
  }
  expect(conflicts, "no round overlapped, so the test proved nothing").toBeGreaterThan(0);
});

for (const first of ["the success page", "the webhook"] as const) {
  test(`a payment that lands after its order expired is refunded, and the buyer is told so, when ${first} sees it first`, async ({ page, baseURL }) => {
    const card = await buyerWithCard(page.request, baseURL);
    const { sessionId } = await startCheckout(page.request, baseURL, card.id);
    await sendWebhook(page.request, "checkout.session.expired", { id: sessionId, object: "checkout.session", status: "expired" });
    const { paymentIntentId } = await fakePay(page.request, sessionId);
    const hook = async () => (await bodyOf(await sendWebhook(page.request, "checkout.session.completed", completedEvent(sessionId)))).body.outcome;

    if (first === "the webhook") expect(await hook()).toBe("rejected_refunded");
    await page.goto(`/checkout/success?session_id=${sessionId}`);
    await expect(page.getByRole("heading", { name: "This payment was refunded" })).toBeVisible();
    if (first === "the success page") expect(await hook()).toBe("settled");

    expect((await fakeRefundsFor(page.request, paymentIntentId)).executed).toHaveLength(1);
    expect((await page.request.get(`/c/${card.slug}`)).status()).toBe(404);
    await page.locator(".lede").getByRole("link", { name: "My Cards" }).click();
    await expect(page.locator(".order")).toContainText("refunded");
  });
}

test("each limit answers 429 with Retry-After once its turns are used, and the builder says so", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const card = await buyerWithCard(page.request, baseURL); // the first of 30 cards
  const headers = { origin: origin(baseURL), "content-type": "application/json" };
  const live = await createCard(page.request, baseURL, specFor("Zip"));
  /** Use up `turns` calls, then check that the next one is refused. */
  const useUp = async (turns: number, call: () => Promise<APIResponse>) => {
    for (let i = 0; i < turns; i++) expect((await call()).status(), `call ${i + 1}`).not.toBe(429);
    const refused = await call();
    expect(refused.status()).toBe(429);
    expect(Number(refused.headers()["retry-after"])).toBeGreaterThan(0);
  };
  await useUp(120, () => page.request.post(`/api/cards/${card.id}/assets`, { headers, data: { contentType: "image/png", bytes: 1 } }));
  await useUp(60, () => api(page.request, baseURL).put(card.id, specFor("Maya")));
  await useUp(120, () => page.request.delete(`/api/cards/${card.id}/assets/${crypto.randomUUID()}.png`, { headers }));
  await useUp(10, () => checkout(page.request, baseURL, card.id));
  await useUp(28, () => api(page.request, baseURL).post(specFor("More")));

  const src = `/assets/cards/${live.id}/all.zip`;
  expect((await page.request.get(src)).status()).toBe(404); // a letter has nothing to download, and that uses no turn

  await openDesign(page, `/design?card=${card.id}`);
  await continueButton(page).click();
  await expect(page.getByText("That is a lot of checkouts in a row.")).toBeVisible();
});

test("Stripe's own expiry event marks the order expired", async ({ page, baseURL }) => {
  const card = await buyerWithCard(page.request, baseURL);
  const { sessionId } = await startCheckout(page.request, baseURL, card.id);
  const hook = await sendWebhook(page.request, "checkout.session.expired", { id: sessionId, object: "checkout.session", status: "expired" });
  expect(await bodyOf(hook)).toEqual({ status: 200, body: { received: true, outcome: "expired" } });
  await page.goto("/dashboard");
  await expect(page.locator(".order")).toContainText("expired, not charged");
});

test("checkout charges for the card on screen, not for the last autosave", async ({ page, baseURL }) => {
  const card = await buyerWithCard(page.request, baseURL, "Before");
  await openDesign(page, `/design?card=${card.id}`);
  await nameField(page).fill("Zed");
  await continueButton(page).click(); // well inside the autosave pause
  await page.waitForURL(/\/pay\/cs_test_/);
  await expect(page.locator("#product")).toHaveText("Pixel card for Zed");
  expect((await getCard(page.request, baseURL, card.id)).spec.recipient.name).toBe("Zed");
});

test("signed out, the button goes to sign-in and comes back to the draft", async ({ page, baseURL }) => {
  await openDesign(page);
  await fillCard(page, "Carry");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("hbm:draft:v1"))).toContain("Carry");
  await continueButton(page).click();
  await expect(page).toHaveURL(/\/sign-in\?next=\/design$/);

  await signUpViaApi(page.request, baseURL); // the account the buyer makes there
  await page.goto("/design");
  await expect(nameField(page)).toHaveValue("Carry");
  await continueButton(page).click();
  await page.waitForURL(/\/pay\/cs_test_/);
  await expect(page.locator("#product")).toHaveText("Pixel card for Carry");
});

test("a failing checkout call shows an error and leaves the form usable", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  await openDesign(page);
  await fillCard(page, "Oops");
  await page.route("**/api/checkout", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "payments_unavailable" }) }));
  await continueButton(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "Payments are not available" })).toBeVisible();
  await expect(continueButton(page)).toBeEnabled();
});

test("webhooks need a valid signature", async ({ page, baseURL }) => {
  const card = await buyerWithCard(page.request, baseURL);
  const { sessionId } = await startCheckout(page.request, baseURL, card.id);
  await fakePay(page.request, sessionId);
  const event = completedEvent(sessionId);

  expect((await sendWebhook(page.request, "checkout.session.completed", event, { tamper: true })).status()).toBe(400);
  expect((await sendWebhook(page.request, "checkout.session.completed", event, { secret: "whsec_someone_else" })).status()).toBe(400);
  expect((await sendWebhook(page.request, "checkout.session.completed", event, { unsigned: true })).status()).toBe(400);
  expect((await getCard(page.request, baseURL, card.id)).editState.kind).toBe("draft"); // none of them did anything even though Stripe says paid

  expect((await sendWebhook(page.request, "checkout.session.completed", event)).status()).toBe(200);
  expect((await getCard(page.request, baseURL, card.id)).editState.kind).toBe("open");
  expect((await sendWebhook(page.request, "some.other.event", { id: "x" })).status()).toBe(200);
});

test("checkout and webhook refuse what they should", async ({ page, browser, baseURL }) => {
  const card = await buyerWithCard(page.request, baseURL);
  const refused = async (res: Awaited<ReturnType<typeof checkout>>) => bodyOf(res).then((r) => [r.status, r.body.error]);

  expect(await refused(await checkout(page.request, baseURL, card.id, { "content-type": "text/plain" }))).toEqual([415, "unsupported_media_type"]);
  expect(await refused(await checkout(page.request, baseURL, card.id, { origin: "https://evil.example" }))).toEqual([403, "forbidden_origin"]);
  expect(await refused(await checkout(page.request, baseURL, "not-a-uuid"))).toEqual([422, "invalid_request"]);
  expect(await refused(await checkout(page.request, baseURL, undefined))).toEqual([422, "invalid_request"]);
  const extra = await page.request.post("/api/checkout", { headers: { origin: origin(baseURL), "content-type": "application/json" }, data: JSON.stringify({ cardId: card.id, amountCents: 1 }) });
  expect(await refused(extra)).toEqual([422, "invalid_request"]); // a buyer cannot name a price: the body takes a card id and nothing else
  const notJson = await page.request.post("/api/checkout", { headers: { origin: origin(baseURL), "content-type": "application/json" }, data: Buffer.from("{nope") });
  expect(await refused(notJson)).toEqual([400, "invalid_json"]);

  const signedOut = await freshContext(browser, baseURL);
  expect(await refused(await checkout(signedOut.request, baseURL, card.id))).toEqual([401, "unauthorized"]);
  await signedOut.close();
});

test("oversized bodies get 413: 64 KB for cards and checkout, 1 MB for the webhook", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const json = { origin: origin(baseURL), "content-type": "application/json" };
  const big = (bytes: number) => JSON.stringify({ padding: "x".repeat(bytes) });

  const spec = await page.request.post("/api/cards", { headers: json, data: big(70 * 1024) });
  expect(await bodyOf(spec)).toEqual({ status: 413, body: { error: "payload_too_large" } });
  const card = await createCard(page.request, baseURL, specFor("Small"));
  const put = await page.request.put(`/api/cards/${card.id}`, { headers: json, data: big(70 * 1024) });
  expect(put.status()).toBe(413);
  const pay = await page.request.post("/api/checkout", { headers: json, data: big(70 * 1024) });
  expect(pay.status()).toBe(413);
  const hook = await page.request.post("/api/stripe/webhook", { headers: { "content-type": "application/json", "stripe-signature": "t=1,v1=x" }, data: big(1024 * 1024 + 1) });
  expect(hook.status()).toBe(413);

  // Under the caps nothing changes: a normal card still saves.
  expect((await api(page.request, baseURL).put(card.id, specFor("Still fine"))).status()).toBe(200);
});
