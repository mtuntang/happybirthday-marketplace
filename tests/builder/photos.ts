// Helpers for the photo specs: image files made on the spot, the bucket, and uploads over the API.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PNG } from "pngjs";
import { parseAssetPath, type AssetKey } from "../../packages/spec/src";
import { createStorage, storageConfigFromEnv } from "../../packages/storage/src";
import type { APIRequestContext, Page } from "@playwright/test";
import { specFor } from "./accounts";
import { expect } from "./helpers";

/** A solid-colour PNG. */
export function makePng(width = 48, height = 32, rgb: [number, number, number] = [240, 120, 160]): Buffer {
  const png = new PNG({ width, height });
  for (let i = 0; i < width * height; i++) png.data.set([...rgb, 255], i * 4);
  return PNG.sync.write(png);
}

/** A JPEG, drawn and encoded by the browser. Big on purpose, so the builder has something to shrink. */
export async function makeJpeg(page: Page, width = 2400, height = 1200): Promise<Buffer> {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement("canvas");
      canvas.width = w!;
      canvas.height = h!;
      const ctx = canvas.getContext("2d")!;
      const gradient = ctx.createLinearGradient(0, 0, w!, h!);
      gradient.addColorStop(0, "#f290b8");
      gradient.addColorStop(1, "#6aa8ff");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w!, h!);
      return canvas.toDataURL("image/jpeg", 0.92).split(",")[1]!;
    },
    [width, height],
  );
  return Buffer.from(base64, "base64");
}

/**
 * An animated GIF, two 8x8 frames of different colours that loop forever. The pixel data is "uncompressed" LZW:
 * a clear code before every pixel keeps the code width at 3 bits, which makes the encoder a few lines.
 */
export function makeGif(): Buffer {
  const SIZE = 8;
  const palette = [[255, 255, 255], [240, 120, 160], [100, 170, 255], [255, 230, 120]];
  const le16 = (n: number) => [n & 255, n >> 8];

  const lzw = (pixels: number[]): number[] => {
    const CLEAR = 4;
    const EOI = 5;
    const bits: number[] = [];
    const put = (code: number) => {
      for (let b = 0; b < 3; b++) bits.push((code >> b) & 1); // least significant bit first
    };
    for (const pixel of pixels) {
      put(CLEAR);
      put(pixel);
    }
    put(EOI);
    const bytes: number[] = [];
    for (let i = 0; i < bits.length; i += 8) bytes.push(bits.slice(i, i + 8).reduce((byte, bit, j) => byte | (bit << j), 0));
    const blocks: number[] = [];
    for (let i = 0; i < bytes.length; i += 255) blocks.push(Math.min(255, bytes.length - i), ...bytes.slice(i, i + 255));
    return [2, ...blocks, 0]; // minimum code size 2, then the data sub-blocks, then the terminator
  };

  const frame = (colour: number) => [0x21, 0xf9, 4, 0, ...le16(40), 0, 0, 0x2c, ...le16(0), ...le16(0), ...le16(SIZE), ...le16(SIZE), 0, ...lzw(Array(SIZE * SIZE).fill(colour))];
  return Buffer.from([
    ...Buffer.from("GIF89a"),
    ...le16(SIZE), ...le16(SIZE), 0x81, 0, 0,
    ...palette.flat(),
    0x21, 0xff, 11, ...Buffer.from("NETSCAPE2.0"), 3, 1, 0, 0, 0, // loop forever
    ...frame(1),
    ...frame(2),
    0x3b,
  ]);
}

/** How many frames a GIF made by `makeGif` has: one graphic control extension each. An animated one has more than one. */
export const gifFrames = (gif: Buffer): number => gif.toString("latin1").split("\x21\xf9\x04").length - 1;

/**
 * A real clip, small enough to commit. Playwright's Chromium has no H.264 decoder on every machine, so the fixtures are VP8 in WebM.
 * They came from ffmpeg's `testsrc` (`clip-3s.webm` is 160x120 at 10 fps, the others 64x48 at 5 fps, `-c:v libvpx -an`).
 * The two `-sound.mp4` files are H.264 with an AAC tone, like a phone's video, so a test that uses one skips where H.264 is missing.
 */
export const clipFile = (name: "clip-3s.webm" | "clip-12s.webm" | "clip-20s.webm" | "clip-70s.webm" | "clip-20s-sound.mp4" | "clip-3s-sound.mp4"): Buffer => readFileSync(resolve("tests/builder/fixtures", name));

/** Make the page behave like a browser with no WebCodecs encoder (Firefox before 130, an insecure origin): a clip cannot be cut there. Call it before the page loads. */
export const withoutEncoder = (page: Page) => page.addInitScript(() => delete (window as unknown as { VideoEncoder?: unknown }).VideoEncoder);

/**
 * Make videos behave as on an iPhone with iOS 17.4 (https://bugs.webkit.org/show_bug.cgi?id=270772): a picked file reports its
 * length and size, but `loadeddata` does not come until the video plays. Call it before the page loads.
 */
export const holdDataUntilPlay = (page: Page) =>
  page.addInitScript(() => {
    const listen = EventTarget.prototype.addEventListener;
    const played = new WeakSet<EventTarget>();
    const create = document.createElement.bind(document);
    document.createElement = ((tag: string, options?: ElementCreationOptions) => {
      const el = create(tag, options);
      if (tag.toLowerCase() === "video") {
        listen.call(el, "play", () => void played.add(el));
        listen.call(el, "loadeddata", (e) => void (played.has(el) || e.stopImmediatePropagation()));
      }
      return el;
    }) as typeof document.createElement;
  });

/** The entries of a zip, read from its central directory the way `unzip` does, with the bytes of each. */
export function zipEntries(zip: Buffer): { name: string; data: Buffer; crc: number }[] {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  expect(end).toBeGreaterThanOrEqual(0);
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const out: { name: string; data: Buffer; crc: number }[] = [];
  for (let i = 0; i < count; i++) {
    const nameLength = zip.readUInt16LE(at + 28);
    const size = zip.readUInt32LE(at + 24);
    const offset = zip.readUInt32LE(at + 42);
    const start = offset + 30 + zip.readUInt16LE(offset + 26) + zip.readUInt16LE(offset + 28);
    out.push({ name: zip.subarray(at + 46, at + 46 + nameLength).toString(), data: zip.subarray(start, start + size), crc: zip.readUInt32LE(at + 16) });
    at += 46 + nameLength;
  }
  return out;
}

// ---------------------------------------------------------------- the bucket

if (!process.env.S3_ENDPOINT) {
  try {
    process.loadEnvFile(".env"); // a developer's machine keeps these in .env, and CI sets them in the job
  } catch {
    // no .env: storageConfigFromEnv names what is missing
  }
}
export const bucket = createStorage(storageConfigFromEnv());

export function keyOf(src: string): AssetKey {
  const key = parseAssetPath(src);
  if (key === null) throw new Error(`not an asset path: ${src}`);
  return key;
}
export const headOf = (src: string) => bucket.headAsset(keyOf(src));

// ---------------------------------------------------------------- uploads over the API

const originOf = (baseURL: string | undefined) => new URL(baseURL ?? "http://127.0.0.1").origin;
const jsonHeaders = (baseURL: string | undefined) => ({ origin: originOf(baseURL), "content-type": "application/json" });

/** Ask for an upload as the builder does. */
export const requestUpload = (request: APIRequestContext, baseURL: string | undefined, cardId: string, body: unknown) =>
  request.post(`/api/cards/${cardId}/assets`, { headers: jsonHeaders(baseURL), data: JSON.stringify(body) });

/** Ask for an upload and PUT the bytes to the bucket. Returns the `src` to put in a spec. */
export async function uploadFile(request: APIRequestContext, baseURL: string | undefined, cardId: string, bytes: Buffer, contentType: string): Promise<string> {
  const res = await requestUpload(request, baseURL, cardId, { contentType, bytes: bytes.length });
  expect(res.status()).toBe(200);
  const { src, uploadUrl } = (await res.json()) as { src: string; uploadUrl: string };
  const put = await fetch(uploadUrl, { method: "PUT", headers: { "content-type": contentType }, body: new Uint8Array(bytes) });
  expect(put.status).toBe(200);
  return src;
}

export const collageSpec = (name: string, srcs: string[]) => ({
  ...specFor(name),
  reward: { kind: "collage", items: srcs.map((src, i) => ({ src, alt: `Photo ${i + 1}` })) },
});

export const deleteAsset = (request: APIRequestContext, baseURL: string | undefined, cardId: string, src: string) =>
  request.delete(`/api/cards/${cardId}/assets/${keyOf(src).split("/")[2]}`, { headers: jsonHeaders(baseURL) });

/** GET without following the redirect, so the test sees the 302 or 404 itself. */
export const readAsset = (request: APIRequestContext, src: string) => request.get(src, { maxRedirects: 0 });
