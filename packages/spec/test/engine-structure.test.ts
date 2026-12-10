// Core engine files must not mention a pack's id or content. When one does, a
// new pack either cannot replace it or ships with leftovers of the old one.
// What a pack owns goes in js/packs/<kind>/<id>.js.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const PLAY = join(import.meta.dir, "../../../apps/web/public/play");
// relative to PLAY: the engine scripts and the page they run in
const CORE = ["index.html", ...["party", "lock", "ui", "audio", "boot", "packs"].map((n) => `js/${n}.js`)];

/**
 * Case-insensitive, so "Birthday" and "BIRTHDAY" both count. `pup` and `cat`
 * match whole words only, because "popup" and "locate" are plain engine
 * vocabulary. Comments count.
 */
const FORBIDDEN: [string, RegExp][] = [
  ["birthday", /birthday/i],
  ["pup", /\bpups?\b/i],
  ["meadow", /meadow/i],
  ["woof", /woof/i],
  ["cake", /cake/i],
  ["f14", /f-?14/i],
  ["bone", /\bbones?\b/i],
  ["crown", /crown/i],
  ["tomcat", /tomcat/i],
  ["dog", /\bdogs?\b/i],
  ["cat", /\bcats?\b/i],
  ["meow", /meow/i],
  ["christmas", /christmas/i],
  ["santa", /santa/i],
  ["sleigh", /sleigh/i],
  ["snow", /snow/i],
  ["moon", /moon/i],
];

describe("core engine files stay free of pack content", () => {
  for (const file of CORE) {
    test(file, () => {
      const hits = readFileSync(join(PLAY, file), "utf8")
        .split("\n")
        .flatMap((line, i) => FORBIDDEN.filter(([, re]) => re.test(line)).map(([word]) => `${file}:${i + 1} mentions "${word}": ${line.trim()}`));
      expect(hits).toEqual([]);
    });
  }
});
