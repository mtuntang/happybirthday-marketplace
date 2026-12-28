import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CATALOG, CardSpec, PACK_DIRS, ageLabelFor, packIds, wordingsFor, type PackKind } from "../src";

const PLAY = join(import.meta.dir, "../../../apps/web/public/play");
const PACKS = join(PLAY, "js/packs");
const KINDS = Object.keys(CATALOG) as PackKind[];
const demo = () => JSON.parse(readFileSync(join(PLAY, "fixtures/demo.json"), "utf8"));

/** Run engine scripts the way the page does, against a stub `window`. */
function loadEngine(files: string[], spec: Record<string, string>) {
  const win: any = { HB: {} };
  win.HB.spec = spec;
  win.HB.packs = { characters: {}, occasions: {}, sceneries: {}, moments: {} };
  for (const f of files) new Function("window", readFileSync(join(PLAY, "js", f), "utf8"))(win);
  return win.HB;
}

describe("catalog", () => {
  test("ids are unique within a kind and statuses are known", () => {
    for (const kind of KINDS) {
      const ids = CATALOG[kind].map((p) => p.id);
      expect(new Set(ids).size, kind).toBe(ids.length);
      for (const p of CATALOG[kind]) expect(["active", "retired"]).toContain(p.status);
    }
  });

  test("every catalog id has a pack file", () => {
    for (const kind of KINDS)
      for (const { id } of CATALOG[kind]) expect(existsSync(join(PACKS, PACK_DIRS[kind], `${id}.js`)), `${kind} ${id}`).toBe(true);
  });

  test("every pack file is in the catalog", () => {
    for (const kind of KINDS) {
      const files = readdirSync(join(PACKS, PACK_DIRS[kind])).filter((f) => f.endsWith(".js"));
      expect(files.map((f) => f.replace(/\.js$/, "")).sort(), kind).toEqual(CATALOG[kind].map((p) => p.id).sort());
    }
    expect(readdirSync(PACKS).sort()).toEqual([...Object.values(PACK_DIRS), "moments"].sort());
  });

  test("each pack file registers itself under its catalog id", () => {
    for (const kind of KINDS)
      for (const { id } of CATALOG[kind]) {
        // boot.js loads sprites.js first, and packs may call its helpers (HB.buildTable)
        const HB = loadEngine(["sprites.js", `packs/${PACK_DIRS[kind]}/${id}.js`], {});
        expect(HB.packs[PACK_DIRS[kind]][id]?.id, `${kind} ${id}`).toBe(id);
      }
  });

  test("every combination has its surprise file, and no file is left over", () => {
    const expected = packIds("occasion").flatMap((o) => packIds("scenery").flatMap((s) => packIds("character").map((c) => `${o}-${s}-${c}.js`)));
    expect(readdirSync(join(PACKS, "moments")).sort()).toEqual(expected.sort());
  });

  test("every scenery dresses for every occasion, and its ground has one name", () => {
    for (const id of packIds("scenery")) {
      const scenery = loadEngine(["sprites.js", `packs/sceneries/${id}.js`], {}).packs.sceneries[id];
      expect(Object.keys(scenery.moods), id).toEqual(expect.arrayContaining([...packIds("occasion")]));
      expect(scenery.material.id, id).toBe(scenery.ground);
    }
  });

  test("a pack without a row for a ground says so, and has one for every ground there is", () => {
    const files = [...packIds("character").map((id) => `packs/characters/${id}.js`), ...packIds("scenery").map((id) => `packs/sceneries/${id}.js`), "packs/occasions/christmas.js"];
    const { characters, sceneries, occasions } = loadEngine(["sprites.js", ...files], {}).packs;
    const christmas = occasions.christmas.games.snowman;
    for (const c of Object.values<any>(characters)) {
      for (const s of Object.values<any>(sceneries)) expect(c.trickHint(s.ground), `${c.id} on ${s.ground}`).toBeString();
      expect(() => c.trickHint("ice"), c.id).toThrow(/no row for the ground "ice"/);
    }
    expect(() => christmas.goal(characters.pup, 3, "ice")).toThrow(/no row for the ground "ice"/);
  });

  test("boot.js maps spec fields to the same folders", () => {
    const boot = readFileSync(join(PLAY, "js/boot.js"), "utf8");
    const body = boot.match(/const PACK_DIRS = \{([^}]*)\}/)![1];
    const dirs = Object.fromEntries([...body.matchAll(/(\w+):\s*"(\w+)"/g)].map((m) => [m[1], m[2]]));
    expect(dirs).toEqual(PACK_DIRS);
  });
});

describe("the schema derives from the catalog", () => {
  test("every catalog id parses and an unlisted one does not", () => {
    for (const kind of KINDS) {
      for (const id of packIds(kind)) expect(CardSpec.safeParse({ ...demo(), [kind]: id }).success, `${kind} ${id}`).toBe(true);
      expect(CardSpec.safeParse({ ...demo(), [kind]: "nonexistent" }).success, kind).toBe(false);
    }
  });
});

describe("cards already sent keep opening", () => {
  const SHIPPED: Record<PackKind, string[]> = {
    occasion: ["birthday", "christmas", "anniversary", "valentines"],
    scenery: ["meadow", "snowy-night", "beach-sunset", "city-rooftop", "moon"],
    character: ["pup", "cat", "bunny"],
  };

  test("a card made with any pack we ever shipped still parses", () => {
    for (const kind of KINDS)
      for (const id of SHIPPED[kind]) expect(CardSpec.safeParse({ ...demo(), [kind]: id }).success, `${kind} "${id}" was removed: mark it retired instead`).toBe(true);
  });

  test("every pack in the catalog is on the shipped list", () => {
    for (const kind of KINDS) for (const id of packIds(kind)) expect(SHIPPED[kind], `add ${kind} "${id}" to SHIPPED`).toContain(id);
  });
});

describe("packs.js resolves the spec's packs", () => {
  const spec = { character: "pup", occasion: "birthday", scenery: "meadow" };
  const files = ["sprites.js", "packs/characters/pup.js", "packs/occasions/birthday.js", "packs/sceneries/meadow.js", "packs.js"];

  test("HB.pack holds the three the spec names", () => {
    const HB = loadEngine(files, spec);
    expect([HB.pack.character.id, HB.pack.occasion.id, HB.pack.scenery.id]).toEqual(["pup", "birthday", "meadow"]);
  });

  test("a pack that did not register is a clear error", () => {
    expect(() => loadEngine(files.slice(0, -1).concat("packs.js"), { ...spec, scenery: "ghost" })).toThrow(/no scenery pack "ghost"/);
  });

  test("a scenery may add palette keys", () => {
    const win: any = { HB: { spec, packs: { characters: {}, occasions: {}, sceneries: {}, moments: {} } } };
    for (const f of files.slice(0, -1)) new Function("window", readFileSync(join(PLAY, "js", f), "utf8"))(win);
    win.HB.packs.sceneries.meadow.palette.z = "#123456";
    new Function("window", readFileSync(join(PLAY, "js/packs.js"), "utf8"))(win);
    expect(win.HB.PALETTE.z).toBe("#123456");
  });

  test("a scenery that redefines a base palette key throws at load", () => {
    const win: any = { HB: { spec, packs: { characters: {}, occasions: {}, sceneries: {}, moments: {} } } };
    for (const f of files.slice(0, -1)) new Function("window", readFileSync(join(PLAY, "js", f), "utf8"))(win);
    win.HB.packs.sceneries.meadow.palette = { K: "#000000" };
    expect(() => new Function("window", readFileSync(join(PLAY, "js/packs.js"), "utf8"))(win)).toThrow(/redefines palette key "K"/);
  });
});

describe("songs", () => {
  test("every voice uses notes the song lists and lasts as long as the melody", () => {
    for (const { id } of CATALOG.occasion) {
      const { notes, melody, voices = [] } = loadEngine(["sprites.js", `packs/occasions/${id}.js`], {}).packs.occasions[id].song;
      const beats = (line: [string | string[] | null, number][]) => line.reduce((sum, [, b]) => sum + b, 0);
      for (const line of [melody, ...voices.map((v: any) => v.line ?? melody)]) {
        expect(beats(line), id).toBe(beats(melody));
        for (const [chord] of line) for (const n of [chord].flat()) if (n) expect(notes[n], `${id} ${n}`).toBeGreaterThan(0);
      }
    }
  });
});

describe("an occasion's own colours", () => {
  const files = ["sprites.js", "packs/characters/pup.js", "packs/occasions/birthday.js", "packs/sceneries/meadow.js"];
  const bootWith = (palette: Record<string, string>) => {
    const win: any = { HB: { spec: { character: "pup", occasion: "birthday", scenery: "meadow" }, packs: { characters: {}, occasions: {}, sceneries: {}, moments: {} } } };
    for (const f of files) new Function("window", readFileSync(join(PLAY, "js", f), "utf8"))(win);
    win.HB.packs.occasions.birthday.palette = palette;
    new Function("window", readFileSync(join(PLAY, "js/packs.js"), "utf8"))(win);
    return win.HB;
  };

  test("an occasion may add palette keys", () => {
    expect(bootWith({ z: "#123456" }).PALETTE.z).toBe("#123456");
  });

  test("an occasion that redefines a base key throws at load", () => {
    expect(() => bootWith({ R: "#000000" })).toThrow(/occasion "birthday" redefines palette key "R"/);
  });
});

describe("ageLabelFor", () => {
  test("an anniversary counts years together, other occasions count age", () => {
    expect(ageLabelFor("anniversary")).toBe("Years together (optional)");
    expect(ageLabelFor("birthday")).toBe("Age (optional)");
    expect(ageLabelFor("christmas")).toBe("Age (optional)");
  });

  test("Valentine's has no age field", () => {
    expect(ageLabelFor("valentines")).toBeNull();
  });
});

describe("wordings", () => {
  test("Valentine's offers Happy first, then Be my Valentine", () => {
    expect(wordingsFor("valentines").map((w) => [w.id, w.name])).toEqual([
      ["happy", "Happy Valentine's Day"],
      ["ask", "Be my Valentine"],
    ]);
  });

  test("the other occasions have none", () => {
    for (const id of ["birthday", "christmas", "anniversary"] as const) expect(wordingsFor(id)).toEqual([]);
  });

  test("every wording has a hint, and only occasions have wordings", () => {
    for (const w of CATALOG.occasion.flatMap((o) => ("wordings" in o ? o.wordings : []))) expect(w.hint.length).toBeGreaterThan(0);
    for (const kind of KINDS.filter((k) => k !== "occasion")) for (const p of CATALOG[kind]) expect("wordings" in p, `${kind} ${p.id}`).toBe(false);
  });

  const lines = (wording: string | undefined) => {
    const spec = { character: "pup", occasion: "valentines", scenery: "meadow", ...(wording && { wording }) };
    const HB = loadEngine(["sprites.js", "packs/characters/pup.js", "packs/occasions/valentines.js", "packs/sceneries/meadow.js", "packs.js"], spec);
    const copy = HB.pack.occasion.copy;
    return { copy, text: JSON.stringify([copy.title("Mia"), copy.flyerText("Mia"), copy.wishes({ voice: { cheer: "WOOF!" }, noun: "pup" }, "Mia"), copy.lock.bubbles("14 FEB"), copy.lock.msgs("14 FEB"), copy.lock.dayCount, copy.cardMessage({ noun: "pup" }), copy.celebrate]) };
  };

  test("a card with no wording reads as the happy one", () => {
    expect(lines(undefined).text).toBe(lines("happy").text);
    expect(lines("happy").copy.title("Mia")).toBe("Happy Valentine's Day, Mia!");
    expect(lines("happy").copy.title("")).toBe("Happy Valentine's Day!");
  });

  test("the ask card is the question", () => {
    expect(lines("ask").copy.title("Mia")).toBe("Be my Valentine, Mia!");
    expect(lines("ask").copy.title("")).toBe("Be my Valentine!");
    expect(lines("ask").copy.flyerText("MIA")).toBe("BE MY VALENTINE MIA!");
  });

  test("the happy card never asks or hints at a crush", () => {
    expect(lines("happy").text).not.toMatch(/BE MINE|LIKES YOU|BE MY VALENTINE|CUTIE|U \+ ME|SMOOCH|WHO IS IT/i);
  });

  test("five love letters and a celebration banner of at most 20 characters, in both", () => {
    for (const wording of ["happy", "ask"]) {
      const HB = loadEngine(["sprites.js", "packs/characters/pup.js", "packs/occasions/valentines.js", "packs/sceneries/meadow.js", "packs.js"], { character: "pup", occasion: "valentines", scenery: "meadow", wording });
      const copy = HB.pack.occasion.copy;
      expect(copy.celebrate.length, wording).toBeLessThanOrEqual(20);
      expect(HB.pack.occasion.games.mail.goal({ noun: "pup" }).desc, wording).toContain("opens 5 love letters");
    }
  });
});
