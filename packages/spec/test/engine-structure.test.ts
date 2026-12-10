// Core engine files must not mention a pack's id or content. When one does, a
// new pack either cannot replace it or ships with leftovers of the old one.
// What a pack owns goes in js/packs/<kind>/<id>.js.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const JS = join(import.meta.dir, "../../../apps/web/public/play/js");
const CORE = ["party.js", "lock.js", "ui.js", "audio.js", "boot.js", "packs.js"];

/**
 * Case-insensitive, so "Birthday" and "BIRTHDAY" both count. `pup` matches whole
 * words only, because "popup" is plain engine vocabulary. Comments count.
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
];

describe("core engine files stay free of pack content", () => {
  for (const file of CORE) {
    test(file, () => {
      const hits = readFileSync(join(JS, file), "utf8")
        .split("\n")
        .flatMap((line, i) => FORBIDDEN.filter(([, re]) => re.test(line)).map(([word]) => `${file}:${i + 1} mentions "${word}": ${line.trim()}`));
      expect(hits).toEqual([]);
    });
  }
});
