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
