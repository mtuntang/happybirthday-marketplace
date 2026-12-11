import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { KINDS, activePacks } from "../app/design/draft";

const THUMBS = join(import.meta.dir, "../public/thumbs");
const file = (kind: string, id: string) => join(THUMBS, `${kind}-${id}.png`);

test("every active pack has a thumbnail", () => {
  const missing = KINDS.flatMap((kind) => activePacks(kind).map((p) => `${kind}-${p.id}.png`)).filter((f) => !existsSync(join(THUMBS, f)));
  expect(missing, "run `bun run thumbs` and commit the result").toEqual([]);
});

test("the thumbnails of one kind all differ, so each shows its own pack", () => {
  for (const kind of KINDS) {
    const byHash = new Map<string, string[]>();
    for (const { id } of activePacks(kind)) {
      const h = createHash("sha256").update(readFileSync(file(kind, id))).digest("hex");
      byHash.set(h, [...(byHash.get(h) ?? []), id]);
    }
    const twins = [...byHash.values()].filter((ids) => ids.length > 1);
    expect(twins, `${kind} thumbnails that are byte-identical`).toEqual([]);
  }
});

test("every thumbnail is a 384x216 PNG, the size PackPicker reserves", () => {
  const odd: string[] = [];
  for (const kind of KINDS)
    for (const { id } of activePacks(kind)) {
      const png = readFileSync(file(kind, id));
      const ok = png.subarray(1, 4).toString() === "PNG" && png.readUInt32BE(16) === 384 && png.readUInt32BE(20) === 216;
      if (!ok) odd.push(`${kind}-${id}.png`);
    }
  expect(odd, "run `bun run thumbs`").toEqual([]);
});
