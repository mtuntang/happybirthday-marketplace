import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  assetPath,
  assetPolicy,
  cardPrefix,
  checkUpload,
  isCardPrefix,
  newAssetKey,
  parseAssetKey,
  parseAssetPath,
  parseCardSpec,
} from "../src";

const CARD = "e73dd888-75f6-4908-924e-168d9bd420ba";
const FILE = "c4fbef63-865c-4fae-9809-4fdf5f20b65c";
const KEY = `cards/${CARD}/${FILE}.png`;
const MB = 1024 * 1024;

describe("AssetKey", () => {
  test("parses a well-formed key for every extension", () => {
    for (const ext of ["jpg", "png", "gif", "webp"]) {
      const key = `cards/${CARD}/${FILE}.${ext}`;
      expect(parseAssetKey(key) as string | null).toBe(key);
    }
  });

  test("rejects hostile or malformed input", () => {
    const bad: unknown[] = [
      `../cards/${CARD}/${FILE}.png`,
      `cards/${CARD}/../${FILE}.png`,
      `cards/${CARD}%2F${FILE}.png`,
      `cards%2F${CARD}/${FILE}.png`,
      `cards/${CARD}/${FILE}.PNG`, // upper-case ext
      `cards/${CARD}/${FILE.toUpperCase()}.png`, // upper-case uuid, so one object has one key
      `cards/${CARD}/.png`, // missing uuid
      `cards/${CARD}/not-a-uuid.png`,
      `cards/${CARD}/${FILE.replace("-4", "-1")}.png`, // not v4
      `cards//x.png`,
      `cards/x/${FILE}.png`, // card id is not a uuid
      `cards/${CARD}/${FILE}.svg`,
      `cards/${CARD}/${FILE}.png.exe`,
      `cards/${CARD}/${FILE}.png\n`,
      `cards/${CARD}/${FILE}.png?x=1`,
      ` ${KEY}`,
      `/${KEY}`,
      `other/${CARD}/${FILE}.png`,
      "",
      null,
      undefined,
      42,
      { toString: () => KEY },
    ];
    for (const input of bad) expect(parseAssetKey(input)).toBeNull();
  });

  test("newAssetKey makes a parseable key for the card, with the ext for the type", () => {
    const types = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp" } as const;
    for (const [type, ext] of Object.entries(types)) {
      const key = newAssetKey(CARD, type);
      expect(parseAssetKey(key)).toBe(key);
      expect(key.startsWith(`cards/${CARD}/`)).toBe(true);
      expect(key.endsWith(`.${ext}`)).toBe(true);
    }
  });

  test("newAssetKey never repeats", () => {
    const keys = new Set(Array.from({ length: 200 }, () => newAssetKey(CARD, "image/png")));
    expect(keys.size).toBe(200);
  });

  test("newAssetKey refuses a bad card id or a type outside the policy", () => {
    expect(() => newAssetKey("../x", "image/png")).toThrow();
    expect(() => newAssetKey(CARD.toUpperCase(), "image/png")).toThrow();
    expect(() => newAssetKey(`${CARD}/`, "image/png")).toThrow();
    expect(() => newAssetKey(CARD, "image/svg+xml")).toThrow();
    expect(() => newAssetKey(CARD, "toString")).toThrow(); // not an inherited property
  });

  test("assetPath and parseAssetPath round-trip", () => {
    const key = parseAssetKey(KEY)!;
    expect(assetPath(key)).toBe(`/assets/${KEY}`);
    expect(parseAssetPath(assetPath(key))).toBe(key);
  });

  test("cardPrefix is the only prefix isCardPrefix accepts", () => {
    expect(cardPrefix(CARD)).toBe(`cards/${CARD}/`);
    expect(isCardPrefix(cardPrefix(CARD))).toBe(true);
    for (const p of ["", "cards/", "cards", `cards/${CARD}`, `cards/${CARD}/x/`, "/", `cards/${CARD}//`, `../cards/${CARD}/`])
      expect(isCardPrefix(p)).toBe(false);
    expect(() => cardPrefix("")).toThrow();
  });
});

describe("checkUpload", () => {
  const ok = (over: Partial<Parameters<typeof checkUpload>[0]> = {}) =>
    checkUpload({ contentType: "image/png", bytes: 1000, currentCount: 0, ...over });

  test("allows the four image types and returns the ext", () => {
    expect(ok({ contentType: "image/jpeg" })).toEqual({ ok: true, ext: "jpg" });
    expect(ok({ contentType: "image/png" })).toEqual({ ok: true, ext: "png" });
    expect(ok({ contentType: "image/gif" })).toEqual({ ok: true, ext: "gif" });
    expect(ok({ contentType: "image/webp" })).toEqual({ ok: true, ext: "webp" });
  });

  test("exactly 5 MB passes and 5 MB + 1 fails", () => {
    expect(assetPolicy.maxBytes).toBe(5 * MB);
    expect(ok({ bytes: 5 * MB })).toEqual({ ok: true, ext: "png" });
    expect(ok({ bytes: 5 * MB + 1 })).toEqual({ ok: false, reason: "too-large" });
  });

  test("an empty or nonsense size fails", () => {
    expect(ok({ bytes: 0 })).toEqual({ ok: false, reason: "empty" });
    for (const bytes of [-1, 1.5, NaN, Infinity]) expect(ok({ bytes })).toEqual({ ok: false, reason: "size" });
  });

  test("the 24th item passes and the 25th fails", () => {
    expect(ok({ currentCount: 23 })).toEqual({ ok: true, ext: "png" });
    expect(ok({ currentCount: 24 })).toEqual({ ok: false, reason: "too-many" });
  });

  test("SVG and every other type fail", () => {
    for (const contentType of ["image/svg+xml", "text/html", "application/octet-stream", "image/avif", "image/PNG", "image/png; charset=binary", " image/png", "", "toString", "__proto__"])
      expect(ok({ contentType })).toEqual({ ok: false, reason: "type" });
  });
});

describe("collage src in the schema", () => {
  const base = JSON.parse(readFileSync(join(import.meta.dir, "../../../apps/web/public/play/fixtures/site.json"), "utf8"));
  const withSrc = (src: string) => ({ ...base, reward: { kind: "collage", items: [{ src, alt: "x" }] } });

  test("accepts our own asset path", () => {
    expect(parseCardSpec(withSrc(`/assets/${KEY}`)).reward.kind).toBe("collage");
  });

  test("rejects everything else", () => {
    const bad = [
      "data:image/png;base64,AAAA",
      "https://evil.example/x.png",
      "http://example.com/x.png",
      "javascript:alert(1)",
      "//evil.example/x.png",
      "/assets/../x",
      `/assets/../assets/${KEY}`,
      "/assets/cards/a/not-a-uuid.png",
      `/assets/cards/${CARD}/${FILE}.svg`,
      `/assets/cards/${CARD}/${FILE}.PNG`,
      `/assets/cards/${CARD}%2F${FILE}.png`,
      `/assets/cards/${CARD}/${FILE}.png?x=https://evil`,
      `/assets/${KEY}/..`,
      `//evil/assets/${KEY}`,
      `https://evil.example/assets/${KEY}`,
      `assets/${KEY}`,
      KEY,
      `/assets/${KEY}\n`,
      `/ASSETS/${KEY}`,
      "fixtures/collage/placeholder-a.png",
      "",
      "/assets/",
    ];
    for (const src of bad) expect(() => parseCardSpec(withSrc(src))).toThrow();
  });

  test("a card holds at most the policy's item count", () => {
    const items = (n: number) => Array.from({ length: n }, () => ({ src: `/assets/${KEY}`, alt: "x" }));
    const spec = (n: number) => ({ ...base, reward: { kind: "collage", items: items(n) } });
    expect(parseCardSpec(spec(assetPolicy.maxItemsPerCard)).reward.kind).toBe("collage");
    expect(() => parseCardSpec(spec(assetPolicy.maxItemsPerCard + 1))).toThrow();
  });
});
