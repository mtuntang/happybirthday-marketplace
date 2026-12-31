// Helpers for the account specs: unique users, API calls with the headers a browser would send,
// and the seeding script that stands in for payment.
import { execSync } from "node:child_process";
import type { APIRequestContext, APIResponse, Browser, Page } from "@playwright/test";
import { expect, isOutside, test as base } from "./helpers";
import { e2eDatabaseUrl } from "../../scripts/e2e-env";

export { expect };
export const PASSWORD = "correct horse battery";

/**
 * Better Auth rate-limits sign-in and sign-up per client IP (3 per 10 s), and every test here is
 * the same IP. A fresh `x-forwarded-for` per test gives each its own bucket, with no switch in the app.
 */
export const test = base.extend({
  extraHTTPHeaders: async ({}, use) => {
    const n = () => Math.floor(Math.random() * 254) + 1;
    await use({ "x-forwarded-for": `10.${n()}.${n()}.${n()}` });
  },
});

let counter = 0;
export const uniqueEmail = (tag = "user") => `${tag}-${Date.now().toString(36)}-${++counter}-${Math.random().toString(36).slice(2, 8)}@example.test`;

/** Create an account in the browser's context through the UI and land on the dashboard. */
export async function signUpViaUi(page: Page, name = "Test User") {
  const email = uniqueEmail();
  await page.goto("/sign-up");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return { email, name };
}

const origin = (baseURL: string | undefined) => new URL(baseURL ?? "http://127.0.0.1").origin;

/** Create an account through the API. The context's cookie jar keeps the session, so later calls are signed in. */
export async function signUpViaApi(request: APIRequestContext, baseURL: string | undefined, name = "Api User") {
  const email = uniqueEmail("api");
  const res = await request.post("/api/auth/sign-up/email", { headers: { origin: origin(baseURL) }, data: { email, password: PASSWORD, name } });
  expect(res.ok()).toBe(true);
  return { email, name };
}

/** A same-origin JSON call, as the builder makes it. Override `headers` to break one of the guards. */
export function api(request: APIRequestContext, baseURL: string | undefined) {
  const base = { origin: origin(baseURL), "content-type": "application/json" };
  return {
    post: (spec: unknown, headers: Record<string, string> = {}) => request.post("/api/cards", { headers: { ...base, ...headers }, data: JSON.stringify(spec) }),
    put: (id: string, spec: unknown, headers: Record<string, string> = {}) => request.put(`/api/cards/${id}`, { headers: { ...base, ...headers }, data: JSON.stringify(spec) }),
    get: (id: string) => request.get(`/api/cards/${id}`),
  };
}

export const specFor = (name: string, paragraph = "Happy day!") => ({
  v: 1,
  occasion: "birthday",
  scenery: "meadow",
  character: "pup",
  recipient: { name, age: 7 },
  message: { body: "Cake, naps and zoomies.", from: "Alex" },
  lock: { opensOn: null, password: null },
  reward: { kind: "letter", paragraphs: [paragraph], sign: "with love" },
});

export async function createCard(request: APIRequestContext, baseURL: string | undefined, spec: unknown): Promise<{ id: string; slug: string }> {
  const res = await api(request, baseURL).post(spec);
  expect(res.status()).toBe(201);
  return res.json();
}

/**
 * Start listening for the next autosave of a card. Call it BEFORE the edit, then `await` it after.
 * The save lands 800 ms after the edit plus one PUT, and under load that PUT alone can take seconds,
 * so a fixed timeout on the stored value is a race. This waits for the PUT itself and checks it succeeded.
 */
export function nextAutosave(page: Page, cardId: string) {
  const sent = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith(`/api/cards/${cardId}`));
  return async () => expect((await sent).status()).toBe(200);
}

/** Run the seeding script (`scripts/e2e-seed.ts`), which writes to the database with @hbm/db. */
export function seed(command: "pay" | "refund" | "legacy" | "corrupt", cardId: string, daysAgo?: number): string {
  return runSeed([command, cardId, ...(daysAgo === undefined ? [] : [String(daysAgo)])]);
}

/** Break one part of a stored card, as an update that no longer takes it would. `whole` leaves nothing readable. */
export const damage = (cardId: string, part: "look" | "name" | "age" | "message" | "password" | "letter" | "photos" | "whole"): string => runSeed(["damage", cardId, part]);

function runSeed(words: string[]): string {
  const args = ["scripts/e2e-seed.ts", ...words];
  // A command string, not `execFileSync("bun")`: on Windows `bun` is a .cmd shim that needs a shell. The arguments are ids and numbers.
  return execSync(`bun ${args.join(" ")}`, { env: { ...process.env, DATABASE_URL: process.env.E2E_DATABASE_URL ?? e2eDatabaseUrl() }, stdio: "pipe" }).toString();
}

/** A browser context with its own cookies and its own rate-limit bucket: a second person, or a stranger with no session. */
export async function freshContext(browser: Browser, baseURL: string | undefined) {
  const n = () => Math.floor(Math.random() * 254) + 1;
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": `10.${n()}.${n()}.${n()}` } });
  await context.route(isOutside, (route) => route.abort()); // no outside network, as in `test`
  return context;
}

export const bodyOf = async (res: APIResponse) => ({ status: res.status(), body: await res.json().catch(() => null) });
