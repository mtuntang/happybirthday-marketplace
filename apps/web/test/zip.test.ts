import { describe, expect, test } from "bun:test";
import { crc32 } from "node:zlib";
import { zipStream, type ZipSource } from "../lib/zip";

async function collect(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const parts: Uint8Array[] = [];
  for await (const chunk of stream) parts.push(chunk);
  return Buffer.concat(parts);
}

/** Read a zip the way `unzip` does: from the end-of-central-directory record, through the central directory to each entry's data. */
function readZip(zip: Buffer) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  expect(end).toBeGreaterThanOrEqual(0);
  const count = zip.readUInt16LE(end + 10);
  expect(zip.readUInt16LE(end + 8)).toBe(count);
  let at = zip.readUInt32LE(end + 16);
  const out: { name: string; data: Buffer; crc: number }[] = [];
  for (let i = 0; i < count; i++) {
    expect(zip.readUInt32LE(at)).toBe(0x02014b50);
    expect(zip.readUInt16LE(at + 10)).toBe(0); // stored
    const crc = zip.readUInt32LE(at + 16);
    const size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const offset = zip.readUInt32LE(at + 42);
    const name = zip.subarray(at + 46, at + 46 + nameLength).toString();
    expect(zip.readUInt32LE(offset)).toBe(0x04034b50);
    const start = offset + 30 + zip.readUInt16LE(offset + 26) + zip.readUInt16LE(offset + 28);
    const data = zip.subarray(start, start + size);
    // The data descriptor right after the data repeats the CRC and the size.
    expect(zip.readUInt32LE(start + size)).toBe(0x08074b50);
    expect(zip.readUInt32LE(start + size + 4)).toBe(crc);
    expect(zip.readUInt32LE(start + size + 8)).toBe(size);
    out.push({ name, data, crc });
    at += 46 + nameLength;
  }
  return out;
}

const chunks = (...parts: string[]): ZipSource["open"] => async () =>
  (async function* () {
    for (const p of parts) yield Buffer.from(p);
  })();

describe("zipStream", () => {
  test("writes every entry, in order, with the right bytes and CRC, however the bytes are chunked", async () => {
    const zip = await collect(zipStream([
      { name: "01.jpg", open: chunks("hello ", "world") },
      { name: "02.mp4", open: chunks("x".repeat(100_000)) },
      { name: "03.png", open: chunks("é") },
    ]));
    const entries = readZip(zip);
    expect(entries.map((e) => e.name)).toEqual(["01.jpg", "02.mp4", "03.png"]);
    expect(entries.map((e) => e.data.toString())).toEqual(["hello world", "x".repeat(100_000), "é"]);
    for (const e of entries) expect(e.crc).toBe(crc32(e.data));
  });

  test("an empty list is a valid, empty zip", async () => {
    const entries = readZip(await collect(zipStream([])));
    expect(entries).toEqual([]);
  });

  test("an entry that cannot be read errors the stream, so a half zip never looks whole", async () => {
    const stream = zipStream([{ name: "01.jpg", open: chunks("ok") }, { name: "02.jpg", open: async () => null }]);
    await expect(collect(stream)).rejects.toThrow("02.jpg");
  });

  test("it reads the sources one at a time and only as fast as the reader takes them", async () => {
    let opened = 0;
    const source = (): ZipSource => ({ name: `${opened}.bin`, open: async () => (opened++, (async function* () { yield Buffer.from("a"); })()) });
    const reader = zipStream([source(), source(), source()]).getReader();
    await reader.read(); // the first header
    expect(opened).toBe(1);
    await reader.cancel();
    expect(opened).toBe(1);
  });
});
