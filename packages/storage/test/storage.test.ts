import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { cardPrefix, newAssetKey, type AssetKey } from "@hbm/spec";
import { createStorage, storageConfigFromEnv, type StorageConfig } from "../src";
import { ensureBucket } from "./bucket";

// Needs a running S3-compatible server: `bun run storage:up` starts MinIO. The defaults are its dev-only credentials.
const config: StorageConfig = {
  endpoint: process.env.S3_ENDPOINT ?? "http://localhost:9000",
  region: process.env.S3_REGION ?? "us-east-1",
  bucket: process.env.S3_BUCKET ?? "hbm-assets",
  accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "hbmdev",
  secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "hbmdev-not-a-secret",
};
const storage = createStorage(config);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const bytes = (n: number) => new Uint8Array(n).fill(7);
const put = (url: string, body: Uint8Array, contentType: string) =>
  fetch(url, { method: "PUT", body, headers: { "content-type": contentType } });

const cards: string[] = [];
const newCard = () => {
  const id = crypto.randomUUID();
  cards.push(id);
  return id;
};

beforeAll(async () => {
  await ensureBucket(config);
});

afterAll(async () => {
  for (const id of cards) await storage.deleteAssets(cardPrefix(id));
});

describe("presigned read", () => {
  test("serves the object, and with downloadAs asks the browser to save it under that name", async () => {
    const key = newAssetKey(newCard(), "video/mp4");
    expect((await put(await storage.presignUpload(key, { contentType: "video/mp4", contentLength: 64 }), bytes(64), "video/mp4")).status).toBe(200);

    const plain = await fetch(await storage.presignRead(key));
    expect(plain.status).toBe(200);
    expect(plain.headers.get("content-type")).toBe("video/mp4");
    expect(plain.headers.get("content-disposition")).toBeNull();

    const saved = await fetch(await storage.presignRead(key, { downloadAs: 'maya-02".mp4' }));
    expect(saved.status).toBe(200);
    expect(saved.headers.get("content-disposition")).toBe('attachment; filename="maya-02_.mp4"');
    expect((await saved.arrayBuffer()).byteLength).toBe(64);
  });
});

describe("presigned upload", () => {
  test("the right type and length succeeds, and headAsset sees it", async () => {
    const key = newAssetKey(newCard(), "image/png");
    const url = await storage.presignUpload(key, { contentType: "image/png", contentLength: 1234 });
    const res = await put(url, bytes(1234), "image/png");
    expect(res.status).toBe(200);
    expect(await storage.headAsset(key)).toEqual({ bytes: 1234, contentType: "image/png" });
  });

  test("the URL expires in 10 minutes", async () => {
    const key = newAssetKey(newCard(), "image/png");
    const url = new URL(await storage.presignUpload(key, { contentType: "image/png", contentLength: 1 }));
    expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
  });

  test("a different Content-Type is refused and stores nothing", async () => {
    const key = newAssetKey(newCard(), "image/png");
    const url = await storage.presignUpload(key, { contentType: "image/png", contentLength: 50 });
    const res = await put(url, bytes(50), "image/gif");
    expect(res.status).toBe(403);
    expect(await storage.headAsset(key)).toBeNull();
  });

  test("a different length is refused and stores nothing", async () => {
    const key = newAssetKey(newCard(), "image/png");
    const url = await storage.presignUpload(key, { contentType: "image/png", contentLength: 50 });
    for (const n of [51, 49, 5 * 1024 * 1024]) {
      const res = await put(url, bytes(n), "image/png");
      expect(res.status).toBe(403);
    }
    expect(await storage.headAsset(key)).toBeNull();
  });

  test("an expired URL is refused", async () => {
    const key = newAssetKey(newCard(), "image/png");
    const url = await storage.presignUpload(key, { contentType: "image/png", contentLength: 10, expiresIn: 1 });
    await sleep(2100);
    const res = await put(url, bytes(10), "image/png");
    expect(res.status).toBe(403);
    expect(await storage.headAsset(key)).toBeNull();
  });

  test("a URL for one key cannot write another", async () => {
    const card = newCard();
    const key = newAssetKey(card, "image/png");
    const other = newAssetKey(card, "image/png");
    const url = (await storage.presignUpload(key, { contentType: "image/png", contentLength: 5 })).replace(key, other);
    expect((await put(url, bytes(5), "image/png")).status).toBe(403);
    expect(await storage.headAsset(other)).toBeNull();
  });
});

describe("private reads", () => {
  test("an unsigned GET is refused, even for an object that exists", async () => {
    const key = newAssetKey(newCard(), "image/gif");
    await put(await storage.presignUpload(key, { contentType: "image/gif", contentLength: 8 }), bytes(8), "image/gif");
    expect(await storage.headAsset(key)).not.toBeNull();
    const res = await fetch(`${config.endpoint}/${config.bucket}/${key}`);
    expect(res.status).toBe(403);
  });

  test("presignRead returns the bytes, and lasts 5 minutes", async () => {
    const key = newAssetKey(newCard(), "image/webp");
    await put(await storage.presignUpload(key, { contentType: "image/webp", contentLength: 8 }), bytes(8), "image/webp");
    const url = await storage.presignRead(key);
    expect(new URL(url).searchParams.get("X-Amz-Expires")).toBe("300");
    const res = await fetch(url);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes(8));
  });

  test("an expired read URL is refused", async () => {
    const key = newAssetKey(newCard(), "image/png");
    await put(await storage.presignUpload(key, { contentType: "image/png", contentLength: 8 }), bytes(8), "image/png");
    const url = await storage.presignRead(key, { expiresIn: 1 });
    await sleep(2100);
    expect((await fetch(url)).status).toBe(403);
  });
});

describe("headAsset and deleteAssets", () => {
  test("headAsset is null for a key that was never written", async () => {
    expect(await storage.headAsset(newAssetKey(newCard(), "image/png"))).toBeNull();
  });

  test("deleteAssets removes one card's prefix and leaves other cards alone", async () => {
    const [a, b] = [newCard(), newCard()];
    const mine = [newAssetKey(a, "image/png"), newAssetKey(a, "image/jpeg"), newAssetKey(a, "image/gif")];
    const theirs = newAssetKey(b, "image/png");
    for (const key of [...mine, theirs]) {
      const type = key.endsWith("png") ? "image/png" : key.endsWith("jpg") ? "image/jpeg" : "image/gif";
      expect((await put(await storage.presignUpload(key, { contentType: type, contentLength: 3 }), bytes(3), type)).status).toBe(200);
    }
    expect(await storage.deleteAssets(cardPrefix(a))).toBe(3);
    for (const key of mine) expect(await storage.headAsset(key)).toBeNull();
    expect(await storage.headAsset(theirs)).not.toBeNull();
    expect(await storage.deleteAssets(cardPrefix(a))).toBe(0); // a rerun is a no-op
  });

  test("deleteAsset removes one object, leaves its siblings, and is idempotent", async () => {
    const card = newCard();
    const [gone, kept] = [newAssetKey(card, "image/png"), newAssetKey(card, "image/png")];
    for (const key of [gone, kept]) await put(await storage.presignUpload(key, { contentType: "image/png", contentLength: 3 }), bytes(3), "image/png");
    await storage.deleteAsset(gone);
    expect(await storage.headAsset(gone)).toBeNull();
    expect(await storage.headAsset(kept)).not.toBeNull();
    await storage.deleteAsset(gone); // already gone: no error
  });

  test("deleteAsset refuses anything that is not an exact asset key", async () => {
    for (const bad of ["", "cards/", `cards/${crypto.randomUUID()}/`, "cards/x/y.png", `cards/${crypto.randomUUID()}/${crypto.randomUUID()}.PNG`]) {
      await expect(storage.deleteAsset(bad as AssetKey)).rejects.toThrow();
    }
  });

  test("deleteAssets refuses a prefix wider than one card", async () => {
    for (const p of ["", "cards/", "cards", "/", "cards/x/"]) await expect(storage.deleteAssets(p)).rejects.toThrow();
  });

  test("listCardFolders names each card's folder once, with the time of its newest file", async () => {
    const [a, b] = [newCard(), newCard()];
    const keys = [newAssetKey(a, "image/png"), newAssetKey(a, "image/png"), newAssetKey(b, "image/png")];
    const before = Date.now() - 5000;
    for (const key of keys) expect((await put(await storage.presignUpload(key, { contentType: "image/png", contentLength: 3 }), bytes(3), "image/png")).status).toBe(200);
    const folders = (await storage.listCardFolders()).filter((f) => [a as string, b as string].includes(f.prefix.split("/")[1]!));
    expect(folders.map((f) => f.prefix).sort()).toEqual([cardPrefix(a), cardPrefix(b)].sort());
    for (const f of folders) {
      expect(f.newest.getTime()).toBeGreaterThanOrEqual(before);
      expect(f.newest.getTime()).toBeLessThanOrEqual(Date.now() + 5000);
    }
  });
});

describe("storageConfigFromEnv", () => {
  const full = {
    S3_ENDPOINT: "http://x",
    S3_REGION: "auto",
    S3_BUCKET: "b",
    S3_ACCESS_KEY_ID: "id",
    S3_SECRET_ACCESS_KEY: "secret",
  };
  test("reads the five variables", () => {
    expect(storageConfigFromEnv(full)).toEqual({ endpoint: "http://x", region: "auto", bucket: "b", accessKeyId: "id", secretAccessKey: "secret" });
  });
  test("names every missing variable", () => {
    expect(() => storageConfigFromEnv({ S3_BUCKET: "b" })).toThrow(/S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY/);
  });
});
