// The built app with something broken: each outage may only take down what needs the broken part. Each test starts its own
// `next start` against the suite's database, with one service replaced by a server that accepts a connection and never answers.
// Every line those servers print is kept, and must hold nothing a person typed.
import { spawn } from "node:child_process";
import { createServer, type AddressInfo, type Server } from "node:net";
import { resolve } from "node:path";
import type { APIRequestContext } from "@playwright/test";
import { cardPrefix } from "../../packages/spec/src";
import { e2eAppEnv } from "../../scripts/e2e-env";
import { api, createCard, expect, seed, signUpViaApi, specFor, test } from "./accounts";
import { bucket, collageSpec, makePng, readAsset, uploadFile } from "./photos";
import { completedEvent, fakePay, fakeRefund, sendWebhook, sessionIdFromUrl } from "./stripe";

test.describe.configure({ timeout: 120_000 });

const listen = (server: Server) => new Promise<number>((done) => server.listen(0, "127.0.0.1", () => done((server.address() as AddressInfo).port)));

/** Words no page or library would print by itself, one in every field a person can fill. */
const PLANTED = { name: "QZNAME", message: "qzmessage", from: "qzfrom", letter: "qzletter", hint: "qzhint", person: "Qzperson" };
const planted = (reward: object = { kind: "letter", paragraphs: [PLANTED.letter], sign: "qzsign" }) => ({
  ...specFor(PLANTED.name),
  message: { body: PLANTED.message, from: PLANTED.from },
  lock: { opensOn: null, password: { match: "exact", hint: PLANTED.hint, hash: 1 } },
  reward,
});

type Broken = "STRIPE_API_BASE" | "S3_ENDPOINT" | "EMAIL_API_BASE";

/** Run `body` against an app whose `broken` services hang, then check its log. */
async function withApp(broken: Broken[], body: (origin: string, log: () => string) => Promise<{ email: string }>) {
  const hung = createServer(() => {}); // takes the connection and says nothing
  const deadUrl = `http://127.0.0.1:${await listen(hung)}`;
  const probe = createServer();
  const port = await listen(probe);
  await new Promise((done) => probe.close(done));
  const origin = `http://127.0.0.1:${port}`;

  const app = spawn(process.execPath, [resolve("apps/web/node_modules/next/dist/bin/next"), "start", "-p", String(port)], {
    cwd: resolve("apps/web"),
    env: { ...process.env, ...e2eAppEnv(origin), ...Object.fromEntries(broken.map((name) => [name, deadUrl])) },
  });
  let log = "";
  for (const stream of [app.stdout, app.stderr]) stream.on("data", (chunk) => (log += chunk));
  try {
    await expect.poll(() => fetch(`${origin}/play/`).then((r) => r.status, () => 0), { timeout: 60_000 }).toBe(200);
    const { email } = await body(origin, () => log);
    expect(log).toContain("Ready");
    for (const secret of [...Object.values(PLANTED), "qzsign", email]) expect(log.toLowerCase(), "the server's log").not.toContain(secret.toLowerCase());
  } finally {
    app.kill();
    hung.close();
  }
}

/** A buyer with a draft and a live card that shows one photo, made on the healthy app. */
async function buyer(request: APIRequestContext, baseURL: string | undefined) {
  const { email } = await signUpViaApi(request, baseURL, PLANTED.person);
  const draft = await createCard(request, baseURL, planted());
  const live = await createCard(request, baseURL, planted());
  const src = await uploadFile(request, baseURL, live.id, makePng(), "image/png");
  const reward = collageSpec("x", [src]).reward;
  expect((await api(request, baseURL).put(live.id, planted(reward))).status()).toBe(200);
  seed("pay", live.id);
  return { email, draft, live, src, liveSpec: planted(reward) };
}
const checkout = (request: APIRequestContext, origin: string, cardId: string) => request.post(`${origin}/api/checkout`, { headers: { origin, "content-type": "application/json" }, data: JSON.stringify({ cardId }), timeout: 60_000 });
const at = (request: APIRequestContext, origin: string) => ({
  page: async (path: string) => (await request.get(origin + path)).status(),
  save: async (id: string, spec: unknown) => (await request.put(`${origin}/api/cards/${id}`, { headers: { origin, "content-type": "application/json" }, data: JSON.stringify(spec), timeout: 60_000 })).status(),
});

test("Stripe hangs: live cards, the dashboard, saving and photos still work, and checkout fails in time", async ({ request, baseURL }) => {
  const b = await buyer(request, baseURL);
  await withApp(["STRIPE_API_BASE"], async (origin) => {
    const app = at(request, origin);
    const from = Date.now();
    const stuck = checkout(request, origin, b.draft.id).then((r) => ({ status: r.status(), ms: Date.now() - from }));
    // All of this while a checkout is waiting for Stripe.
    expect(await app.page(`/c/${b.live.slug}`)).toBe(200);
    expect(await app.page("/dashboard")).toBe(200);
    expect(await app.save(b.draft.id, planted())).toBe(200);
    expect((await readAsset(request, origin + b.src)).status()).toBe(302);
    expect((await request.post(`${origin}/api/cards/${b.draft.id}/assets`, { headers: { origin, "content-type": "application/json" }, data: { contentType: "image/png", bytes: 100 } })).status()).toBe(200);
    const { status, ms } = await stuck;
    expect(status).toBeGreaterThanOrEqual(500);
    expect(ms).toBeLessThan(20_000);
    return b;
  }).finally(() => bucket.deleteAssets(cardPrefix(b.live.id)));
});

test("storage hangs: cards play, and saving and checkout work; only a new photo is refused, in time", async ({ request, baseURL }) => {
  const b = await buyer(request, baseURL);
  const unsaved = await uploadFile(request, baseURL, b.draft.id, makePng(), "image/png");
  await withApp(["S3_ENDPOINT"], async (origin) => {
    const app = at(request, origin);
    const from = Date.now();
    const stuck = app.save(b.draft.id, planted(collageSpec("x", [unsaved]).reward)).then((status) => ({ status, ms: Date.now() - from }));
    expect(await app.page(`/c/${b.live.slug}`)).toBe(200);
    expect(await app.page("/dashboard")).toBe(200);
    expect(await app.save(b.live.id, b.liveSpec)).toBe(200); // its photo was checked when it was first saved
    expect((await checkout(request, origin, b.draft.id)).status()).toBe(200);
    const { status, ms } = await stuck;
    expect(status).toBeGreaterThanOrEqual(500);
    expect(ms).toBeLessThan(13_000);
    return b;
  }).finally(() => Promise.all([b.live.id, b.draft.id].map((id) => bucket.deleteAssets(cardPrefix(id)))));
});

test("email hangs: everything else works, and asking for a reset answers at once", async ({ request, baseURL }) => {
  const b = await buyer(request, baseURL);
  await withApp(["EMAIL_API_BASE"], async (origin) => {
    const app = at(request, origin);
    const from = Date.now();
    const reset = await request.post(`${origin}/api/auth/request-password-reset`, { headers: { origin }, data: { email: b.email, redirectTo: "/reset-password" } });
    expect(reset.status()).toBe(200);
    expect(Date.now() - from).toBeLessThan(3_000);
    expect(await app.page(`/c/${b.live.slug}`)).toBe(200);
    expect(await app.save(b.draft.id, planted())).toBe(200);
    expect((await checkout(request, origin, b.draft.id)).status()).toBe(200);
    await new Promise((r) => setTimeout(r, 11_000)); // the mail is given up on after 10 s, and what that prints is checked too
    return b;
  }).finally(() => bucket.deleteAssets(cardPrefix(b.live.id)));
});

test("a card nobody can read: its owner's dashboard and other cards work, and a full purchase logs nothing private", async ({ request, baseURL }) => {
  const b = await buyer(request, baseURL);
  const bad = await createCard(request, baseURL, planted());
  seed("pay", bad.id);
  seed("corrupt", bad.id);
  await withApp([], async (origin, log) => {
    const app = at(request, origin);
    const dashboard = await request.get(`${origin}/dashboard`);
    expect(dashboard.status()).toBe(200);
    const html = await dashboard.text();
    expect(html).toContain("There is a problem with this card");
    expect(html).toContain(PLANTED.name); // the readable ones are still listed
    expect(await app.page(`/c/${b.live.slug}`)).toBe(200);
    expect(await app.page(`/c/${bad.slug}`)).toBe(500);
    await expect.poll(log).toContain(`"card_unreadable","cardId":"${bad.id}"`); // the log names the card and the fault, and nothing the buyer typed (checked below)
    expect(log()).toMatch(/"reason":"[^"]*: invalid_/);
    expect(await app.page(`/api/cards/${bad.id}`)).toBeGreaterThanOrEqual(400);

    // Everything that writes a log line: a purchase, a refund, and requests that fail.
    const { url } = (await (await checkout(request, origin, b.draft.id)).json()) as { url: string };
    const session = sessionIdFromUrl(url);
    const { paymentIntentId } = await fakePay(request, session);
    const hook = (type: string, object: Record<string, unknown>) => sendWebhook({ post: (path: string, o: object) => request.post(origin + path, o) } as APIRequestContext, type, object);
    expect((await hook("checkout.session.completed", completedEvent(session))).status()).toBe(200);
    expect(await app.page(`/c/${b.draft.slug}`)).toBe(200);
    await fakeRefund(request, paymentIntentId);
    expect((await hook("charge.refunded", { object: "charge", refunded: true, payment_intent: paymentIntentId })).status()).toBe(200);
    expect(await app.page(`/c/${b.draft.slug}`)).toBe(404);
    expect(await app.save(b.draft.id, { ...planted(), occasion: PLANTED.message })).toBe(422);
    await request.post(`${origin}/api/auth/sign-in/email`, { headers: { origin }, data: { email: b.email, password: "wrong password" } });
    return b;
  }).finally(() => bucket.deleteAssets(cardPrefix(b.live.id)));
});
