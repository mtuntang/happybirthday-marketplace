// Emoji in the pixel font: the spec and the engine read a string the same way, the sheet matches its index,
// and the limits count width (a letter is 1, an emoji is 3).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CardSpec, EMOJI_WIDTH, fontSupports, fontTokens, fontWidth, hashAnswer, unsupportedParts } from "../src";
import { EMOJI_KEYS } from "../src/emoji-set";
import demo from "../../../apps/web/public/play/fixtures/demo.json" with { type: "json" };

const PLAY = join(import.meta.dir, "../../../apps/web/public/play");

/** font.js against a stub `window`, with the emoji index loaded the way boot.js loads it (or without). */
function engineFont(withSheet = true): any {
  const win: any = { HB: {} };
  new Function("window", readFileSync(join(PLAY, "js/emoji-index.js"), "utf8"))(win);
  if (withSheet) win.HB.emojiSheet = {}; // font.js reads the picture only when it draws
  else delete win.HB.emojiIndex;
  new Function("window", readFileSync(join(PLAY, "js/font.js"), "utf8"))(win);
  return win.HB;
}

const FACE = "😀";
const FAMILY = "👨‍👩‍👧";
const CANADA = "🇨🇦";
const KEYCAP = "5️⃣";
const THUMB_TONE = "👍🏽";
const HEART = "❤️";
const LEFT_OUT_FLAG = "🇲🇽"; // its source file is not marked public domain (apps/web/public/play/emoji/LICENSE.txt)

describe("the emoji sheet", () => {
  const keys = EMOJI_KEYS.split(" ");

  test("the spec's list is the engine's index, key for key", () => {
    expect(engineFont().emojiIndex.keys).toBe(EMOJI_KEYS);
    expect(new Set(keys).size).toBe(keys.length);
  });

  test("the sheet has a cell for every key, 11 px each, and is small", () => {
    const png = readFileSync(join(PLAY, "emoji/sheet.png"));
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    const { size, cols } = engineFont().emojiIndex;
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    expect(w).toBe(cols * size);
    expect(h).toBe(Math.ceil(keys.length / cols) * size);
    expect(png.length).toBeLessThan(200 * 1024);
  });

  test("a key has no U+FE0F and no skin tone, so a plain emoji and its toned look-alike share one picture", () => {
    for (const key of keys) {
      const cps = key.split("-").map((h) => parseInt(h, 16));
      expect(cps, key).not.toContain(0xfe0f);
      if (cps.length > 1) for (const cp of cps) expect(cp >= 0x1f3fb && cp <= 0x1f3ff, key).toBe(false);
    }
  });

  test("the common emoji are there: faces, the family, the Canadian flag, keycaps, hearts and a party", () => {
    for (const s of [FACE, FAMILY, CANADA, KEYCAP, HEART, "🎂", "🎉", "🎁", "🐶", "🌈", "👑", "🇺🇸", "🇬🇧", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "🏳️‍🌈"]) expect(fontSupports(s), s).toBe(true);
  });

  test("a flag whose source is not clearly free is left out, and says so to the buyer", () => {
    expect(fontSupports(LEFT_OUT_FLAG)).toBe(false);
    expect(unsupportedParts(`Leo ${LEFT_OUT_FLAG}`)).toEqual([LEFT_OUT_FLAG]);
  });
});

describe("one emoji as a person sees it is one picture", () => {
  const one = [FACE, FAMILY, CANADA, KEYCAP, THUMB_TONE, HEART, "🧑🏽‍🤝‍🧑🏻", "🏳️‍🌈", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "👍\uFE0F", "👁️‍🗨️"];
  for (const s of one) {
    test(JSON.stringify(s), () => {
      const engine = engineFont();
      expect(fontTokens(s)).toEqual([s]);
      expect(engine.font.tokens(s)).toEqual([s]);
      expect(fontWidth(s)).toBe(EMOJI_WIDTH);
      expect(engine.font.units(s)).toBe(EMOJI_WIDTH);
      expect(engine.font.measure(s)).toBe(11); // three letter spaces, 3 * 4 - 1
      expect(engine.font.extent(s)).toEqual({ up: 3, down: 3 });
      expect(engine.font.extent(s, 2)).toEqual({ up: 6, down: 6 });
    });
  }

  test("a skin tone falls back to the plain emoji", () => {
    const engine = engineFont();
    expect(engine.font.emojiCell(THUMB_TONE)).toBe(engine.font.emojiCell("👍"));
    expect(engine.font.emojiCell(THUMB_TONE)).toBeGreaterThanOrEqual(0);
  });

  test("\"♥\" stays the letter and \"♥\" with U+FE0F is the emoji; the plain heart text is not widened", () => {
    const engine = engineFont();
    expect(engine.font.units("♥")).toBe(1);
    expect(fontWidth("♥")).toBe(1);
    expect(engine.font.extent("I ♥ U")).toEqual({ up: 0, down: 0 });
    expect(fontWidth("♥\uFE0F")).toBe(3);
    expect(engine.font.units("♥\uFE0F")).toBe(3);
  });

  test("a string's width counts a letter as 1 and an emoji as 3, in the spec and in the engine", () => {
    const engine = engineFont();
    for (const [s, w] of [["Sam", 3], [`Sam ${FACE}`, 7], [`${FAMILY} Mia`, 7], [`Leo ${CANADA}`, 7], [`${FACE}${FACE}`, 6], ["José", 4]] as const) {
      expect(fontWidth(s), s).toBe(w);
      expect(engine.font.units(s), s).toBe(w);
      expect(engine.font.measure(s), s).toBe(w * 4 - 1);
    }
  });

  test("the spec and the engine give the same answer for every string here", () => {
    const engine = engineFont();
    const strings = [
      "Sam", "mia-rose", "I ♥ U", "Zoë", "Jose\u0301", `Sam ${FACE}`, `${FAMILY} Mia`, `Leo ${CANADA}`, `${FACE}${FACE}${FACE}`, "Ω", `Ω${FACE}`, "~", LEFT_OUT_FLAG,
      "©", "™", "❤", "☺", "5\u20E3", "🇨", "🏻", "\u200D", `${FACE}\u200D`, "a\uFE0F", "👋🏿", "🧑‍🎄", "𝄞", "日本",
    ];
    for (const s of strings) {
      expect(fontSupports(s), s).toBe(engine.font.supports(s));
      expect(fontWidth(s), s).toBe(engine.font.units(s));
      expect(fontTokens(s), s).toEqual(engine.font.tokens(s));
    }
  });

  test("with no sheet the engine draws no emoji, and a plain card reads exactly as before", () => {
    const bare = engineFont(false);
    expect(bare.font.supports(FACE)).toBe(false);
    expect(bare.font.extent("JOSÉ")).toEqual({ up: 3, down: 0 });
    expect(bare.font.measure("HAPPY BIRTHDAY SAM!", 2)).toBe(19 * 8 - 2);
    expect(bare.font.extent("HAPPY BIRTHDAY SAM!", 2)).toEqual({ up: 0, down: 0 });
  });
});

describe("the limits count width", () => {
  const withName = (name: string, line = "") => ({ ...demo, recipient: { ...demo.recipient, name }, message: { ...demo.message, line } });
  const name = (s: string) => CardSpec.safeParse(withName(s));
  const line = (s: string) => CardSpec.safeParse(withName("Sam", s));
  const message = (r: ReturnType<typeof name>) => (r.success ? null : r.error.issues[0]!.message);

  test("a name is at most 20 wide: 20 letters, 6 emoji and 2 letters, but not 7 emoji", () => {
    expect(name("A".repeat(20)).success).toBe(true);
    expect(name("A".repeat(21)).success).toBe(false);
    expect(name(FACE.repeat(6) + "AB").success).toBe(true);
    expect(name(FACE.repeat(6) + "ABC").success).toBe(false);
    expect(name(FACE.repeat(7)).success).toBe(false);
  });

  test("the first words are at most 30 wide", () => {
    expect(line("A".repeat(30)).success).toBe(true);
    expect(line(FACE.repeat(10)).success).toBe(true);
    expect(line(FACE.repeat(10) + "A").success).toBe(false);
  });

  test("the words say what the limit is, and an emoji counts as 3 only when there is one", () => {
    expect(message(name("A".repeat(21)))).toBe("at most 20 characters");
    expect(message(name(FACE.repeat(7)))).toBe("at most 20 characters, and an emoji counts as 3");
    expect(message(line(FACE.repeat(11)))).toBe("at most 30 characters, and an emoji counts as 3");
  });

  test("every name that was valid before is still valid: up to 20 letters of the font, as many as before", () => {
    for (const s of ["", "Sam", "Mia-Rose O'Neil", "ÀÉÎÕÜ ĄĘŁŃ Œ ß 0123", "A&B ♥ C", "I ♥ U ♥ ♥ ♥ ♥ ♥ ♥ ♥"]) expect(name(s).success, s).toBe(true);
  });

  test("a letter the font lacks, and an emoji the sheet lacks, are still refused", () => {
    expect(name("Ω").success).toBe(false);
    expect(name("Sam~").success).toBe(false);
    expect(name(`Leo ${LEFT_OUT_FLAG}`).success).toBe(false);
    expect(name("Sam 😀").success).toBe(true);
  });

  test("the sender may hold an emoji (it is only checked for length)", () => {
    expect(CardSpec.safeParse({ ...demo, message: { ...demo.message, from: `Mia ${FACE}` } }).success).toBe(true);
  });

  test("a password that is an emoji hashes, exactly; a forgiving one needs a letter, as it always did", () => {
    expect(hashAnswer(FACE, "exact").hash).toBeGreaterThan(0);
    expect(() => hashAnswer(FACE, "forgiving")).toThrow();
  });
});
