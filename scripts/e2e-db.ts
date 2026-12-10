// Resets the e2e schema (drop, create, migrate) before the app starts. Safe to rerun.
import { join } from "node:path";
import { createDb } from "../packages/db/src";
import { E2E_SCHEMA, baseDatabaseUrl, e2eDatabaseUrl } from "./e2e-env";

const admin = createDb(baseDatabaseUrl());
try {
  await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${E2E_SCHEMA}" CASCADE`);
  await admin.$executeRawUnsafe(`CREATE SCHEMA "${E2E_SCHEMA}"`);
} catch (e) {
  throw new Error(`Postgres is not reachable. Run \`docker compose up -d\` first. (${e})`);
} finally {
  await admin.$disconnect();
}

const migrate = Bun.spawnSync(["bunx", "prisma", "migrate", "deploy"], {
  cwd: join(import.meta.dir, "../packages/db"),
  env: { ...process.env, DATABASE_URL: e2eDatabaseUrl() },
});
if (migrate.exitCode !== 0) throw new Error(`prisma migrate deploy failed:\n${migrate.stdout}\n${migrate.stderr}`);
console.log(`e2e schema "${E2E_SCHEMA}" is migrated`);
