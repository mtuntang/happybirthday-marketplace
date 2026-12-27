// Occasion and character packs own their goals: the occasion lists them, the character names its trick.
// packs.js checks the lists at boot and throws a message that names the pack and the id.
// These tests run the real engine files (sprites.js, the three pack files, packs.js) under a stub `window`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CATALOG } from "../src/catalog";

const PLAY = join(import.meta.dir, "../../../apps/web/public/play/js");
const source = (rel: string) => readFileSync(join(PLAY, rel), "utf8");

type Pack = Record<string, any>;
interface HB { packs: Record<string, Record<string, Pack>>; pack: Record<string, any>; [k: string]: any }

/** Boot the packs as the page does. `tweak` edits the registered packs before packs.js resolves them. */
function boot(spec: { character: string; occasion: string; scenery: string }, tweak: (hb: HB) => void = () => {}): HB {
  const window: { HB: Partial<HB> } = { HB: { spec, packs: { characters: {}, occasions: {}, sceneries: {}, moments: {} } } as any };
  const run = (rel: string) => new Function("window", "document", source(rel))(window, undefined);
  run("sprites.js");
  run("font.js");
  for (const [kind, dir] of [["character", "characters"], ["occasion", "occasions"], ["scenery", "sceneries"]] as const) run(`packs/${dir}/${spec[kind]}.js`);
  tweak(window.HB as HB);
  run("packs.js");
  return window.HB as HB;
}

const spec = { character: "pup", occasion: "birthday", scenery: "meadow" };
const CURRENT = ["wish", "pop", "pet", "gifts", "fw", "fetch", "topgun"];
/** The goal each character's `trick` stands for: the pup fetches, the cat pounces, the bunny hunts for carrots. */
const TRICK: Record<string, string> = { pup: "fetch", cat: "pounce", bunny: "patch" };
/** An occasion that brings a game of its own swaps it in for one engine goal. */
const OWN: Record<string, string[]> = {
  birthday: ["wish", "pop", "pet", "gifts", "pinata", "fetch", "topgun"],
  anniversary: ["wish", "pet", "gifts", "lanterns", "shake", "fetch", "topgun"],
  christmas: ["wish", "deck", "snowman", "pet", "gifts", "fetch", "topgun"],
  valentines: ["wish", "pet", "gifts", "mail", "cupid", "fetch", "topgun"],
};
const game = (over: Pack = {}) => ({ goal: () => ({ name: "X", desc: "y" }), create: () => ({ next: () => null }), ...over });

describe("every pack the catalog lists resolves its goals", () => {
  for (const o of CATALOG.occasion) {
    for (const c of CATALOG.character) {
      test(`${o.id} with ${c.id}`, () => {
        const hb = boot({ ...spec, occasion: o.id, character: c.id, scenery: CATALOG.scenery[0].id });
        expect(hb.pack.goals.map((g: Pack) => g.id)).toEqual((OWN[o.id] ?? CURRENT).map((g) => (g === "fetch" ? TRICK[c.id] : g))); // seven goals, the character's own trick where "trick" stands
      });
    }
  }
});

describe("a pack that does not fit fails to boot, naming the pack and the id", () => {
  test("an unknown goal id", () => {
    expect(() => boot(spec, (hb) => { hb.packs.occasions.birthday.goals = ["wish", "popp", "pet", "gifts", "fw", "trick", "topgun"]; }))
      .toThrow('occasion "birthday": goals lists "popp", which is not an engine goal (wish, pop, pet, gifts, fw, topgun), "trick" or a key of its games');
  });
  test("an id twice", () => {
    expect(() => boot(spec, (hb) => { hb.packs.occasions.birthday.goals.push("pop"); })).toThrow('goals lists "pop" more than once');
  });
  test("no trick, or the trick's own name instead of \"trick\"", () => {
    expect(() => boot(spec, (hb) => { hb.packs.occasions.birthday.goals = ["wish", "pop", "pet", "gifts", "fw", "topgun"]; })).toThrow('must list "trick" exactly once (found 0)');
    expect(() => boot(spec, (hb) => { hb.packs.occasions.birthday.goals[5] = "fetch"; })).toThrow('goals lists "fetch", which is a trick');
  });
  test("a game the goals never list, and a game that shadows an engine goal", () => {
    expect(() => boot(spec, (hb) => { hb.packs.occasions.birthday.games = { ...hb.packs.occasions.birthday.games, orphan: game() }; })).toThrow('game "orphan" is not in its goals list');
    expect(() => boot(spec, (hb) => { hb.packs.occasions.birthday.games = { ...hb.packs.occasions.birthday.games, pop: game() }; })).toThrow('game "pop" clashes with an engine goal id');
    expect(() => boot(spec, (hb) => { hb.packs.occasions.birthday.games = { ...hb.packs.occasions.birthday.games, half: { create: () => ({}) } }; })).toThrow('game "half" needs goal(c, n) and create(env)');
  });
  test("a character with no trick, or a malformed one", () => {
    expect(() => boot(spec, (hb) => { delete hb.packs.characters.pup.trick; })).toThrow('character "pup": trick must be "fetch" or { id, goal, create }');
    expect(() => boot(spec, (hb) => { hb.packs.characters.pup.trick = { id: "pop", goal: () => ({}), create: () => ({}) }; })).toThrow('trick id "pop" is already a goal id');
  });
  test("a gait that never moves", () => {
    expect(() => boot(spec, (hb) => { hb.packs.characters.pup.gait = { speed: [0, 0] }; })).toThrow("at least one above 0");
  });

  test("a gait that names a pose the character does not have", () => {
    expect(() => boot(spec, (hb) => { hb.packs.characters.pup.gait = { legs: ["stand", "gallop"] }; })).toThrow("gait.legs must name poses in sprites.legs");
  });
});

describe("what a pack may declare resolves", () => {
  test("a game in the occasion and a custom trick take their places in the list", () => {
    const hb = boot(spec, (p) => {
      p.packs.occasions.birthday.games = { ...p.packs.occasions.birthday.games, hoops: game() };
      p.packs.occasions.birthday.goals.splice(1, 0, "hoops");
      p.packs.characters.pup.trick = game({ id: "dig" });
      p.packs.characters.pup.gait = { period: { walk: 0.2 }, bob: [0, -1, 0, -2], legs: ["stand", "splay", "stand", "splay"] };
    });
    expect(hb.pack.goals.map((g: Pack) => `${g.id}:${g.kind}`)).toEqual(["wish:builtin", "hoops:game", "pop:builtin", "pet:builtin", "gifts:builtin", "pinata:game", "dig:trick", "topgun:builtin"]);
  });
});

test("every pet has its own trick on moondust, and christmas its own pal", () => {
  const goals = (character: string) => {
    const { packs } = boot({ ...spec, occasion: "christmas", character }), c = packs.characters[character];
    return [c.trickHint("moondust"), c.trick === "fetch" ? c.fetchName("moondust") : c.trick.goal(3, "moondust").name, packs.occasions.christmas.games.snowman.goal(c, {}, "moondust").name];
  };
  expect(goals("pup")).toEqual(["Tap the little star to play fetch!", "little star", "BUILD A MOON PAL"]);
  expect(goals("cat")).toEqual(["Tap the moondust to make a comet appear!", "COMET CHASE", "BUILD A MOON PAL"]);
  expect(goals("bunny")).toEqual(["Tap the moondust to dig up a carrot!", "SPACE CARROTS", "BUILD A MOON PAL"]);
});
