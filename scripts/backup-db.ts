// Copy the whole database to a private bucket, and prove that the copy can be restored.
//   bun scripts/backup-db.ts                   dump, restore into CHECK_DATABASE_URL as a test, upload, delete old copies
//   bun scripts/backup-db.ts --restore latest  put a copy (or `--restore <name>`) into RESTORE_DATABASE_URL, which must be empty
// It prints no row counts, no addresses and no messages of Postgres's tools, because the logs of a public repo are public. Needs Docker, for Postgres's own tools.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBackupBucket, type BackupBucket } from "../packages/storage/src";

/** Postgres's tools must not be older than the server. The same image as docker-compose.yml, which a test checks. */
export const PG_IMAGE = "postgres@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9";
export const KEEP = 30;
const PREFIX = "db/";
/** The tables a card cannot be served or refunded without. */
const VITAL = ["User", "Card", "Order"];

/** Run a Postgres tool in its image. The address goes in through the environment, so it is not in the process list. */
async function pg(command: string, url: string, io: { stdin?: Uint8Array; stdout?: string } = {}): Promise<string> {
  const proc = Bun.spawn(["docker", "run", "--rm", "-i", "--add-host=host.docker.internal:host-gateway", "-e", "PGURL", PG_IMAGE, "sh", "-c", command], {
    env: { ...process.env, PGURL: url },
    stdin: io.stdin ?? "ignore",
    stdout: io.stdout ? Bun.file(io.stdout) : "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([io.stdout ? "" : new Response(proc.stdout as ReadableStream).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) {
    // The tool's own words can name the server, its user or a row's contents, so they stay out of the log.
    const why = /connection to server|could not translate host name/.test(err) ? "could not connect or sign in to the database" : "run it on your own computer to see why";
    throw new Error(`${command.split(" ")[0]} failed (exit ${code}): ${why}`);
  }
  return out;
}

/** Which vital tables have rows. */
async function filled(url: string): Promise<string[]> {
  const sql = VITAL.map((t) => `select '${t}' where exists (select 1 from "${t}")`).join(" union all ");
  return (await pg(`psql "$PGURL" -At -v ON_ERROR_STOP=1 -c '${sql.replaceAll("'", `'\\''`)}'`, url)).split("\n").filter(Boolean);
}

/** Restore a dump into an empty database. All of it goes in, or none of it. */
const restoreInto = (url: string, dump: Uint8Array) => pg(`pg_restore --no-owner --no-acl --single-transaction --exit-on-error -d "$PGURL"`, url, { stdin: dump });

/** The copies in the bucket, oldest first: their names are dates. */
export const copies = async (bucket: BackupBucket): Promise<string[]> => (await bucket.list(PREFIX)).filter((k) => k.endsWith(".dump")).sort();

/** Returns the name of the new copy. Old copies go only after the new one is checked and stored, so failures never use them up. */
export async function backUp({ url, checkUrl, bucket, now }: { url: string; checkUrl: string; bucket: BackupBucket; now: Date }): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "db-backup-"));
  try {
    const path = join(dir, "db.dump");
    const expected = await filled(url);
    await pg(`pg_dump -Fc --no-owner --no-acl "$PGURL"`, url, { stdout: path });
    const dump = await readFile(path);
    await restoreInto(checkUrl, dump);
    const restored = await filled(checkUrl);
    const lost = expected.filter((t) => !restored.includes(t));
    if (lost.length) throw new Error(`the copy has no rows in ${lost.join(", ")}`);

    const name = `${PREFIX}${now.toISOString().replaceAll(":", "-").slice(0, 19)}.dump`;
    await bucket.put(name, dump);
    const stored = await bucket.size(name);
    if (stored !== dump.length) throw new Error(`the bucket holds ${stored} bytes of ${dump.length}`);
    for (const old of (await copies(bucket)).slice(0, -KEEP)) await bucket.remove(old);
    return name;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function restore({ url, bucket, name }: { url: string; bucket: BackupBucket; name: string }): Promise<string> {
  const key = name === "latest" ? (await copies(bucket)).at(-1) : name;
  if (!key) throw new Error("there are no copies in the bucket");
  await restoreInto(url, await bucket.get(key));
  return key;
}

if (import.meta.main) {
  const need = (name: string): string => {
    const value = process.env[name];
    if (value) return value;
    console.error(`needs ${name}`);
    process.exit(1);
  };
  const bucket = createBackupBucket({
    endpoint: need("BACKUP_S3_ENDPOINT"),
    bucket: need("BACKUP_S3_BUCKET"),
    accessKeyId: need("BACKUP_S3_ACCESS_KEY_ID"),
    secretAccessKey: need("BACKUP_S3_SECRET_ACCESS_KEY"),
    region: process.env.BACKUP_S3_REGION || "auto",
  });
  const at = process.argv.indexOf("--restore");
  if (at > 0) console.log(`Restored ${await restore({ url: need("RESTORE_DATABASE_URL"), bucket, name: process.argv[at + 1] ?? "latest" })}.`);
  else console.log(`Stored ${await backUp({ url: need("BACKUP_DATABASE_URL"), checkUrl: need("CHECK_DATABASE_URL"), bucket, now: new Date() })}, after a test restore.`);
}
