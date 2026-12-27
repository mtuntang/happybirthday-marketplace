import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CardSpec, FONT_CHARS, fontSupports, hashAnswer, parseCardSpec } from "../src";

const PLAY = join(import.meta.dir, "../../../apps/web/public/play");
const FIXTURES = join(PLAY, "fixtures");
const fixture = (name: string) => JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), "utf8"));

describe("fixtures", () => {
  const files = readdirSync(FIXTURES).filter((f) => f.endsWith(".json") && !f.startsWith("_tmp-")).sort();
  for (const file of files) {
    test(`${file} parses`, () => {
      expect(CardSpec.safeParse(fixture(file.replace(/\.json$/, ""))).success).toBe(true);
    });
  }
  test("the five fixtures exist", () => {
    expect(files).toEqual(["anniversary-bunny-beach.json", "christmas-cat-snowy.json", "demo.json", "shim.json", "site.json"]);
  });
});

describe("invalid specs are rejected", () => {
  const base = () => fixture("demo");
  const reject = (mutate: (s: any) => void) => {
    const s = base();
    mutate(s);
    expect(() => parseCardSpec(s)).toThrow();
  };

  test("the unmodified base parses", () => {
    expect(parseCardSpec(base()).recipient.name).toBe("Sam");
  });
  test("a name with a glyph the font cannot draw", () => reject((s) => (s.recipient.name = "Zoë")));
  test("a 21-character name", () => reject((s) => (s.recipient.name = "A".repeat(21))));
  test("a 20-character name is fine", () => {
    const s = base();
    s.recipient.name = "A".repeat(20);
    expect(parseCardSpec(s).recipient.name).toHaveLength(20);
  });
  test("a lowercase name is fine (the font folds case)", () => {
    const s = base();
    s.recipient.name = "mia-rose";
    expect(parseCardSpec(s).recipient.name).toBe("mia-rose");
  });
  test("a card saved before the opening line existed reads as an empty line", () => {
    expect(base().message.line).toBeUndefined();
    expect(parseCardSpec(base()).message.line).toBe("");
  });
  test("a 30-character opening line is fine, even with a lowercase letter", () => {
    const s = base();
    s.message.line = "Remember the lake? Best day ev";
    expect(parseCardSpec(s).message.line).toBe(s.message.line);
  });
  test("a 31-character opening line", () => reject((s) => (s.message.line = "A".repeat(31))));
  test("an opening line with a glyph the font cannot draw", () => reject((s) => (s.message.line = "Zoë says hi")));
  test("a malformed date", () => reject((s) => (s.lock.opensOn = "12/10/2026")));
  test("a date that is not on the calendar", () => reject((s) => (s.lock.opensOn = "2026-02-30")));
  test("an unknown reward kind", () => reject((s) => (s.reward = { kind: "video", src: "x.mp4" })));
  test("a letter with no paragraphs", () => reject((s) => (s.reward.paragraphs = [])));
  test("age out of range", () => reject((s) => (s.recipient.age = 121)));
  test("an unknown occasion", () => reject((s) => (s.occasion = "arbor-day")));
  test("a stray field", () => reject((s) => (s.recipient.nickname = "x")));
  test("a wording that does not exist", () => reject((s) => (s.wording = "shout")));
  test("a forgiving password without a length", () =>
    reject((s) => (s.lock.password = { match: "forgiving", hint: "h", hash: 1 })));
  test("a hash that is not a uint32", () =>
    reject((s) => (s.lock.password = { match: "exact", hint: "h", hash: 2 ** 32 })));
});

describe("wording", () => {
  const card = (extra: object) => ({ ...fixture("demo"), occasion: "valentines", ...extra });
  test("both wordings parse and the field is optional", () => {
    expect(parseCardSpec(card({ wording: "ask" })).wording).toBe("ask");
    expect(parseCardSpec(card({ wording: "happy" })).wording).toBe("happy");
    expect(parseCardSpec(card({})).wording).toBeUndefined();
  });
  test("a card without one stays without one: no default is added", () => {
    expect("wording" in parseCardSpec(fixture("demo"))).toBe(false);
  });
});

describe("hashAnswer", () => {
  test("site: exact COCONUT", () => {
    expect(hashAnswer("COCONUT", "exact")).toEqual({ match: "exact", hash: 0x35a9fafc });
  });
  test("shim: forgiving WARCRIME", () => {
    expect(hashAnswer("WARCRIME", "forgiving")).toEqual({ match: "forgiving", hash: 0x45b2b5f5, length: 8 });
  });
  test("exact trims and upper-cases", () => {
    expect(hashAnswer("  coconut ", "exact")).toEqual(hashAnswer("COCONUT", "exact"));
  });
  test("forgiving keeps letters only", () => {
    expect(hashAnswer("war-crime!", "forgiving")).toEqual(hashAnswer("WARCRIME", "forgiving"));
  });
  test("the fixtures carry these hashes", () => {
    const { password: site } = fixture("site").lock;
    const { password: shim } = fixture("shim").lock;
    expect(site).toMatchObject(hashAnswer("COCONUT", "exact"));
    expect(shim).toMatchObject(hashAnswer("WARCRIME", "forgiving"));
    expect(fixture("christmas-cat-snowy").lock.password).toMatchObject(hashAnswer("SNOWBALL", "exact"));
    expect(fixture("anniversary-bunny-beach").lock.password).toMatchObject(hashAnswer("SUNSET", "exact"));
  });
  test("an empty answer throws", () => {
    expect(() => hashAnswer("  ", "exact")).toThrow();
    expect(() => hashAnswer("123 !", "forgiving")).toThrow();
  });
});

describe("font charset", () => {
  /** Run font.js against a stub `window` and read the glyph table it builds. */
  function engineGlyphs(): string[] {
    const win: any = {};
    new Function("window", readFileSync(join(PLAY, "js/font.js"), "utf8"))(win);
    return Object.keys(win.HB.font.glyphs);
  }

  test("FONT_CHARS lists exactly the glyphs in font.js", () => {
    expect([...FONT_CHARS].sort()).toEqual(engineGlyphs().sort());
  });
  test("fontSupports agrees with the engine's font.supports", () => {
    const win: any = {};
    new Function("window", readFileSync(join(PLAY, "js/font.js"), "utf8"))(win);
    for (const s of ["Sam", "mia-rose", "A&B", "I ♥ U", "Zoë", "<b>", "日本", "ß", "a_b"]) {
      expect(fontSupports(s), s).toBe(win.HB.font.supports(s));
    }
  });
});
