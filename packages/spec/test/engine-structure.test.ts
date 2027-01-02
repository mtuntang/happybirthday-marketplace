// Core engine files must not mention a pack's id or content. When one does, a
// new pack either cannot replace it or ships with leftovers of the old one.
// What a pack owns goes in js/packs/<kind>/<id>.js.
//
// `sprites.js` and `font.js` are out of scope on purpose. They are the shared base art (the palette, the shared
// sprites and the 3x5 pixel font) that every pack draws with, so they are not pack content and may name the art
// they hold. They have no pack words today. Everything else in the core, `style.css` included, is scanned.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const PLAY = join(import.meta.dir, "../../../apps/web/public/play");
// relative to PLAY: the engine scripts, the page they run in and its stylesheet
const CORE = ["index.html", "style.css", ...["party", "lock", "print", "same", "gif", "ui", "audio", "boot", "packs"].map((n) => `js/${n}.js`)];

/**
 * Case-insensitive, so "Birthday" and "BIRTHDAY" both count. `pup`, `cat`, `bunny`,
 * `sea` and `palm` match whole words only, because "popup", "locate", "search" and
 * "palmistry" are plain vocabulary. Comments count.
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
  ["anniversary", /anniversary/i],
  ["bunny", /\bbunn(y|ies)\b/i],
  ["carrot", /carrot/i],
  ["beach", /beach/i],
  ["sea", /\bseas?\b/i],
  ["palm", /\bpalms?\b/i],
  ["biplane", /biplane/i],
  ["valentine", /valentine/i],
  ["cupid", /cupid/i],
  ["rooftop", /roof-?top/i],
  ["raccoon", /raccoon|racoon/i],
  ["ferris", /ferris/i],
  ["alien", /\baliens?\b/i],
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
