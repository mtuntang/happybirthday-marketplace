import { afterAll, beforeAll } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCardSpec } from "@hbm/spec";
import { PrismaClient } from "@prisma/client";
import { createDb } from "../src";

const BASE_URL = process.env.DATABASE_URL ?? "postgresql://hbm:hbm@localhost:5432/hbm";
const DB_DIR = join(import.meta.dir, "..");
const ROOT = join(DB_DIR, "../..");

export const demoSpec = () =>
  JSON.parse(readFileSync(join(DB_DIR, "../../apps/web/public/play/fixtures/demo.json"), "utf8"));
export const demoCardSpec = () => parseCardSpec(demoSpec());

/**
 * Gives the calling test file its own Postgres schema, migrated from `prisma/migrations`, and drops
 * it afterwards. Files cannot see each other's rows, and every run starts empty.
 * Read `db` inside tests, not at import time.
 */
export function useTestDb() {
  const schema = `t_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const url = new URL(BASE_URL);
  url.searchParams.set("schema", schema);
  url.searchParams.set("connection_limit", "20"); // the concurrency test needs 10 live connections
  const ctx = {} as { db: PrismaClient };
  let admin: PrismaClient;

  beforeAll(async () => {
    admin = createDb(BASE_URL);
    try {
      await admin.$connect();
    } catch (e) {
      throw new Error(`Postgres is not reachable at ${url.host}. Run \`docker compose up -d\` first. (${e})`);
    }
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    const migrate = Bun.spawnSync(["bunx", "prisma", "migrate", "deploy", "--schema", "packages/db/prisma/schema.prisma"], {
      cwd: ROOT,
      env: { ...process.env, DATABASE_URL: url.toString() },
    });
    if (migrate.exitCode !== 0) throw new Error(`prisma migrate deploy failed:\n${migrate.stdout}\n${migrate.stderr}`);
    ctx.db = createDb(url.toString());
  }, 60_000);

  afterAll(async () => {
    await ctx.db?.$disconnect();
    await admin?.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await admin?.$disconnect();
  });

  return ctx;
}

let n = 0;
export const makeUser = (db: PrismaClient) => {
  n += 1;
  return db.user.create({ data: { id: `u${n}-${crypto.randomUUID()}`, name: `User ${n}`, email: `u${n}-${crypto.randomUUID()}@example.com` } });
};
