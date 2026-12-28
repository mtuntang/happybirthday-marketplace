// Needs Docker, the Postgres and the MinIO of docker-compose.yml, like the @hbm/db and @hbm/storage tests.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createDb } from "../packages/db/src";
import { createBackupBucket, type BackupBucket } from "../packages/storage/src";
import { ensureBucket } from "../packages/storage/test/bucket";
import { KEEP, PG_IMAGE, backUp, copies, restore } from "./backup-db";

const base = new URL(process.env.DATABASE_URL ?? "postgresql://hbm:hbm@localhost:5432/hbm");
const run = `backup_${process.pid}_${Date.now()}`;
const at = (db: string, host = base.hostname) => Object.assign(new URL(base), { hostname: host, pathname: `/${db}`, search: "" }).href;
const inDocker = (db: string) => at(db, "host.docker.internal"); // the tools run in a container
const admin = createDb(at(base.pathname.slice(1)));
const databases: string[] = [];
async function database(name: string): Promise<string> {
  const db = `${run}_${name}`;
  await admin.$executeRawUnsafe(`CREATE DATABASE "${db}"`);
  databases.push(db);
  return db;
}
/** Run the statements in order and give the rows of the last one. */
const query = async (db: string, ...statements: string[]): Promise<unknown> => {
  const client = createDb(at(db));
  try {
    let rows: unknown;
    for (const s of statements) rows = await client.$queryRawUnsafe(s);
    return rows;
  } finally {
    await client.$disconnect();
  }
};

/** A bucket in memory, for the rules about old copies. */
function memoryBucket(names: string[]) {
  const held = new Map<string, Uint8Array>(names.map((n) => [n, new Uint8Array(3)]));
  const bucket: BackupBucket = {
    put: async (k, body) => void held.set(k, body),
    get: async (k) => held.get(k)!,
    size: async (k) => held.get(k)!.length,
    list: async () => [...held.keys()],
    remove: async (k) => void held.delete(k),
  };
  return { bucket, held };
}
const january = Array.from({ length: KEEP + 1 }, (_, i) => `db/2026-01-${String(i + 1).padStart(2, "0")}T09-00-00.dump`);

let source: string;
beforeAll(async () => {
  source = await database("source");
  await query(
    source,
    `CREATE TABLE "User" (id text PRIMARY KEY, email text UNIQUE)`,
    `CREATE TABLE "Card" (id text PRIMARY KEY, "userId" text REFERENCES "User", spec jsonb)`,
    `CREATE TABLE "Order" (id text PRIMARY KEY)`,
    `INSERT INTO "User" VALUES ('u1', 'jose@example.com')`,
    `INSERT INTO "Card" VALUES ('c1', 'u1', '{"name": "José ♥"}')`,
  );
});
afterAll(async () => {
  for (const db of databases) await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${db}" WITH (FORCE)`);
  await admin.$disconnect();
});

test("a copy goes through a real bucket and comes back whole, keys and accents included", async () => {
  const config = {
    endpoint: process.env.S3_ENDPOINT ?? "http://localhost:9000",
    region: process.env.S3_REGION ?? "us-east-1",
    bucket: process.env.S3_BUCKET ?? "hbm-assets",
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "hbmdev",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "hbmdev-not-a-secret",
  };
  await ensureBucket(config);
  const bucket = createBackupBucket(config);
  const name = await backUp({ url: inDocker(source), checkUrl: inDocker(await database("check")), bucket, now: new Date() });
  try {
    const target = await database("target");
    expect(await restore({ url: inDocker(target), bucket, name })).toBe(name);
    expect(await query(target, `SELECT c.spec->>'name' AS name, u.email FROM "Card" c JOIN "User" u ON u.id = c."userId"`)).toEqual([{ name: "José ♥", email: "jose@example.com" }]);
    await expect(query(target, `INSERT INTO "Card" VALUES ('c2', 'nobody', '{}')`)).rejects.toThrow(); // the foreign key came along
    await expect(restore({ url: inDocker(target), bucket, name })).rejects.toThrow(/pg_restore failed/); // never on top of a database in use
  } finally {
    await bucket.remove(name);
  }
}, 120_000);

test("only the newest copies stay, and the new one is among them", async () => {
  const { bucket } = memoryBucket(january);
  const name = await backUp({ url: inDocker(source), checkUrl: inDocker(await database("keep")), bucket, now: new Date("2026-12-27T09:00:00Z") });
  expect(name).toBe("db/2026-12-27T09-00-00.dump");
  expect(await copies(bucket)).toEqual([...january.slice(2), name]);
}, 120_000);

test("when the dump or the test restore fails, nothing is stored, no old copy goes, and the address stays out of the message", async () => {
  const { bucket, held } = memoryBucket(january);
  const attempt = (url: string, checkUrl: string) => backUp({ url, checkUrl, bucket, now: new Date() }).then(() => "stored", (e: Error) => e.message);
  const noSuchDatabase = await attempt(inDocker(`${run}_missing`), inDocker(source));
  const checkNotEmpty = await attempt(inDocker(source), inDocker(source));
  for (const message of [noSuchDatabase, checkNotEmpty]) {
    expect(message).toMatch(/failed/);
    for (const secret of ["postgresql://", "host.docker.internal", `${run}_missing`, new URL(inDocker(source)).username, "already exists"]) expect(message).not.toContain(secret);
  }
  expect(noSuchDatabase).toContain("could not connect");
  expect([...held.keys()]).toEqual(january);
}, 120_000);

test("the tools come from the Postgres that docker-compose.yml runs", () => {
  expect(readFileSync(`${import.meta.dir}/../docker-compose.yml`, "utf8")).toContain(PG_IMAGE);
});
