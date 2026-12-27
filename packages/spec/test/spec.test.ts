import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CardSpec, FONT_CHARS, fontSupports, foldForFont, hashAnswer, parseCardSpec } from "../src";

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
  test("a name with a glyph the font cannot draw", () => reject((s) => (s.recipient.name = "Zoë~")));
  test("a name in Greek or Cyrillic", () => {
    reject((s) => (s.recipient.name = "Ζωή"));
    reject((s) => (s.recipient.name = "Зоя"));
  });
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
  test("an opening line with a glyph the font cannot draw", () => reject((s) => (s.message.line = "Zoë says hi~")));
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

describe("accented names", () => {
  const withName = (name: string) => {
    const s = fixture("demo");
    s.recipient.name = name;
    return s;
  };

  test.each(["José", "Zoë", "François", "Łukasz", "Nuñez", "Şirin", "Çağlar", "Ørjan", "Ångström", "Dvořák", "Őrs", "Ștefan", "Þórdís", "Đurđa", "Müller", "STRAUSS", "Straße"])("%s is accepted", (name) => {
    expect(parseCardSpec(withName(name)).recipient.name).toBe(name);
  });

  test("a name typed with a combining accent is stored composed", () => {
    const decomposed = "Jose\u0301";
    expect(decomposed).toHaveLength(5);
    const name = parseCardSpec(withName(decomposed)).recipient.name;
    expect(name).toBe("José");
    expect(name).toHaveLength(4);
  });

  test("the 20-character limit counts a letter and its accent as one, in either form", () => {
    expect(parseCardSpec(withName("É".repeat(20))).recipient.name).toHaveLength(20);
    expect(parseCardSpec(withName("E\u0301".repeat(20))).recipient.name).toHaveLength(20);
    expect(() => parseCardSpec(withName("É".repeat(21)))).toThrow();
    expect(() => parseCardSpec(withName("E\u0301".repeat(21)))).toThrow();
  });

  test("the opening line takes accents too, and is stored composed", () => {
    const s = fixture("demo");
    s.message.line = "Ça va? Zoe\u0308!";
    expect(parseCardSpec(s).message.line).toBe("Ça va? Zoë!");
  });

  test("a combining mark with no letter it composes with is refused", () => {
    expect(fontSupports("\u0301")).toBe(false);
    expect(fontSupports("Q\u0301")).toBe(false);
  });

  test("folding keeps one glyph per character: ß stays, dotless ı and lowercase fold to capitals, ligatures stay refused", () => {
    expect(foldForFont("straße")).toBe("STRAßE");
    expect(foldForFont("ışık")).toBe("IŞIK");
    expect([...foldForFont("źółć")].length).toBe(4);
    expect(fontSupports("ı")).toBe(true);
    expect(fontSupports("ﬁ")).toBe(false);
    expect(fontSupports("ŉ")).toBe(false);
  });

  test("every lowercase letter of FONT_CHARS folds back to a drawable capital", () => {
    for (const ch of FONT_CHARS) {
      if (ch === "İ") continue; // its lower case is "i" + a combining dot, which has no capital of its own
      const lower = ch.toLowerCase();
      expect(fontSupports(lower), lower).toBe(true);
    }
  });
});

describe("font charset", () => {
  /** Run font.js against a stub `window` and read what it builds. */
  function engineFont(): any {
    const win: any = {};
    new Function("window", readFileSync(join(PLAY, "js/font.js"), "utf8"))(win);
    return win.HB.font;
  }

  test("FONT_CHARS lists exactly the glyphs in font.js", () => {
    expect([...FONT_CHARS].sort()).toEqual(Object.keys(engineFont().glyphs).sort());
  });

  test("fontSupports and foldForFont agree with the engine for every character up to U+024F, and for the extras", () => {
    const font = engineFont();
    const chars: string[] = [];
    for (let cp = 0x20; cp <= 0x24f; cp++) chars.push(String.fromCodePoint(cp));
    chars.push("ẞ", "Ș", "ș", "Ț", "ț", "♥", "日", "😀", "Ω", "Я", "\u0301", "\u0308");
    for (const ch of chars) {
      expect(fontSupports(ch), `U+${ch.codePointAt(0)!.toString(16)}`).toBe(font.supports(ch));
      expect(foldForFont(ch), `fold U+${ch.codePointAt(0)!.toString(16)}`).toBe(font.fold(ch));
    }
    for (const s of ["Sam", "mia-rose", "A&B", "I ♥ U", "Zoë", "José", "Jose\u0301", "Łukasz", "straße", "ışık", "<b>", "日本", "a_b", "ﬁsh", "Zoë~"]) {
      expect(fontSupports(s), s).toBe(font.supports(s));
      expect(foldForFont(s), s).toBe(font.fold(s));
    }
  });

  test("every letter of the target languages is in the list", () => {
    const need = {
      french: "ÀÂÆÇÈÉÊËÎÏÔŒÙÛÜŸ", spanish: "ÁÉÍÓÚÜÑ", portuguese: "ÃÕÁÂÀÇÉÊÍÓÔÚ", italian: "ÀÈÉÌÍÎÒÓÙÚ",
      german: "ÄÖÜß", dutch: "ËÏ", danish: "ÆØÅ", swedish: "ÅÄÖ", icelandic: "ÁÐÉÍÓÚÝÞÆÖ",
      polish: "ĄĆĘŁŃÓŚŹŻ", czech: "ÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ", slovak: "ÁÄČĎÉÍĹĽŇÓÔŔŠŤÚÝŽ", hungarian: "ÁÉÍÓÖŐÚÜŰ",
      romanian: "ĂÂÎȘȚŞŢ", croatian: "ČĆĐŠŽ", turkish: "ÇĞİÖŞÜÂÎÛ",
    };
    for (const [language, letters] of Object.entries(need)) {
      for (const ch of letters) expect(fontSupports(ch) && fontSupports(ch.toLowerCase()) || ch === "İ", `${language} ${ch}`).toBe(true);
    }
  });

  test("a letter that NFD splits into a base and a mark draws that base and a mark, except the ones with a shape of their own", () => {
    const font = engineFont();
    const own = new Set(["Ľ"]); // the caron is part of the L: a tick on its top right
    for (const ch of FONT_CHARS) {
      const [base, mark] = [...ch.normalize("NFD")];
      if (!mark) continue;
      if (own.has(ch)) {
        expect(font.marks[ch], ch).toBeUndefined();
        continue;
      }
      expect(font.glyphs[ch], ch).toEqual(font.glyphs[base]);
      expect(font.marks[ch], ch).toBeDefined();
    }
  });

  test("text with no accent needs no extra rows, and an accent needs 3 above and a hook 1 below", () => {
    const font = engineFont();
    expect(font.extent("HAPPY BIRTHDAY SAM!", 2)).toEqual({ up: 0, down: 0 });
    expect(font.extent("JOSÉ")).toEqual({ up: 3, down: 0 });
    expect(font.extent("JOSÉ", 2)).toEqual({ up: 6, down: 0 });
    expect(font.extent("FRANÇOIS")).toEqual({ up: 0, down: 1 });
    expect(font.extent("ŞIRIN, ZOË")).toEqual({ up: 3, down: 1 });
    expect(font.extent("Jose\u0301")).toEqual(font.extent("José"));
  });

  test("a name is as wide as it has characters, so a banner of 20 fits 160 px at scale 2 with or without accents", () => {
    const font = engineFont();
    expect(font.measure("É".repeat(20), 2)).toBe(font.measure("E".repeat(20), 2));
    expect(font.measure("E\u0301".repeat(20), 2)).toBe(158);
    expect(font.measure("ß", 1)).toBe(3);
  });

  test("every glyph is 3 wide and 5 rows, and every accent is 2 rows or a hook of 1", () => {
    const font = engineFont();
    for (const [ch, g] of Object.entries<string[]>(font.glyphs)) {
      expect(g, ch).toHaveLength(5);
      for (const row of g) expect(row, ch).toMatch(/^[.#]{3}$/);
    }
    for (const [ch, m] of Object.entries<any>(font.marks)) {
      if (m.up) expect(m.up.map((r: string) => r.length), ch).toEqual([3, 3]);
      if (m.down) expect(m.down.map((r: string) => r.length), ch).toEqual([3]);
    }
  });

  test("fileSafe keeps letters of any language and drops the rest", () => {
    const font = engineFont();
    expect(font.fileSafe("José Ł-1!")).toBe("JoséŁ-1");
    expect(font.fileSafe("Jose\u0301")).toBe("José");
  });
});
