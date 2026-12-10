import { afterAll, beforeAll } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCardSpec } from "@hbm/spec";
import { PrismaClient } from "@prisma/client";
import { createDb } from "../src";

const BASE_URL = process.env.DATABASE_URL ?? "postgresql://hbm:hbm@localhost:5432/hbm";
const DB_DIR = join(import.meta.dir, "..");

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
    const migrate = Bun.spawnSync(["bunx", "prisma", "migrate", "deploy"], {
      cwd: DB_DIR,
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

/**
 * A `db` whose `order.updateMany` runs `afterFailure` after the database rejects it and before the
 * error reaches the caller. That is the one gap a sibling request can use: it pins "another call
 * moved the order between the unique violation and the code that reads the order to classify it".
 */
export function withOrderUpdateRace<T extends object>(db: T, afterFailure: (error: unknown) => Promise<void>): T {
  const bound = <O extends object>(target: O, override: (name: string | symbol, member: unknown) => unknown): O =>
    new Proxy(target, {
      get(_, name) {
        const member = Reflect.get(target, name);
        const replaced = override(name, member);
        if (replaced !== undefined) return replaced;
        return typeof member === "function" ? member.bind(target) : member;
      },
    });
  return bound(db, (name, order) =>
    name === "order"
      ? bound(order as object, (method, fn) =>
          method === "updateMany"
            ? async (...args: unknown[]) => {
                try {
                  return await (fn as (...a: unknown[]) => Promise<unknown>).apply(order, args);
                } catch (error) {
                  await afterFailure(error);
                  throw error;
                }
              }
            : undefined,
        )
      : undefined,
  );
}
