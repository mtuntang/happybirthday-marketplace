// The fake Stripe API the e2e app talks to (scripts/fake-stripe.ts). Its key and the webhook secret are
// fixed fakes: they protect nothing, and the tests use the same values to sign events.
import { FAKE_SECRET_KEY } from "./fake-stripe/server";

export const E2E_STRIPE_PORT = Number(process.env.STRIPE_PORT ?? 12112);
export const E2E_STRIPE_URL = `http://127.0.0.1:${E2E_STRIPE_PORT}`;
export const E2E_STRIPE_SECRET_KEY = FAKE_SECRET_KEY;
export const E2E_WEBHOOK_SECRET = "whsec_e2e_fake_not_for_real_use";

// Where the e2e run keeps its data. It gets its own Postgres schema, so it never touches dev data
// and can start from empty. Shared by playwright.config.ts, e2e-db.ts and e2e-seed.ts.
export const E2E_SCHEMA = process.env.E2E_DB_SCHEMA ?? "e2e";

/** `DATABASE_URL` without a `schema` parameter: the server itself, for creating and dropping schemas. */
export function baseDatabaseUrl(): string {
  const url = new URL(process.env.DATABASE_URL ?? "postgresql://hbm:hbm@localhost:5432/hbm");
  url.searchParams.delete("schema");
  return url.toString();
}

export function e2eDatabaseUrl(): string {
  const url = new URL(baseDatabaseUrl());
  url.searchParams.set("schema", E2E_SCHEMA);
  return url.toString();
}

/** The environment of an app under test that is served at `origin`. */
export const e2eAppEnv = (origin: string): Record<string, string> => ({
  NEXT_TELEMETRY_DISABLED: "1",
  DATABASE_URL: e2eDatabaseUrl(),
  BETTER_AUTH_URL: origin,
  BETTER_AUTH_SECRET: "e2e-fake-secret-not-for-real-use-0000000000",
  STRIPE_SECRET_KEY: E2E_STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET: E2E_WEBHOOK_SECRET,
  STRIPE_API_BASE: E2E_STRIPE_URL,
  RESEND_API_KEY: "re_e2e_fake",
  EMAIL_FROM: "Pixel Party <e2e@example.test>",
  EMAIL_API_BASE: E2E_STRIPE_URL, // the same fake keeps the emails
  // Each test sends its own x-forwarded-for to get its own rate-limit bucket (tests/builder/accounts.ts).
  // Production leaves this unset, so no header is trusted.
  TRUSTED_IP_HEADER: "x-forwarded-for",
  // The specs say where a visitor is with this header (tests/builder/checkout.spec.ts). Production names its host's header.
  COUNTRY_HEADER: "x-test-country",
});
