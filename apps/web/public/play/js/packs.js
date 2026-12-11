/* ==========================================================================
   PACKS — resolves the three packs the spec names into HB.pack, which the
   engine reads: HB.pack.character, HB.pack.occasion, HB.pack.scenery.
   boot.js loaded the pack files; each registered itself in HB.packs.
   It also resolves the card's goals (HB.pack.goals) from the occasion's
   `goals` list, its `games`, and the character's `trick`, and throws at boot,
   naming the pack and the id, when they do not fit together.
   Loaded after sprites.js and BEFORE audio, lock, ui and party.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  // Goals the engine implements itself. Any other goal is a pack's own game.
  // `fetch` is the one built-in trick: a character names it as `trick: "fetch"`.
  const BUILTIN_GOALS = ["wish", "pop", "pet", "gifts", "fw", "topgun"];
  const BUILTIN_TRICK = "fetch";
  const GAME_KEYS = ["layout", "update", "drawBack", "drawMid", "drawFront", "click", "next"];
  HB.GAME_KEYS = GAME_KEYS;
  HB.REACTION_KEYS = ["update", "drawFront", "onPet", "onIdle", "pose"];
  // how a character walks when its pack names no gait: exactly the engine's original walk
  // `speed` scales the walking pace per step frame: a hopper can pause on the ground between hops.
  HB.DEFAULT_GAIT = { period: { walk: 0.13, run: 0.08 }, bob: [0, -1], legs: ["stand", "splay"], speed: [1] };

  /**
   * The ordered goals of one card: [{ id, kind: "builtin" | "fetch" | "game" | "trick", def? }].
   * `occasion.goals` is the order on the goals sheet. Each entry is an engine goal, "trick"
   * (the character's signature goal) or a key of `occasion.games`.
   */
  function resolveGoals(occasion, character) {
    const at = `occasion "${occasion.id}"`;
    const fail = (msg) => { throw new Error(msg); };
    const games = occasion.games || {};
    if (!Array.isArray(occasion.goals) || !occasion.goals.length) fail(`${at}: goals must be a non-empty list of goal ids`);

    for (const [id, g] of Object.entries(games)) {
      if (BUILTIN_GOALS.includes(id) || id === "trick" || id === BUILTIN_TRICK) fail(`${at}: game "${id}" clashes with an engine goal id`);
      if (!g || typeof g.goal !== "function" || typeof g.create !== "function") fail(`${at}: game "${id}" needs goal(c, n) and create(env)`);
    }

    let trick = character.trick;
    const bt = `character "${character.id}"`;
    if (trick !== BUILTIN_TRICK) {
      if (!trick || typeof trick !== "object") fail(`${bt}: trick must be "${BUILTIN_TRICK}" or { id, goal, create }`);
      if (typeof trick.id !== "string" || !trick.id) fail(`${bt}: trick needs a string id`);
      if (typeof trick.goal !== "function" || typeof trick.create !== "function") fail(`${bt}: trick "${trick.id}" needs goal(n) and create(env)`);
      if (BUILTIN_GOALS.includes(trick.id) || trick.id === BUILTIN_TRICK || trick.id === "trick" || trick.id in games) {
        fail(`${bt}: trick id "${trick.id}" is already a goal id`);
      }
    }

    const seen = new Set(), used = new Set(), out = [];
    for (const id of occasion.goals) {
      if (seen.has(id)) fail(`${at}: goals lists "${id}" more than once`);
      seen.add(id);
      if (id === "trick") out.push({ id: trick === BUILTIN_TRICK ? BUILTIN_TRICK : trick.id, kind: trick === BUILTIN_TRICK ? "fetch" : "trick", def: trick });
      else if (BUILTIN_GOALS.includes(id)) out.push({ id, kind: "builtin" });
      else if (Object.prototype.hasOwnProperty.call(games, id)) { used.add(id); out.push({ id, kind: "game", def: games[id] }); }
      else if (id === BUILTIN_TRICK) fail(`${at}: goals lists "${id}", which is a trick: list "trick" and let the character name it`);
      else fail(`${at}: goals lists "${id}", which is not an engine goal (${BUILTIN_GOALS.join(", ")}), "trick" or a key of its games`);
    }
    if (!seen.has("trick")) fail(`${at}: goals must list "trick" exactly once (found 0)`);
    for (const id of Object.keys(games)) if (!used.has(id)) fail(`${at}: game "${id}" is not in its goals list`);

    return out;
  }
  HB.resolveGoals = resolveGoals;

  /** A character's optional `gait` and `create` must be well formed. */
  function checkCharacter(character) {
    const fail = (msg) => { throw new Error(msg); };
    const bt = `character "${character.id}"`;
    const gait = character.gait;
    if (gait !== undefined) {
      const legs = character.sprites.legs, g = { ...HB.DEFAULT_GAIT, ...gait, period: { ...HB.DEFAULT_GAIT.period, ...gait.period } };
      if (!Array.isArray(g.legs) || !g.legs.length || !g.legs.every((k) => k in legs)) fail(`${bt}: gait.legs must name poses in sprites.legs (${Object.keys(legs).join(", ")})`);
      if (!Array.isArray(g.bob) || !g.bob.length || !g.bob.every(Number.isFinite)) fail(`${bt}: gait.bob must be a list of pixel offsets, one per step frame`);
      if (!Array.isArray(g.speed) || !g.speed.length || !g.speed.every((v) => Number.isFinite(v) && v >= 0) || !g.speed.some((v) => v > 0)) fail(`${bt}: gait.speed must be a list of pace multipliers (>= 0, at least one above 0), one per step frame`);
      if (!(g.period.walk > 0) || !(g.period.run > 0)) fail(`${bt}: gait.period.walk and .run must be seconds above 0`);
    }
    if (character.create !== undefined && typeof character.create !== "function") fail(`${bt}: create must be a function (env) => reactions`);
  }
  HB.checkCharacter = checkCharacter;


  const KINDS = { character: "characters", occasion: "occasions", scenery: "sceneries" };

  HB.pack = {};
  for (const [kind, dir] of Object.entries(KINDS)) {
    const id = HB.spec[kind];
    const pack = HB.packs[dir][id];
    if (!pack) throw new Error(`no ${kind} pack "${id}" (js/packs/${dir}/${id}.js did not register it)`);
    if (pack.id !== id) throw new Error(`js/packs/${dir}/${id}.js registered a pack with id "${pack.id}"`);
    HB.validateSprites(`${kind} ${id}`, pack.sprites);
    HB.pack[kind] = pack;
  }

  checkCharacter(HB.pack.character);
  HB.pack.goals = resolveGoals(HB.pack.occasion, HB.pack.character);

  // A scenery may add palette keys but never redefine one: sprites keep their colours.
  for (const [key, color] of Object.entries(HB.pack.scenery.palette)) {
    if (key in HB.PALETTE) throw new Error(`scenery "${HB.pack.scenery.id}" redefines palette key "${key}"`);
    HB.PALETTE[key] = color;
  }
})(window.HB);
