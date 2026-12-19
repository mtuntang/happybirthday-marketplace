// A store-only .zip written as a stream, so a card of 24 clips never sits in memory whole.
// Each entry is followed by a data descriptor, because its CRC-32 is only known once its bytes have gone by.
import { crc32 } from "node:zlib";

export type ZipSource = { name: string; /** The file's bytes, or null when it cannot be read. */ open: () => Promise<AsyncIterable<Uint8Array> | null> };

const SIG = { local: 0x04034b50, descriptor: 0x08074b50, central: 0x02014b50, end: 0x06054b50 };
const FLAGS = 0x0808; // bit 3: CRC and sizes follow the data. Bit 11: names are UTF-8.
const VERSION = 20;
const DOS_DATE = (1 << 5) | 1; // 1980-01-01. A recipient's files carry no timestamp worth keeping.
const MAX = 0xffffffff;

const u16 = (n: number) => [n & 255, (n >> 8) & 255];
const u32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const bytes = (...parts: (number[] | Uint8Array)[]) => Uint8Array.from(parts.flatMap((p) => [...p]));

type Done = { name: Uint8Array; crc: number; size: number; offset: number };

/** Zip `sources` in order. An entry that cannot be read, or fails halfway, errors the stream, so a truncated zip never looks whole. */
export function zipStream(sources: readonly ZipSource[]): ReadableStream<Uint8Array> {
  const parts = entries(sources);
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await parts.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel() {
      await parts.return(undefined); // the client went away: stop reading the bucket
    },
  });
}

async function* entries(sources: readonly ZipSource[]): AsyncGenerator<Uint8Array> {
  const encoder = new TextEncoder();
  const done: Done[] = [];
  let offset = 0;
  const emit = (chunk: Uint8Array) => {
    offset += chunk.length;
    return chunk;
  };

  for (const source of sources) {
    const body = await source.open();
    if (body === null) throw new Error(`cannot read ${source.name}`);
    const name = encoder.encode(source.name);
    const start = offset;
    yield emit(bytes(u32(SIG.local), u16(VERSION), u16(FLAGS), u16(0), u16(0), u16(DOS_DATE), u32(0), u32(0), u32(0), u16(name.length), u16(0), name));
    let crc = 0;
    let size = 0;
    for await (const chunk of body) {
      crc = crc32(chunk, crc);
      size += chunk.length;
      yield emit(chunk);
    }
    if (size > MAX || offset > MAX) throw new Error("zip too large for the 32-bit format");
    yield emit(bytes(u32(SIG.descriptor), u32(crc), u32(size), u32(size)));
    done.push({ name, crc, size, offset: start });
  }

  const centralStart = offset;
  for (const e of done) {
    yield emit(bytes(u32(SIG.central), u16(VERSION), u16(VERSION), u16(FLAGS), u16(0), u16(0), u16(DOS_DATE), u32(e.crc), u32(e.size), u32(e.size), u16(e.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(e.offset), e.name));
  }
  yield bytes(u32(SIG.end), u16(0), u16(0), u16(done.length), u16(done.length), u32(offset - centralStart), u32(centralStart), u16(0));
}
