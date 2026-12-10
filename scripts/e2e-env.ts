// Where the e2e run keeps its data. It gets its own Postgres schema, so it never touches dev data
// and can start from empty. Shared by playwright.config.ts, e2e-db.ts and e2e-seed.ts.
const BASE_URL = process.env.DATABASE_URL ?? "postgresql://hbm:hbm@localhost:5432/hbm";

export const E2E_SCHEMA = process.env.E2E_DB_SCHEMA ?? "e2e";

export const baseDatabaseUrl = () => BASE_URL;

export function e2eDatabaseUrl(): string {
  const url = new URL(BASE_URL);
  url.searchParams.set("schema", E2E_SCHEMA);
  return url.toString();
}
