import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { KINDS, activePacks } from "../app/design/draft";

const THUMBS = join(import.meta.dir, "../public/thumbs");

test("every active pack has a thumbnail", () => {
  const missing = KINDS.flatMap((kind) => activePacks(kind).map((p) => `${kind}-${p.id}.png`)).filter((f) => !existsSync(join(THUMBS, f)));
  expect(missing, "run `bun run thumbs` and commit the result").toEqual([]);
});
