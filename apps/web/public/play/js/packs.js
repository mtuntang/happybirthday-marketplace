/* ==========================================================================
   PACKS — resolves the three packs the spec names into HB.pack, which the
   engine reads: HB.pack.character, HB.pack.occasion, HB.pack.scenery.
   boot.js loaded the pack files; each registered itself in HB.packs.
   It also resolves the card's goals (HB.pack.goals) from the occasion's
   `goals` list, its `games`, and the character's `trick`, and throws at boot,
   naming the pack and the id, when they do not fit together.
   It also checks the combo data (a scenery's `material`, an occasion's `intent` and
   `partner`, a character's `partnerCoat`, a per-combo moment) and fills in defaults.
   Loaded after sprites.js and BEFORE audio, lock, ui and party.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  // Goals the engine implements itself. Any other goal is a pack's own game.
  // `fetch` is the one built-in trick: a character names it as `trick: "fetch"`.
  const BUILTIN_GOALS = ["wish", "pop", "pet", "gifts", "fw", "topgun"];
  const BUILTIN_TRICK = "fetch";
  const GAME_KEYS = ["layout", "update", "drawBack", "drawMid", "drawFront", "click", "next", "progress"];
  HB.GAME_KEYS = GAME_KEYS;
  HB.REACTION_KEYS = ["update", "drawFront", "onPet", "onIdle", "pose"];
  // what an engine event carries is in docs/architecture.md; env.on(name, fn) rejects any other name
  HB.EVENTS = ["step", "land", "candleOut", "giftOpen", "flyby", "pet", "tap", "idle", "drop"];
  HB.TONES = ["loud", "cozy", "hushed"];
  HB.MATERIAL_PRINTS = ["none", "keep", "wash"];
  HB.MATERIAL_FALLS = ["land", "bounce", "sink", "roll"]; // "land" = stop dead on contact (the engine's own)
  HB.MATERIAL_SMOKES = ["smoke", "fluff", "flake", "drift"];
  // a scenery that declares no material gets exactly the engine's own behaviour
  HB.DEFAULT_MATERIAL = Object.freeze({ id: "default", prints: "none", fall: "land", sound: null, smoke: Object.freeze({ kind: "smoke", colors: null }), dig: null });
  // a coat swap for the partner when its character pack has none: warm fur goes cool, cool fur goes warm, cream goes butter
  HB.DEFAULT_PARTNER_COAT = Object.freeze({ O: "S", R: "B", Y: "C", D: "O", P: "R", W: "Y", g: "O" });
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

  const fail = (msg) => { throw new Error(msg); };
  const isKey = (k) => typeof k === "string" && k in HB.PALETTE;

  /** A scenery's optional `material` (the ground's rules), checked and filled in. Run after its palette is merged. */
  function resolveMaterial(scenery) {
    const m = scenery.material, at = `scenery "${scenery.id}" material`;
    if (m === undefined) return HB.DEFAULT_MATERIAL;
    if (!m || typeof m !== "object") fail(`${at} must be an object`);
    const known = ["id", "prints", "printColor", "printFadeS", "fall", "sound", "smoke", "colors", "dig"];
    for (const k of Object.keys(m)) if (!known.includes(k)) fail(`${at}: unknown field "${k}" (allowed: ${known.join(", ")})`);
    if (typeof m.id !== "string" || !m.id) fail(`${at} needs a string id`);
    const prints = m.prints ?? "none", fall = m.fall ?? "land";
    if (!HB.MATERIAL_PRINTS.includes(prints)) fail(`${at}.prints must be one of ${HB.MATERIAL_PRINTS.join(", ")}, got "${prints}"`);
    if (!HB.MATERIAL_FALLS.includes(fall)) fail(`${at}.fall must be one of ${HB.MATERIAL_FALLS.join(", ")}, got "${fall}"`);
    if (prints !== "none" && !isKey(m.printColor)) fail(`${at}.printColor must be a palette key when prints is "${prints}", got ${JSON.stringify(m.printColor)}`);
    if (m.printFadeS !== undefined && !(m.printFadeS > 0)) fail(`${at}.printFadeS must be seconds above 0 (leave it out to keep prints until they are cleared)`);
    let sound = null;
    if (m.sound !== undefined) {
      const { lowpass, gain } = m.sound || {};
      if (lowpass !== undefined && !(lowpass >= 100 && lowpass <= 20000)) fail(`${at}.sound.lowpass must be a frequency from 100 to 20000 Hz`);
      if (gain !== undefined && !(gain > 0 && gain <= 2)) fail(`${at}.sound.gain must be above 0 and at most 2`);
      sound = { lowpass: lowpass ?? null, gain: gain ?? 1 };
    }
    let smoke = HB.DEFAULT_MATERIAL.smoke;
    if (m.smoke !== undefined) {
      const { kind, colors } = m.smoke || {};
      if (!HB.MATERIAL_SMOKES.includes(kind)) fail(`${at}.smoke.kind must be one of ${HB.MATERIAL_SMOKES.join(", ")}, got "${kind}"`);
      if (kind !== "smoke" && !(Array.isArray(colors) && colors.length && colors.every(isKey))) fail(`${at}.smoke.colors must list palette keys for kind "${kind}"`);
      smoke = Object.freeze({ kind, colors: colors || null });
    }
    if (m.colors !== undefined && !(Array.isArray(m.colors) && m.colors.length && m.colors.every(isKey))) fail(`${at}.colors must list palette keys (the spray a dig kicks up)`);
    if (m.dig !== undefined && typeof m.dig !== "function") fail(`${at}.dig must be a function (env, x) => { sprite, name, sound? } | null`);
    return Object.freeze({ id: m.id, prints, printColor: m.printColor || null, printFadeS: m.printFadeS ?? Infinity, fall, sound, smoke, colors: m.colors || null, dig: m.dig || null });
  }
  HB.resolveMaterial = resolveMaterial;

  /** An occasion's optional `intent` and `partner` flag, and a character's optional `partnerCoat` and `voice.partner`. */
  function checkCombo(occasion, character) {
    const at = `occasion "${occasion.id}"`, bt = `character "${character.id}"`;
    if (occasion.intent !== undefined) {
      const { tone, pace } = occasion.intent || {};
      if (!HB.TONES.includes(tone)) fail(`${at}.intent.tone must be one of ${HB.TONES.join(", ")}, got "${tone}"`);
      if (pace !== undefined && !(pace > 0 && pace <= 3)) fail(`${at}.intent.pace must be a number above 0 and at most 3 (1 = today's pace)`);
    }
    if (occasion.partner !== undefined && typeof occasion.partner !== "boolean") fail(`${at}.partner must be true or false`);
    const hat = occasion.partnerHat;
    if (hat !== undefined && !(hat && Array.isArray(hat.sprite) && hat.anchor in character.anchors)) fail(`${at}.partnerHat must be { sprite, anchor } with an anchor the character has`);
    const coat = character.partnerCoat;
    if (coat !== undefined) {
      if (!coat || typeof coat !== "object" || !Object.keys(coat).length) fail(`${bt}.partnerCoat must be a { paletteKey: paletteKey } swap`);
      for (const [from, to] of Object.entries(coat)) {
        if (!isKey(from)) fail(`${bt}.partnerCoat swaps "${from}", which is not a palette key`);
        if (!isKey(to)) fail(`${bt}.partnerCoat swaps "${from}" to "${to}", which is not a palette key`);
      }
    }
    const lines = character.voice && character.voice.partner;
    if (lines !== undefined) {
      for (const [k, v] of Object.entries(lines || {})) {
        if (!["idle", "pet", "hello"].includes(k)) fail(`${bt}.voice.partner: unknown key "${k}" (allowed: idle, pet, hello)`);
        const ok = k === "hello" ? typeof v === "string" : Array.isArray(v) && v.length && v.every((x) => typeof x === "string");
        if (!ok) fail(`${bt}.voice.partner.${k} must be ${k === "hello" ? "a string" : "a non-empty list of strings"}`);
      }
    }
  }
  HB.checkCombo = checkCombo;

  /** The optional per-combo moment: { id, hint?, create(env) }. */
  function checkMoment(moment, key) {
    const at = `moment "${key}"`;
    if (!moment || typeof moment !== "object") fail(`${at} must be an object`);
    if (typeof moment.id !== "string" || !moment.id) fail(`${at} needs a string id`);
    if (moment.hint !== undefined && (typeof moment.hint !== "string" || !moment.hint)) fail(`${at}.hint must be a non-empty string (leave it out for no hint)`);
    if (typeof moment.create !== "function") fail(`${at} needs create(env)`);
  }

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

  // The moment for this combo, if its file exists (boot.js loads it when it can). The file must register under the combo's key.
  const momentKey = `${HB.spec.occasion}/${HB.spec.scenery}/${HB.spec.character}`;
  const stray = Object.keys(HB.packs.moments).filter((k) => k !== momentKey);
  if (stray.length) fail(`js/packs/moments/ registered "${stray[0]}", expected "${momentKey}"`);
  HB.pack.moment = HB.packs.moments[momentKey] || null;
  if (HB.pack.moment) checkMoment(HB.pack.moment, momentKey);

  // A scenery or an occasion may add palette keys but never redefine one: sprites keep their colours.
  for (const kind of ["scenery", "occasion"]) {
    for (const [key, color] of Object.entries(HB.pack[kind].palette || {})) {
      if (key in HB.PALETTE) throw new Error(`${kind} "${HB.pack[kind].id}" redefines palette key "${key}"`);
      HB.PALETTE[key] = color;
    }
  }

  // These name palette keys, so they run once the scenery's own keys are in.
  HB.pack.material = resolveMaterial(HB.pack.scenery);
  checkCombo(HB.pack.occasion, HB.pack.character);
})(window.HB);
