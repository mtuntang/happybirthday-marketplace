/* ==========================================================================
   THE PARTY SCENE
   --------------------------------------------------------------------------
   Renders at a tiny logical resolution (LH = 120 px tall, width adapts to
   the screen) and lets the browser upscale by an integer factor with
   `image-rendering: pixelated` — so every sprite pixel is a crisp square.

   Simulation runs at a fixed 60 Hz step; sprite animation frames run at
   their own slower rates (6–10 fps) for that hand-animated feel.

   Sections:
     1. setup + helpers          5. character (state machine)
     2. state + layout           6. update
     3. background (baked)       7. render
     4. actions (pop, blow...)   8. input, loop, public API
   ========================================================================== */
(function (HB) {
  "use strict";

  /* ------------------------------------------------------------------ 1 */
  const P = HB.PALETTE, S = HB.SPRITES, draw = HB.draw, font = HB.font;
  const sfx = HB.audio.sfx;
  const params = HB.params || {};
  const ui = HB.ui || {};
  // the three packs the spec chose (see packs.js): who, what for, and where
  const { character, occasion, scenery: sceneryPack } = HB.pack;
  const A = character.anchors, voice = character.voice, copy = occasion.copy, flyer = occasion.flyer;
  const CS = character.sprites, OS = occasion.sprites;
  // the combo layers (see docs/architecture.md, "Combos"): the ground's rules, what the occasion wants, the combo's moment
  const MAT = HB.pack.material, MOMENT = HB.pack.moment;
  const INTENT = Object.freeze({ tone: (occasion.intent || {}).tone || "loud", pace: (occasion.intent || {}).pace ?? 1 });
  const PARTNER_ON = occasion.partner === true;

  const canvas = document.getElementById("stage");
  let ctx = canvas.getContext("2d"); // the stage, or for a moment the private canvas of a film (section 9)
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const LH = 120;              // logical WORLD height (fixed; everything is laid out in it)
  let SKY = 0;                 // extra sky rows above the world on tall (portrait) screens
  let CH = LH;                 // canvas height = LH + SKY
  // fingers are less precise than mice: grow tap boxes on touch screens
  const TOUCH = window.matchMedia("(pointer: coarse)").matches ? 3 : 0;
  let LW = 200;                // logical width (adapts to aspect ratio)
  const GROUND = LH - 20;      // first grass row
  const FEET = GROUND + 6;     // where things "stand"

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dot = (c, x, y, col) => { c.fillStyle = P[col] || col; c.fillRect(Math.round(x), Math.round(y), 1, 1); };
  function seeded(seed) { // mulberry32 — stable scenery across resizes
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const inBox = (x, y, bx, by, bw, bh) =>
    x >= bx - TOUCH && x < bx + bw + TOUCH && y >= by - TOUCH && y < by + bh + TOUCH;
  // What the engine adds on top of today's behaviour (prints, partner, material smoke) draws from this seeded
  // stream, never Math.random, so a card plays the same way twice.
  const prand = seeded(0x51ed27);
  const pr = (a, b) => a + prand() * (b - a);
  const ppick = (a) => a[(prand() * a.length) | 0];

  /* ------------------------------------------------------------------ 2 */
  // Which goals a card has, and their order, come from the packs (HB.pack.goals, see packs.js):
  // the occasion lists them, the character names its trick, and either may bring its own game.
  const TARGET = Object.freeze({ pop: 10, pet: 5, fw: 5, fetch: 3 }); // what the counting goals count to
  const IDLE_FIRST = 60, IDLE_EVERY = 30; // seconds without input before the `idle` event, then how often it repeats
  const ground = sceneryPack.ground;
  const goalCopy = copy.goals(character, TARGET, character.fetchName?.(ground) ?? "ball");
  const GOALS = HB.pack.goals.map((g) => {
    const text = g.kind === "game" ? g.def.goal(character, TARGET, ground) : g.kind === "trick" ? g.def.goal(TARGET, ground) : goalCopy[g.id];
    if (!text || !text.name || !text.desc) throw new Error(`goal "${g.id}" has no { name, desc } (occasion "${occasion.id}", character "${character.id}")`);
    return { id: g.id, ...text };
  });
  const HAS_FETCH = HB.pack.goals.some((g) => g.kind === "fetch"); // the built-in ball game

  const fetchBall = character.fetchBall?.(ground) ?? S.BALL;
  const nameOk = params.name && font.supports(params.name);
  const WISHES = copy.wishes(character, nameOk ? params.name : null, ground);

  const state = {
    t: 0, lastInput: 0,
    pops: 0, pets: 0, fireworks: 0,
    goals: new Set(),
    partyT: 0, autoFwT: 0,
    celebrated: false, legend: false, rewarded: false,
    fetches: 0,
    jetT: Infinity, // countdown to the next automatic flyby
    begun: false, beganAt: 0, // the title screen is gone: the partner walks in, the idle clock starts
    idleN: 0, hinted: false, momentFound: false, partnerPets: 0,
  };

  const balloons = [], particles = [], floaters = [], rockets = [];
  const paws = [], treats = [], banners = [], flyers = [];
  let candles = [], gifts = [];
  const L = {}; // layout: table, centerpiece, the character's walking range

  const hero = {
    x: 30, jy: 0, vy: 0, facing: 1, state: "idle",
    anim: 0, idleT: 3, blinkT: 3, happyT: 0, mouthT: 0,
    target: null, run: false, eatT: 0, zT: 0,
    bubble: null, bubbleT: 0, hat: occasion.hat, manual: 0,
    busyT: 0, stepFrame: -1, stepDist: 0, foot: 0, prevPace: 1, away: false,
  };
  const HERO_W = character.width;
  const heroY = (d = hero) => FEET - character.height + d.jy;
  const headX = (d = hero) => d.x + (d.facing > 0 ? A.head : HERO_W - A.head); // centre of the face

  // The partner: a second animal of the same character, in another coat (an occasion's `partner: true`).
  // It has the hero's fields, so the one drawing path serves both.
  const partnerCoat = { ...HB.DEFAULT_PARTNER_COAT, ...character.partnerCoat };
  const partnerLines = (character.voice && character.voice.partner) || {};
  const pn = !PARTNER_ON ? null : {
    x: -character.width - 6, jy: 0, vy: 0, facing: 1, state: "idle", present: false,
    anim: 0, idleT: 2, blinkT: 2.4, happyT: 0, mouthT: 0, target: null, run: false, busyT: 0,
    bubble: null, bubbleT: 0, hat: occasion.partnerHat || null,
    stepFrame: -1, stepDist: 0, foot: 0, prevPace: 1, away: false,
  };

  /* ---- engine events: env.on(name, fn). Handlers are notifications; the engine's own behaviour keeps running. ---- */
  const handlers = Object.fromEntries(HB.EVENTS.map((n) => [n, []]));
  function on(name, fn) {
    if (!handlers[name]) throw new Error(`env.on("${name}"): not an engine event (${HB.EVENTS.join(", ")})`);
    if (typeof fn !== "function") throw new Error(`env.on("${name}"): the handler must be a function`);
    handlers[name].push(fn);
    return () => { const i = handlers[name].indexOf(fn); if (i >= 0) handlers[name].splice(i, 1); }; // unsubscribe
  }
  function emit(name, e) {
    for (const fn of handlers[name].slice()) {
      try { fn(e); } catch (err) { console.error(`a "${name}" handler threw`, err); } // one pack's slip must not stop the party
    }
  }

  /* ---- the ground: footprints, falling things, digs (driven by the scenery's `material`) ---- */
  const prints = [], dropped = [];
  const PRINT_MAX = 320, DROPPED_MAX = 40;
  let printFlip = 0;
  function print(x, facing = 1) {
    if (MAT.prints === "none") return;
    printFlip ^= 1;
    prints.push({ x: Math.round(x), y: FEET + 1 + printFlip, f: facing < 0 ? -1 : 1, t: state.t, gone: -1 });
    if (prints.length > PRINT_MAX) prints.shift();
  }
  // how far a print has faded, 0 (fresh) to 1 (gone); a washed print goes in half a second
  const printFade = (p) => (p.gone >= 0 ? (state.t - p.gone) / 0.5 : (state.t - p.t) / MAT.printFadeS);
  function clearPrints(a, b) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    for (let i = prints.length - 1; i >= 0; i--) {
      const p = prints[i];
      if (p.x < lo || p.x > hi) continue;
      if (MAT.prints === "wash" && p.gone < 0) p.gone = state.t;
      else if (MAT.prints !== "wash") prints.splice(i, 1);
    }
  }
  on("step", (e) => { if (!e.hop) print(e.x + e.facing * (e.foot ? -3 : 3), e.facing); });
  on("land", (e) => { print(e.x - 3, e.facing); print(e.x + 3, e.facing); });

  // A thing meets the ground and the material decides what it does: stop (the engine's own), bounce, sink or roll.
  // Returns true when it comes to rest.
  function settle(o, rest) {
    o.y = rest;
    if (MAT.fall === "bounce" && Math.abs(o.vy) > 32) { o.vy *= -0.4; o.vx *= 0.7; return false; }
    o.vy = 0;
    if (MAT.fall !== "roll") o.vx = 0;
    return true;
  }
  // after it rests: a rolling thing runs out, a sinking one settles in (2 px)
  function slide(o, dt) {
    if (MAT.fall === "roll" && o.vx) {
      o.x = clamp(o.x + o.vx * dt, 2, LW - 12);
      o.vx *= Math.max(0, 1 - 3.5 * dt);
      if (Math.abs(o.vx) < 2) o.vx = 0;
    }
    if (MAT.fall === "sink" && (o.sink || 0) < 2) o.sink = Math.min(2, (o.sink || 0) + dt * 2.5);
  }
  // a sprite with its bottom `sink` rows hidden in the ground
  function drawSunk(grid, x, y, sink, opts) {
    if (!sink) { draw(ctx, grid, x, y, opts); return; }
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, LW, Math.round(y) + grid.length - Math.round(sink)); ctx.clip();
    draw(ctx, grid, x, y, opts);
    ctx.restore();
  }
  function dropItem(item) {
    if (!item || !Array.isArray(item.sprite)) throw new Error("env.ground.drop(item): item needs a sprite grid, x, y, vx and vy");
    const it = Object.assign({ kind: "item", vx: 0, vy: 0, life: Infinity, sink: 0, landed: false }, item);
    it.remove = () => { const i = dropped.indexOf(it); if (i >= 0) dropped.splice(i, 1); };
    dropped.push(it);
    if (dropped.length > DROPPED_MAX) dropped.shift();
    return it;
  }
  // the colours a dig kicks up: the material's own, else its prints, else its smoke, else the tap spark
  const sprayColors = () => MAT.colors || (MAT.printColor && [MAT.printColor]) || MAT.smoke.colors || [sceneryPack.tapSpark];
  function dig(x) {
    const SPRAY = sprayColors();
    for (let k = 0; k < 10; k++) {
      particles.push({ kind: "pix", x: x + pr(-3, 3), y: FEET + 2, vx: pr(-22, 22), vy: pr(-42, -18), g: 130, drag: 0.8, life: pr(0.4, 0.75), max: 0.75, color: ppick(SPRAY) });
    }
    sfx.play([{ noise: true, freq: 420, dur: 0.09, vol: 0.14, q: 0.8 }]);
    const loot = MAT.dig ? MAT.dig(env, x) : null;
    if (!loot) return null;
    if (!Array.isArray(loot.sprite) || typeof loot.name !== "string") throw new Error(`material "${MAT.id}".dig must return { sprite, name, sound? } or null`);
    if (loot.sound) sfx.play(loot.sound);
    return loot;
  }

  // What a pack's runtime sees of the world: the scenery, every game and the character's reactions
  // get this one object. LW, SKY and the layout change on resize, so they are getters.
  // The hero is read-only here, plus the two things a game may ask of it.
  /* ---- the film (section 9): the party drawn as frame i of n. `film` is null in live play, where a clock is just a clock.
     `beat(rate, cycle, clock)` is every animation's one way to read time: how far it has got at `clock * rate`, in units where
     `cycle` is one whole round (1 for a flicker that steps every beat, 2 for one that goes on and off, TAU for a sine).
     In a film it is the same animation going round a whole number of times in n frames, so frame n is frame 0. ---- */
  const TAU = Math.PI * 2;
  const FAST = 4; // the most a thing may speed up to come round once in a short film
  let film = null; // { i, n, phase, span } while a film is being drawn
  function beat(rate, cycle = 1, clock = state.t) {
    if (!film) return clock * rate;
    // `clock * rate` stays what the live party had (a thing's own start, its place in a crowd), and the film's turn is added to it
    const live = (Math.abs(rate) * film.span) / cycle; // the rounds the live speed would make in the film
    if (live < 1 / FAST) return clock * rate; // it would have to race to come round once: it stands still instead
    const rounds = Math.max(1, Math.round(live)); // the nearest whole number of rounds to the live speed
    return clock * rate + (rate < 0 ? -1 : 1) * rounds * cycle * film.phase;
  }

  /**
   * Things that fall (flakes, petals, specks) at about their live pace. A thing that fell the whole height in a short loop
   * would race, so the fall is cut into `size` equal stretches: a chain is one thing seen `size` times, a stretch apart, and each
   * falls to where the next began. They leave at the bottom and come in at the top, out of sight, and drift a little sideways from
   * one stretch to the next. `items()` is the live array of { x, y, vy, ... }, `group(p)` names the kind of each (null: not one
   * of these), and things of a kind share a pace. Spare ones are added to the array for the film and taken away again by `end()`.
   * `place(p, proto, x, y)` sets what a frame needs on `p`; `proto` is the chain's first thing, whose look the others copy.
   */
  function faller(items, group = () => "") {
    let kept = null, chains = null;
    return {
      place(place) {
        const f = env.film, parts = items(), top = -env.SKY - 2, height = env.LH + 2 - top;
        if (!kept) {
          kept = parts.map((p) => ({ ...p }));
          chains = [];
          const classes = new Map();
          kept.forEach((p, k) => { const g = group(p); if (g !== null) classes.set(g, [...(classes.get(g) || []), k]); });
          let seed = 31;
          for (const list of classes.values()) {
            const pace = list.reduce((sum, k) => sum + kept[k].vy, 0) / list.length;
            const size = Math.max(1, Math.round(height / (pace * f.span))), per = Math.max(Math.round(list.length / size), Math.round(env.LW / 30));
            const r = env.seeded(seed++), pool = list.map((k) => parts[k]);
            for (let j = 0; j < per; j++) {
              const proto = kept[list[j % list.length]], members = [];
              for (let c = 0; c < size; c++) members.push(pool.length ? pool.shift() : parts[parts.push({ ...proto }) - 1]);
              chains.push({ proto, members, gap: height / size, x0: ((j + r()) * env.LW) / per, y0: r() * height, u: members.map((_, c) => (c ? r() * 12 - 6 : 0)) });
            }
            for (const spare of pool) spare.y = -999; // more of them than the film needs: the rest wait out of sight
          }
        }
        for (const { proto, members, gap, x0, y0, u } of chains) {
          members.forEach((p, c) => place(p, proto, x0 + u[c] + (u[(c + 1) % u.length] - u[c]) * f.phase, top + ((((y0 + (c + f.phase) * gap) % height) + height) % height)));
        }
      },
      end() { if (kept) { const parts = items(); parts.length = kept.length; parts.forEach((p, k) => Object.assign(p, kept[k])); } kept = chains = null; },
    };
  }

  const env = Object.freeze({
    get LW() { return LW; }, get SKY() { return SKY; },
    beat, faller, TAU, get film() { return film; }, // film: null in live play, else { i, n, phase 0-1, span seconds }
    occasion: occasion.id, // a scenery dresses itself for the occasion (its `moods` table)
    LH, GROUND, FEET, REDUCED, TARGET, state, P, draw, dot, rand, pick, seeded, clamp, inBox,
    particles, sfx, floatText, burst, rebake: bakeBackground,
    // a pack's own goals: a typo should fail loudly, not leave the reward out of reach
    unlock(id) { if (!GOALS.some((g) => g.id === id)) throw new Error(`unlock("${id}"): not a goal of this card`); unlock(id); },
    say, hearts, banner,
    get table() { return L.table; }, get centerpiece() { return L.centerpiece; },
    hero: Object.freeze({
      get x() { return hero.x; }, get y() { return heroY(); }, get headX() { return headX(); }, get facing() { return hero.facing; }, get state() { return hero.state; },
      width: HERO_W, walkTo, jump,
      say,                                                          // a speech bubble (no voice sound)
      face(dir) { if (hero.state !== "sleep") hero.facing = dir < 0 ? -1 : 1; },
      get away() { return hero.away; },
      hide(on) { hero.away = !!on; },                               // off the stage: not drawn, not tappable (the reward's print brings it back)
      busy(seconds) { hero.busyT = Math.max(0, seconds); },         // no idle wander or nap for this long: the pack is choreographing
    }),
    // events, the ground, who is here with the hero and what the occasion wants (docs/architecture.md, "Combos")
    on,
    ground: Object.freeze({ material: MAT, dig, drop: dropItem, print, clearPrints }),
    get partner() { return partnerApi; },
    intent: INTENT,
    momentFound() { state.momentFound = true; }, // the player found this combo's moment: no hint for it
  });
  const partnerApi = !pn ? null : Object.freeze({
    get x() { return pn.x; }, get y() { return heroY(pn); }, get headX() { return headX(pn); }, get facing() { return pn.facing; }, get state() { return pn.state; },
    get present() { return pn.present; },
    width: HERO_W,
    walkTo(x, run) { if (pn.present && pn.state !== "sleep") { pn.target = clamp(x, L.heroMin, L.heroMax); pn.run = !!run; if (pn.state !== "jump") pn.state = "walk"; } },
    jump() { if (pn.present && pn.state !== "jump") { pn.state = "jump"; pn.vy = -75; } },
    say(text, dur = 1.2) { if (!openingShowing()) { pn.bubble = text; pn.bubbleT = dur; } },
    face(dir) { if (pn.state !== "sleep") pn.facing = dir < 0 ? -1 : 1; },
    busy(seconds) { pn.busyT = Math.max(0, seconds); },
    get away() { return pn.away; },
    hide(on) { pn.away = !!on; },
  });
  const scenery = sceneryPack.create(env);

  // A pack's own code shares the scenery's shape. A misspelt hook would never run, so name it at boot.
  function checkRuntime(what, obj, allowed, needs) {
    if (!obj || typeof obj !== "object") throw new Error(`${what}: create(env) must return an object`);
    for (const k of Object.keys(obj)) if (!allowed.includes(k)) throw new Error(`${what}: unknown hook "${k}" (allowed: ${allowed.join(", ")})`);
    for (const k of Object.keys(obj)) if (typeof obj[k] !== "function") throw new Error(`${what}: "${k}" must be a function`);
    if (needs && typeof obj[needs] !== "function") throw new Error(`${what}: create(env) must return a next() that gives the point to tap, or null`);
    return obj;
  }
  // the games of this card: the occasion's own and the character's trick, in goal order
  const games = HB.pack.goals.filter((g) => g.kind === "game" || g.kind === "trick").map((g) => ({
    id: g.id,
    game: checkRuntime(`${g.kind === "game" ? "occasion" : "character"} game "${g.id}"`, g.def.create(env), HB.GAME_KEYS, "next"),
  }));
  // this combo's own moment, if it has one: it runs like a game, but it is never a goal and needs no next()
  const moment = MOMENT ? checkRuntime(`moment "${MOMENT.id}"`, MOMENT.create(env), [...HB.GAME_KEYS, "drawOverlay"]) : null;
  // the character's reactions: optional, absent hooks leave today's behaviour alone
  const reactions = character.create
    ? checkRuntime(`character "${character.id}"`, character.create(env), HB.REACTION_KEYS)
    : {};
  const gait = { ...HB.DEFAULT_GAIT, ...character.gait, period: { ...HB.DEFAULT_GAIT.period, ...(character.gait && character.gait.period) } };
  // the walking pace this step frame, so a hopper can rest on the ground between hops
  const gaitPace = (d) => gait.speed[Math.floor(d.anim / (d.run ? gait.period.run : gait.period.walk)) % gait.speed.length];
  // A hopper (a gait with rest frames) lands once per hop; a walker puts a foot down about every 4 px.
  const HOPPER = gait.speed.some((v) => v === 0);
  function footfall(d, who, moved) {
    const f = Math.floor(d.anim / (d.run ? gait.period.run : gait.period.walk));
    d.stepDist += moved;
    if (f === d.stepFrame) return;
    d.stepFrame = f;
    const pace = gait.speed[f % gait.speed.length], was = d.prevPace;
    d.prevPace = pace;
    if (HOPPER ? !(pace === 0 && was > 0) : d.stepDist < 4) return;
    d.stepDist = 0;
    d.foot ^= 1;
    const x = d.x + HERO_W / 2;
    emit("step", { x, facing: d.facing, foot: d.foot, who, hop: HOPPER });
    if (HOPPER) emit("land", { x, facing: d.facing, who });
  }
  // this combo's moment hint: shown once, when the world has been quiet for a minute and nobody found the moment yet
  on("idle", () => {
    if (state.hinted || state.momentFound || !MOMENT || !MOMENT.hint || !ui.showHint) return;
    state.hinted = true;
    ui.showHint(MOMENT.hint);
  });

  function layout() {
    L.table = { x: LW - 36 - 6, y: FEET - 12 };
    L.centerpiece = occasion.centerpiece.layout(L.table);
    // A pair stands on either side of the middle, leaving its central 48 pixels clear. The partner
    // stops short of the table, so on a narrow phone card it does not stand on the presents.
    if (pn) {
      L.heroSpot = Math.round(LW / 2) - HERO_W - 24;
      L.partnerSpot = Math.min(Math.round(LW / 2) + 24, L.table.x - HERO_W - 2);
    }
    L.heroMin = 2;
    L.heroMax = LW - (HERO_W + 2);

    const giftDefs = occasion.gifts.map((def) => ({ def, kind: def.kind, sw: def.swaps, x: def.x(L.table, LW) }));
    if (!gifts.length) {
      gifts = giftDefs.map((g) => ({ ...g, y: FEET - 11 + (occasion.giftOffsetY || 0), open: false, lid: null }));
    } else {
      gifts.forEach((g, i) => { g.x = giftDefs[i].x; });
    }
    buildCandles();
    scenery.layout();
    if (moment && moment.layout) moment.layout();
    for (const { game } of games) if (game.layout) game.layout();
    if (pn) {
      if (pn.arriving) pn.target = L.partnerSpot;
      else pn.x = Math.min(pn.x, L.heroMax);
    }

    hero.x = clamp(hero.x, L.heroMin, L.heroMax);
    bakeBackground();
  }

  function buildCandles() {
    const prev = candles;
    candles = occasion.centerpiece.candles(params.age, L.centerpiece.anchor);
    candles.forEach((c, i) => { if (prev[i]) c.lit = prev[i].lit; c.ph = Math.random() * 3; });
  }

  /* ------------------------------------------------------------------ 3 */
  const bg = document.createElement("canvas");
  function bakeBackground() {
    bg.width = LW; bg.height = LH;
    scenery.bake(bg.getContext("2d"));
  }

  /* ------------------------------------------------------------------ 4 */
  function burst(x, y, n, opts = {}) {
    for (let i = 0; i < n; i++) {
      const a = opts.angle != null ? opts.angle + rand(-opts.spread, opts.spread) : rand(0, Math.PI * 2);
      const sp = rand(opts.min || 15, opts.max || 50);
      particles.push({
        kind: "confetti", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 20),
        g: 60, drag: 1.5, life: rand(1.6, 2.6), max: 2.6, color: pick(opts.colors || HB.CONFETTI), ph: rand(0, 6),
      });
    }
  }

  function floatText(text, x, y, color = "W", opts = {}) {
    floaters.push({ text, x, y, vy: opts.vy || -14, life: opts.life || 1.6, max: opts.life || 1.6, color, scale: opts.scale || 1 });
  }
  function hearts(x, y, n = 3) {
    for (let i = 0; i < n; i++) floaters.push({ sprite: S.HEART, x: x + rand(-6, 6), y: y + rand(-2, 2), vy: rand(-16, -10), life: 1.2 + i * 0.15, max: 1.4 });
  }
  /** Queue a banner. Give the returned banner a `then` and it is called once the banner has played to its end. */
  function banner(text, color = "Y", dur = 2.4, big = false) {
    const b = { text, color, t: 0, dur, big, then: null };
    banners.push(b);
    if (ui.announce) ui.announce(text.replace(/\*/g, "").trim());
    return b;
  }
  /* The sender's opening line (spec.message.line, "" for none) is the hero's bubble while it shows, held up with an
     infinite timer until ui.js ends it. Bubbles the player did not just cause (idle chatter, a remark on a flyby, the
     partner's hello) wait their turn; a reaction to a tap replaces it. */
  const OPENING = params.line || "";
  const openingShowing = () => !!OPENING && hero.bubble === OPENING && hero.bubbleT > 0;
  const justTapped = () => state.lastInput > 0 && state.t - state.lastInput < 0.3;
  function say(text, dur = 1.1) {
    if (openingShowing() && !justTapped()) return;
    hero.bubble = text; hero.bubbleT = dur;
  }

  /** Open the reward. The print copies the stage, so no banner may be across it. */
  function openReward() {
    banners.length = 0;
    if (ui.unlockReward) ui.unlockReward();
  }

  /** Earn a goal. Returns true when it was the last one: the finish then starts at once, and the reward follows the celebration. */
  function unlock(id) {
    // A built-in still counts on a card whose occasion left its goal out (balloons pop, the sky sparkles):
    // reaching its target there unlocks nothing.
    const g = GOALS.find((x) => x.id === id);
    if (!g || state.goals.has(id)) return false;
    state.goals.add(id);
    const finishing = state.goals.size === GOALS.length && !state.rewarded;
    // The last goal gives way to the celebration: a banner still queued from an earlier goal must not hold it back,
    // and the goal's own line would only play ahead of it (the goals sheet shows the star).
    if (finishing) banners.length = 0; else banner(`* ${g.name} *`, "Y", 2.6);
    sfx.unlock();
    if (ui.updateGoals) ui.updateGoals(GOALS, state.goals);
    if (!finishing) return false;
    state.rewarded = true;
    state.legend = true;
    party(8);
    // The wish has its own celebration (celebrate() below), which opens the card and then the reward.
    if (id !== "wish") banner("REWARD UNLOCKED!", "p", 3.5, true).then = openReward;
    return true;
  }

  function spawnBalloon(opts = {}) {
    const ramps = Object.keys(HB.BALLOON_RAMPS);
    const gold = !opts.color && Math.random() < 0.08;
    const ramp = gold ? HB.BALLOON_RAMPS.yellow : HB.BALLOON_RAMPS[opts.color || pick(ramps)];
    balloons.push({
      x: opts.x != null ? opts.x : rand(4, LW - 13),
      y: opts.y != null ? opts.y : (REDUCED ? rand(20, 70) : LH + rand(4, 40)),
      vy: rand(-13, -7), ph: rand(0, 6), gold,
      sw: { a: ramp[0], b: ramp[1], c: ramp[2] }, ambient: opts.ambient !== false,
    });
  }

  function popBalloon(b) {
    const i = balloons.indexOf(b);
    if (i < 0) return;
    balloons.splice(i, 1);
    const bx = b.x + Math.sin(state.t * 1.2 + b.ph) * 2;
    particles.push({ kind: "sprite", grid: S.POP, x: bx, y: b.y, life: 0.15, max: 0.15 });
    for (let k = 0; k < 8; k++) {
      const a = rand(0, Math.PI * 2);
      particles.push({ kind: "pix", x: bx + 4, y: b.y + 4, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30, g: 120, drag: 2, life: 0.8, max: 0.8, color: pick([b.sw.a, b.sw.b]) });
    }
    sfx.pop();
    state.pops++;
    if (b.gold) {
      floatText("JACKPOT!", bx + 4, b.y, "Y", { scale: 1, life: 2 });
      burst(bx + 4, b.y + 4, 30, { colors: ["Y", "O", "W"] });
      for (let k = 0; k < 3; k++) setTimeout(() => launch(rand(20, LW - 20), rand(14, 40)), k * 250);
    } else {
      floatText(pick(WISHES), bx + 4, b.y, pick(["W", "Y", "C", "p", "L"]));
    }
    if (state.pops >= TARGET.pop) unlock("pop");
    if (hero.state === "idle" && Math.abs(bx - hero.x - 12) < 40 && Math.random() < 0.5) {
      hero.facing = bx > hero.x + 12 ? 1 : -1;
      speak(voice.alert);
    }
    if (b.ambient && !REDUCED) setTimeout(() => spawnBalloon(), rand(800, 3000) / INTENT.pace);
  }

  function launch(tx, ty, rampName) {
    const ramp = HB.FIRE_RAMPS[rampName || pick(Object.keys(HB.FIRE_RAMPS))];
    rockets.push({ x: tx + rand(-6, 6), sx: tx, y: GROUND + 2, tx, ty, ramp });
    sfx.launch();
  }
  function explode(r) {
    sfx.boom();
    const n = 34;
    const ring = Math.random() < 0.5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.08, 0.08);
      const sp = ring ? rand(30, 36) : rand(8, 38);
      particles.push({ kind: "spark", layer: "sky", x: r.tx, y: r.ty, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 22, drag: 1.4, life: rand(1, 1.6), max: 1.6, ramp: r.ramp, trail: [] });
    }
    particles.push({ kind: "flash", layer: "sky", x: r.tx, y: r.ty, life: 0.1, max: 0.1 });
    if (hero.state === "idle" && Math.random() < 0.3) speak(pick(voice.fireworks));
  }

  function blowCandle(c) {
    if (!c || !c.lit) return false;
    c.lit = false;
    candleSmoke(c);
    sfx.fizz();
    const all = candles.every((x) => !x.lit);
    emit("candleOut", { candle: c, index: candles.indexOf(c), all });
    if (all) setTimeout(celebrate, 400);
    return true;
  }
  // The ground's breath on the candle smoke: grey smoke (the engine's own), seed fluff, flakes, or wisps blown away.
  function candleSmoke(c) {
    const x = c.x + c.w / 2, y = c.y - 2, m = MAT.smoke;
    if (m.kind === "smoke") {
      for (let k = 0; k < 6; k++) {
        particles.push({ kind: "smoke", x, y, vx: rand(-2, 4), vy: rand(-14, -8), g: 0, drag: 0.5, life: rand(1, 1.8), max: 1.8, ph: rand(0, 6) });
      }
      return;
    }
    const away = c.x > LW / 2 ? -1 : 1; // drift toward the roomier side
    for (let k = 0; k < 7; k++) {
      const w = { kind: "wisp", style: m.kind, colors: m.colors, x: x + pr(-1, 1), y, ph: pr(0, 6) };
      if (m.kind === "fluff") Object.assign(w, { vx: pr(-4, 4), vy: pr(-13, -6), g: 0, drag: 0.35, life: pr(2, 3.2), sway: 9 });
      else if (m.kind === "flake") Object.assign(w, { vx: pr(-6, 6), vy: pr(-16, -9), g: 16, drag: 0.8, life: pr(2.2, 3.4), sway: 5 });
      else Object.assign(w, { vx: away * pr(10, 22), vy: pr(-9, -3), g: 0, drag: 0.1, life: pr(1.6, 2.6), sway: 3 });
      w.max = w.life;
      particles.push(w);
    }
  }
  function wind() {
    for (let k = 0; k < 10; k++) {
      particles.push({ kind: "pix", x: L.centerpiece.anchor.x - rand(20, 40), y: L.centerpiece.anchor.y - rand(2, 14), vx: rand(60, 90), vy: rand(-4, 4), g: 0, drag: 0, life: 0.6, max: 0.6, color: pick(["W", "g"]) });
    }
  }
  function blowAll() {
    const lit = candles.filter((c) => c.lit);
    if (!lit.length) { banner(copy.allOut, "W", 1.6); return; }
    sfx.blow();
    wind();
    lit.forEach((c, i) => setTimeout(() => blowCandle(c), 120 + i * 110));
  }
  function relight() {
    candles.forEach((c) => { c.lit = true; });
    gifts.forEach((g) => { g.open = false; g.lid = null; });
    state.celebrated = false;
    sfx.relight();
    banner(copy.relit, "p", 1.6);
  }

  function celebrate() {
    if (state.celebrated) return;
    state.celebrated = true;
    const finishing = unlock("wish");
    const cheer = banner(copy.celebrate, "p", 3, true);
    party(6);
    burst(4, FEET, 40, { angle: -Math.PI / 3, spread: 0.4, min: 50, max: 90, up: 0 });
    burst(LW - 4, FEET, 40, { angle: -Math.PI * 2 / 3, spread: 0.4, min: 50, max: 90, up: 0 });
    if (!HB.audio.isMuted()) HB.audio.playSong();
    setTimeout(flyby, 1200);
    // The wish card follows the cheer. When the wish was the last goal the reward comes behind the card (one dialog at a time).
    if (finishing) cheer.then = () => { if (ui.openCard) ui.openCard(); openReward(); };
    else setTimeout(() => ui.openCard && ui.openCard(), 4200);
  }
  function party(sec) {
    state.partyT = Math.max(state.partyT, sec);
    state.autoFwT = 0;
  }

  function openGift(g) {
    if (g.open) return;
    g.open = true;
    g.lid = { x: g.x, y: g.y, vx: rand(-25, 25), vy: -70, rot: 0 };
    sfx.unwrap();
    burst(g.x + 5, g.y + 4, 16, { up: 40 });
    if (g.kind === "treat") {
      treats.push({ x: g.x + 2, y: g.y - 2, vx: rand(-30, -15), vy: -60, landed: false });
    } else if (g.kind === "hat") {
      flyers.push({ def: g.def, x: g.x + 2, y: g.y - 4, t: 0, dur: 1.1 });
    } else {
      for (let i = 0; i < 6; i++) spawnBalloon({ x: g.x + rand(-6, 6), y: g.y - i * 4, ambient: false });
    }
    floatText(g.def.text(character), g.x + 5, g.y - 8, g.def.color);
    emit("giftOpen", { gift: g, kind: g.kind, x: g.x + 5, y: g.y + 4 });
    if (gifts.every((x) => x.open)) unlock("gifts");
  }

  /* ---- flyby: the occasion's flyer tows a banner, leaves a pastel trail,
     does a barrel roll when clicked ---- */
  const JET_W = flyer.w, JET_H = flyer.h, ROLL_T = 0.9;
  let jet = null;
  function flyby() {
    if (jet) return false;
    const dir = Math.random() < 0.7 ? 1 : -1;
    const text = copy.flyerText(nameOk ? params.name : null);
    const bw = font.measure(text) + 10;
    const speed = 62;
    jet = {
      dir, text, bw, speed, t: 0, roll: 0, noticed: false,
      x: dir > 0 ? -JET_W - 2 : LW + 2,
      y: rand(18, 34) - Math.round(SKY * 0.5), // use the extra sky on tall screens
    };
    sfx.flyer(clamp((LW + JET_W * 2) / speed, 2.5, 5));
    jet.passT = 0;
    emit("flyby", { phase: "enter", x: jet.x + JET_W / 2, y: jet.y + JET_H / 2, dir });
    return true;
  }
  function rollJet() {
    if (!jet || jet.roll > 0) return;
    jet.roll = ROLL_T;
    sfx.roll();
    floatText(copy.barrelRoll, jet.x + JET_W / 2, jet.y + JET_H + 3, "Y", { vy: 6 });
    if (hero.state === "idle" || hero.state === "walk") speak(pick(voice.jetRoll));
    unlock("topgun");
  }
  function updateJet(dt) {
    if (!jet) {
      if (!REDUCED || state.jetT < 30) {
        state.jetT -= dt;
        if (state.jetT <= 0) { flyby(); state.jetT = REDUCED ? Infinity : rand(45, 75); }
      }
      return;
    }
    const j = jet;
    j.t += dt;
    const boost = j.roll > 0 ? 1.6 : 1;
    j.x += j.dir * j.speed * boost * dt;
    j.y += Math.cos(j.t * 2) * 3 * dt;
    if (j.roll > 0) j.roll = Math.max(0, j.roll - dt);
    // pastel smoke trail from the nozzles
    if (!REDUCED && Math.random() < dt * 40) {
      const nx = j.dir > 0 ? j.x : j.x + JET_W;
      particles.push({ kind: "puff", layer: "sky", x: nx - j.dir * 3, y: j.y + flyer.nozzle.y + 0.5 + rand(-1, 1), vx: -j.dir * 6, vy: rand(-2, 2), g: 0, drag: 1, life: 1.3, max: 1.3, color: pick(flyer.trail) });
    }
    // the character notices it going overhead
    if (!j.noticed && Math.abs(j.x + JET_W / 2 - (hero.x + HERO_W / 2)) < 16) {
      j.noticed = true;
      if (hero.state === "idle" || hero.state === "walk") { hero.facing = j.dir; speak(pick(voice.jetPass)); }
    }
    // "pass": about 15 times a second while the flyer is over the screen
    const cx = j.x + JET_W / 2;
    if (cx > 0 && cx < LW) {
      j.passT -= dt;
      if (j.passT <= 0) { j.passT = 1 / 15; emit("flyby", { phase: "pass", x: cx, y: j.y + JET_H / 2, dir: j.dir, roll: j.roll > 0 }); }
    }
    const tail = j.dir > 0 ? j.x - 12 - j.bw : j.x + JET_W + 12 + j.bw;
    if ((j.dir > 0 && tail > LW + 2) || (j.dir < 0 && tail < -2)) {
      jet = null;
      emit("flyby", { phase: "exit", x: cx, y: j.y + JET_H / 2, dir: j.dir });
    }
  }

  const bannerBufs = new Map();
  function bannerBuf(text, w) {
    let c = bannerBufs.get(text);
    if (c) return c;
    // a bar of 11 rows; accents over the letters (or a hook under them) make it taller, so the text stays at the same row
    const { up, down } = font.extent(text), h = 11 + up + down;
    c = document.createElement("canvas");
    c.width = w; c.height = h;
    const x = c.getContext("2d");
    const st = flyer.banner;
    x.fillStyle = P[st.edge]; x.fillRect(0, 0, w, h);
    x.fillStyle = P[st.fill]; x.fillRect(1, 1, w - 2, h - 2);
    x.fillStyle = P[st.trim]; x.fillRect(1, 1, w - 2, 1); x.fillRect(1, h - 2, w - 2, 1);
    font.text(x, text, Math.floor(w / 2), 3 + up, { color: st.ink, outline: null, align: "center" });
    bannerBufs.set(text, c);
    return c;
  }

  function renderJet() {
    if (!jet) return;
    const j = jet, t = state.t;
    const x = Math.round(j.x), y = Math.round(j.y);

    // tow rope + waving banner (drawn in 1px columns offset by a sine wave)
    const gap = 12;
    const bx = j.dir > 0 ? x - gap - j.bw : x + JET_W + gap;
    const by = y + flyer.tow.bannerY;
    const rx0 = j.dir > 0 ? x : x + JET_W - 1;
    const rx1 = j.dir > 0 ? bx + j.bw : bx - 1;
    for (let i = 0; i <= gap; i++) {
      const k = i / gap;
      dot(ctx, rx0 + (rx1 - rx0) * k, y + flyer.tow.y + (by + 5 - (y + flyer.tow.y)) * k + Math.sin(k * Math.PI) * 1.5, flyer.tow.rope);
    }
    const buf = bannerBuf(j.text, j.bw), lift = font.extent(j.text).up;
    for (let i = 0; i < j.bw; i++) {
      const fromRope = j.dir > 0 ? j.bw - i : i; // wave grows away from the rope
      const off = REDUCED ? 0 : Math.round(Math.sin(t * 7 - fromRope * 0.3) * Math.min(1, fromRope / 20));
      ctx.drawImage(buf, i, 0, 1, buf.height, bx + i, by + off - lift, 1, buf.height);
    }

    // afterburner flicker behind the nozzles
    const fl = Math.floor(t * 20) % 3;
    const len = (j.roll > 0 ? 5 : 2) + fl;
    for (let i = 1; i <= len; i++) {
      const fx = j.dir > 0 ? x - i : x + JET_W - 1 + i;
      const col = flyer.flame[Math.min(i, flyer.flame.length) - 1];
      dot(ctx, fx, y + flyer.nozzle.y, col);
      if (i < len - 1) dot(ctx, fx, y + flyer.nozzle.y + 1, col === "W" ? "Y" : col);
    }

    // the jet itself; a barrel roll squashes it vertically through +1 .. -1
    const img = HB.compileSprite(flyer.sprite);
    const sy = j.roll > 0 ? Math.cos((1 - j.roll / ROLL_T) * Math.PI * 2) : 1;
    const h = Math.max(1, Math.round(JET_H * Math.abs(sy)));
    ctx.save();
    ctx.translate(j.dir > 0 ? x : x + JET_W, y + Math.round((JET_H - h) / 2) + (sy < 0 ? h : 0));
    ctx.scale(j.dir, sy < 0 ? -1 : 1);
    ctx.drawImage(img, 0, 0, JET_W, JET_H, 0, 0, JET_W, h);
    ctx.restore();
  }

  /* ------------------------------------------------------------------ 5 */
  function speak(text) {
    hero.mouthT = 0.35;
    say(text);
    sfx.voice();
  }
  function pat() {
    if (hero.state === "sleep") {
      hero.state = "idle";
      say(voice.alert, 0.8);
      sfx.alert();
      jump();
      return;
    }
    state.pets++;
    hero.happyT = 1.6;
    // A character's onPet returning true plays its own reaction instead of the hearts, line and hop.
    if (!(reactions.onPet && reactions.onPet(state.pets) === true)) {
      hearts(headX(), heroY() + A.hearts.dy, 3);
      if (Math.random() < 0.5) speak(pick(voice.pet));
      jump();
    }
    emit("pet", { count: state.pets, who: "hero" });
    if (state.pets >= TARGET.pet) unlock("pet");
  }
  function patPartner() {
    const d = pn;
    state.partnerPets++;
    d.happyT = 1.6;
    hearts(headX(d), heroY(d) + A.hearts.dy, 3); // hearts only: no hop, no line, no goal
    emit("pet", { count: state.partnerPets, who: "partner" });
  }
  function jump() {
    if (hero.state === "jump" || hero.state === "eat") return;
    hero.state = "jump";
    hero.vy = -75;
    sfx.jump();
  }
  /* While the reward's print is open the pets pose for it: they stay on their spots, facing the same way, and may breathe,
     wag, blink, talk and hop there. A moving print has to end where it began, and a pet that wandered off cannot. Packs may
     still ask for a walk or a nap; it is undone here, after everyone had their say, so none of them needs to know. */
  let posing = false;
  function holdPose() {
    const still = (d, x, facing) => {
      d.x = x; d.facing = facing; d.target = null; d.away = false;
      if (d.state === "walk" || d.state === "sleep") d.state = "idle";
    };
    still(hero, pn ? L.heroSpot : Math.round(LW * 0.3), 1);
    if (pn && pn.present) { pn.arriving = false; still(pn, L.partnerSpot, -1); }
  }
  function walkTo(x, run) {
    if (hero.state === "sleep" || hero.state === "eat") return;
    hero.target = clamp(x, L.heroMin, L.heroMax);
    hero.run = !!run;
    if (hero.state !== "jump") hero.state = "walk";
  }

  /* ---- fetch: tap the ball, the character chases it, carries it back, drops it.
     ball.x/y is the sprite's top-left; it rests with its bottom on FEET. */
  const BALL_R = FEET - 5;
  const ball = { x: 0, y: BALL_R, vx: 0, vy: 0, state: "rest", chase: false, home: 0 };
  // where the mouth is, in world x, for the way the character is facing
  const mouthX = () => hero.x + (hero.facing > 0 ? A.mouth.right : A.mouth.left);
  function throwBall() {
    if (ball.state !== "rest") return;
    if (hero.state === "sleep") { hero.state = "idle"; say(voice.alert, 0.8); sfx.alert(); }
    if (hero.state === "eat") return;
    const cx = ball.x + 2;
    const dir = cx < LW / 2 ? 1 : -1;            // throw toward the roomier side
    ball.vx = dir * rand(75, 105);
    ball.vy = rand(-95, -75);
    ball.state = "fly";
    ball.chase = true;
    ball.home = clamp(hero.x, L.heroMin, L.heroMax);
    sfx.jump();
    if (hero.state === "idle" || hero.state === "walk") speak(pick(voice.throw));
  }
  function updateBall(dt) {
    if (ball.state !== "fly") return;
    ball.vy += 240 * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.x < 2) { ball.x = 2; ball.vx = Math.abs(ball.vx) * 0.6; }
    if (ball.x > LW - 7) { ball.x = LW - 7; ball.vx = -Math.abs(ball.vx) * 0.6; }
    if (ball.y >= BALL_R) {
      ball.y = BALL_R;
      if (Math.abs(ball.vy) > 25) { ball.vy *= -0.45; ball.vx *= 0.75; sfx.click(); }
      else { ball.vy = 0; ball.vx *= 0.85; if (Math.abs(ball.vx) < 4) { ball.vx = 0; ball.state = "rest"; } }
    }
  }
  function dropBall() {
    ball.state = "rest";
    ball.x = clamp(mouthX() - 2, 2, LW - 7);
    ball.y = pn ? FEET + 5 : BALL_R;
    state.fetches++;
    hero.happyT = 2;
    hearts(headX(), heroY() + A.hearts.dy, 3);
    speak(state.fetches >= TARGET.fetch ? voice.fetchMany : voice.fetchAgain);
    floatText(`FETCH x${state.fetches}`, ball.x + 2, ball.y - 10, "L");
    if (state.fetches >= TARGET.fetch) unlock("fetch");
  }

  function updateHero(dt) {
    const d = hero;
    d.anim += dt;
    d.blinkT -= dt;
    if (d.blinkT < -0.12) d.blinkT = rand(2, 5);
    d.happyT = Math.max(0, d.happyT - dt);
    d.mouthT = Math.max(0, d.mouthT - dt);
    d.bubbleT = Math.max(0, d.bubbleT - dt);
    d.busyT = Math.max(0, d.busyT - dt);

    const kdir = d.away ? 0 : (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
    if (kdir && d.state !== "eat") {
      if (d.state === "sleep") { pat(); return; }
      d.manual = kdir;
      d.facing = kdir;
      d.target = null;
      if (d.state === "idle") d.state = "walk";
    } else d.manual = 0;

    const nearestTreat = () => treats.filter((t) => t.landed).sort((a, b) => Math.abs(a.x - d.x) - Math.abs(b.x - d.x))[0];

    switch (d.state) {
      case "idle": {
        if (ball.state === "held") { dropBall(); break; }
        if (ball.chase) { walkTo(ball.x, true); d.state = "walk"; break; }
        const t = nearestTreat();
        if (t) { walkTo(t.x - A.treatStop, true); break; }
        if (REDUCED || d.busyT > 0) break; // no automatic wandering, party hops or naps
        if (state.partyT > 0 && Math.random() < dt * 2) { jump(); break; }
        d.idleT -= dt;
        if (d.idleT <= 0) {
          d.idleT = rand(3, 7);
          const r = Math.random();
          if (posing) { if (r < 0.5) { hero.state = "jump"; hero.vy = -75; } else if (r < 0.8) speak(pick(voice.idle)); }
          else if (reactions.onIdle && reactions.onIdle() === true) { /* the pack took this idle moment */ }
          else if (r < 0.55) walkTo(pn ? rand(72, L.heroSpot) : rand(L.heroMin, L.heroMax - 30));
          else if (r < 0.8) speak(pick(voice.idle));
          else d.facing *= -1;
        }
        if (state.t - state.lastInput > 22 && state.partyT <= 0) {
          d.state = "sleep";
          d.zT = 0.3;
        }
        break;
      }
      case "walk": {
        if (ball.chase && !d.manual) {
          // line the mouth up with the ball (the offset depends on facing)
          const bc = ball.x + 2, face = bc > d.x + HERO_W / 2 ? 1 : -1;
          d.target = clamp(bc - (face > 0 ? A.mouth.right : A.mouth.left), L.heroMin, L.heroMax);
          d.run = true;
          if (ball.y >= BALL_R - 2 && Math.abs(mouthX() - bc) < 4 && d.facing === face) {
            ball.state = "held"; ball.chase = false; ball.vx = ball.vy = 0;
            d.happyT = 1; sfx.chomp(); say(voice.gotBall, 0.8);
            d.target = ball.home; d.run = false;
          } else if (Math.abs(d.target - d.x) < 1.5 && Math.abs(mouthX() - bc) >= 4) {
            d.facing = face; // arrived but facing the wrong way: turn around
            d.x = clamp(d.x + face * 0.5, L.heroMin, L.heroMax);
          }
          if (ball.chase && Math.abs(d.target - d.x) < 1.5) break; // wait for the ball to land
        }
        const t = ball.state === "held" ? null : nearestTreat();
        if (t && !d.manual) { d.target = t.x - A.treatStop; d.run = true; }
        let dir = d.manual;
        if (!dir && d.target != null) {
          const dx = d.target - d.x;
          if (Math.abs(dx) < 1.5) {
            d.target = null;
            if (t && Math.abs(t.x - A.treatStop - d.x) < 3) { d.state = "eat"; d.eatT = 1.4; d.facing = 1; }
            else d.state = "idle";
            break;
          }
          dir = Math.sign(dx);
        }
        if (!dir) { d.state = "idle"; break; }
        d.facing = dir;
        const x0 = d.x;
        d.x = clamp(d.x + dir * (d.run ? 46 : 24) * gaitPace(d) * dt, L.heroMin, L.heroMax);
        footfall(d, "hero", Math.abs(d.x - x0));
        break;
      }
      case "jump": {
        d.vy += 260 * dt;
        d.jy += d.vy * dt;
        if (d.manual) d.x = clamp(d.x + d.manual * 30 * dt, L.heroMin, L.heroMax);
        if (d.jy >= 0) {
          d.jy = 0; d.vy = 0; d.state = d.target != null || d.manual ? "walk" : "idle";
          emit("land", { x: d.x + HERO_W / 2, facing: d.facing, who: "hero" });
        }
        break;
      }
      case "eat": {
        const before = d.eatT;
        d.eatT -= dt;
        if (Math.floor(before / 0.18) !== Math.floor(d.eatT / 0.18)) {
          d.mouthT = 0.09;
          sfx.chomp();
          particles.push({ kind: "pix", x: d.x + A.crumbs.x, y: heroY() + A.crumbs.y, vx: rand(-10, 10), vy: -20, g: 120, drag: 0, life: 0.5, max: 0.5, color: "W" });
        }
        if (d.eatT <= 0) {
          const t = nearestTreat();
          if (t) treats.splice(treats.indexOf(t), 1);
          d.state = "idle";
          d.happyT = 2;
          hearts(headX(), heroY() + A.hearts.dy, 4);
          speak(voice.eaten);
        }
        break;
      }
      case "sleep":
        d.zT -= dt;
        if (d.zT <= 0) { d.zT = 1.3; floatText("Z", headX() + d.facing * A.snore.dx, heroY() + A.snore.dy, "S", { vy: -8, life: 2 }); }
        break;
    }
  }

  /* ---- the partner: wanders near the hero, faces it when idle, naps when the hero does ---- */
  function partnerSpot() {
    // Switch sides when the player walks over to the partner.
    return hero.x > L.partnerSpot - HERO_W ? L.heroSpot : L.partnerSpot;
  }
  function partnerLine(list) { return list && list.length ? ppick(list) : null; }
  function updatePartner(dt) {
    const d = pn;
    if (!d.present) {
      if (!state.begun) return;
      d.present = true; d.x = L.table.x - HERO_W; d.facing = -1; d.run = false; d.arriving = true;
      d.target = partnerSpot(); d.state = "walk";
    }
    d.anim += dt;
    d.blinkT -= dt;
    if (d.blinkT < -0.12) d.blinkT = pr(2, 5);
    d.happyT = Math.max(0, d.happyT - dt);
    d.mouthT = Math.max(0, d.mouthT - dt);
    d.bubbleT = Math.max(0, d.bubbleT - dt);
    d.busyT = Math.max(0, d.busyT - dt);

    switch (d.state) {
      case "idle": {
        if (hero.state === "sleep" && !d.busyT) { d.state = "sleep"; break; }
        if (REDUCED || d.busyT > 0) break;
        d.facing = hero.x > d.x ? 1 : -1; // looks at the hero
        d.idleT -= dt;
        if (d.idleT <= 0) {
          d.idleT = pr(3.5, 7);
          const r = prand(), spot = partnerSpot();
          if (Math.abs(spot - d.x) > 2) { d.target = spot; d.state = "walk"; }
          else if (r < 0.5) break;
          else if (r < 0.62) { d.state = "jump"; d.vy = -75; }
          else if (r < 0.72) { const t = partnerLine(partnerLines.idle) || partnerLine(voice.idle); if (t) partnerApi.say(t); }
        }
        break;
      }
      case "walk": {
        const dx = d.target - d.x;
        if (Math.abs(dx) < 1.5) {
          d.target = null; d.state = "idle"; d.idleT = pr(1.5, 3);
          if (d.arriving) { d.arriving = false; if (partnerLines.hello) partnerApi.say(partnerLines.hello, 1.6); }
          break;
        }
        const dir = Math.sign(dx), x0 = d.x;
        d.facing = dir;
        d.x = clamp(d.x + dir * (d.run ? 46 : 24) * gaitPace(d) * dt, L.heroMin, L.heroMax);
        footfall(d, "partner", Math.abs(d.x - x0));
        break;
      }
      case "jump": {
        d.vy += 260 * dt;
        d.jy += d.vy * dt;
        if (d.jy >= 0) {
          d.jy = 0; d.vy = 0; d.state = d.target != null ? "walk" : "idle";
          emit("land", { x: d.x + HERO_W / 2, facing: d.facing, who: "partner" });
        }
        break;
      }
      case "sleep":
        if (hero.state !== "sleep") d.state = "idle";
        break;
    }
  }

  /* the character is composited into its own small buffer, then blitted
     (flipped when facing left). Origin of the body inside the buffer: */
  const { ox: HOX, oy: HOY, h: BUF_H } = character.buffer, BUF_W = HERO_W + HOX * 2;
  const heroBuf = document.createElement("canvas");
  heroBuf.width = BUF_W; heroBuf.height = BUF_H;
  const hctx = heroBuf.getContext("2d", { willReadFrequently: !!sceneryPack.costume }); // a costume reads the pixels back every frame

  // Draws the hero, or the partner (`d` is the partner: same layers, its coat swapped, none of the hero's costume or poses).
  function renderActor(d) {
    if (d.away) return;
    const isPartner = d === pn, sw = isPartner ? partnerCoat : null;
    const opts = sw ? { swaps: sw } : undefined, col = (k) => (sw && sw[k]) || k;
    hctx.clearRect(0, 0, BUF_W, BUF_H);
    let dy = 0, legs = CS.legs.stand, legY = HOY + A.legs.y;
    const wagRate = d.happyT > 0 || state.partyT > 0 ? 0.08 : 0.22;
    let tail = Math.floor(d.anim / wagRate) % 2;
    let eyes = d.blinkT < 0 ? "closed" : d.happyT > 0 ? "happy" : "open";

    if (d.state === "idle" || d.state === "eat") {
      dy = Math.floor(d.anim / 0.6) % 2; // breathing
    } else if (d.state === "walk") {
      const f = Math.floor(d.anim / (d.run ? gait.period.run : gait.period.walk)) % gait.legs.length;
      legs = CS.legs[gait.legs[f]];
      dy = gait.bob[f % gait.bob.length];
    } else if (d.state === "jump") {
      legs = CS.legs.jump;
    } else if (d.state === "sleep") {
      dy = 2; legs = CS.legs.sleep; legY = HOY + A.legs.sleepY; eyes = "closed"; tail = 1;
    }
    if (d.state === "eat") dy += Math.floor(d.anim / 0.18) % 2;

    // A character's pose() may replace the drawn pose for a moment (a roll-over, a pounce, a twist in the air).
    // It returns null for the engine's own pose, or { body, legs?, legY?, tail?, dy?, face?, hat? } in sprite pixels:
    // `tail: null` hides the tail, `face: false` skips the eye/mouth overlay, `hat: false` hides the hat.
    // The partner always takes the engine's own pose (a pack's pose() is written for the hero's state).
    const own = !isPartner && !film && reactions.pose ? reactions.pose(d.state) : null;
    if (own) {
      dy = own.dy ?? dy;
      draw(hctx, own.body, HOX, HOY + dy);
      if (own.legs) draw(hctx, own.legs, HOX, HOY + (own.legY ?? A.legs.y));
      if (own.tail !== null) draw(hctx, own.tail || CS.tail[tail], HOX + A.tail.x, HOY + A.tail.y + dy);
      if (own.face === false) eyes = "skip";
    } else {
      draw(hctx, CS.body, HOX, HOY + dy, opts);
      draw(hctx, legs, HOX, legY, opts);
      draw(hctx, CS.tail[tail], HOX + A.tail.x, HOY + A.tail.y + dy, opts);
    }

    const { eyes: fe, mouth: fm } = character.face;
    const ey = HOY + fe.y + dy;
    for (const ex of fe.xs) {
      const x0 = HOX + ex;
      if (eyes === "closed") { dot(hctx, x0, ey, col(fe.lid)); dot(hctx, x0 + 1, ey, col(fe.lid)); }          // _ _
      if (eyes === "happy") { dot(hctx, x0, ey + 1, col(fe.lid)); dot(hctx, x0 + 1, ey + 1, col(fe.lid)); }   // ‾ ‾
    }
    if (d.mouthT > 0 && eyes !== "skip") {
      for (const x of fm.xs) { dot(hctx, HOX + x, HOY + fm.y + dy, col(fm.open[0])); dot(hctx, HOX + x, HOY + fm.y + 1 + dy, col(fm.open[1])); }
    }
    // A scenery may dress whoever stands in it: costume() repaints the buffer and returns how far up a hat moves to clear it.
    const lift = sceneryPack.costume ? sceneryPack.costume(hctx, { id: character.id, poses: CS.poses, body: own ? own.body : CS.body, partner: isPartner, ox: HOX, oy: HOY, dy, legY: A.legs.y }) : 0;
    if (!isPartner && state.partyT > 0 && state.legend) draw(hctx, CS.shades, HOX + A.shades.x, HOY + A.shades.y + dy);
    if (d.hat) {
      const hat = A[d.hat.anchor];
      if (!(own && own.hat === false)) draw(hctx, d.hat.sprite, HOX + hat.x + (d.hat.dx || 0), HOY + hat.y + dy - (d.hat.anchor === "shades" ? 0 : lift));
    }

    const bx = Math.round(d.x) - HOX, by = Math.round(heroY(d)) - HOY;
    // soft ground shadow (shrinks while airborne)
    const sw2 = Math.max(8, A.shadowW + Math.round(d.jy / 3));
    ctx.fillStyle = P[sceneryPack.shadow];
    ctx.fillRect(Math.round(d.x + HERO_W / 2 - sw2 / 2), FEET + 1, sw2, 1);
    if (d.facing < 0) {
      ctx.save(); ctx.translate(bx + BUF_W, by); ctx.scale(-1, 1); ctx.drawImage(heroBuf, 0, 0); ctx.restore();
    } else ctx.drawImage(heroBuf, bx, by);
  }
  const renderHero = () => renderActor(hero);

  function renderBubble(d = hero) {
    if (d.away || d.bubbleT <= 0 || !d.bubble) return;
    // 9 rows tall; an accent over the letters (or a hook under them) adds rows, growing the bubble away from the head
    const { up, down } = font.extent(d.bubble), w = font.measure(d.bubble) + 6, h = 9 + up + down;
    const hx = headX(d);
    let x = Math.round(clamp(hx + (d.facing > 0 ? A.speech.dx : -w - A.speech.dx), 1, LW - w - 1));
    const y = Math.round(heroY(d) + A.speech.y) - up - down;
    ctx.fillStyle = P.K;
    ctx.fillRect(x + 1, y, w - 2, h);
    ctx.fillRect(x, y + 1, w, h - 2);
    ctx.fillStyle = P.W;
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
    // tail pointing at the character's head
    const tx = clamp(Math.round(hx + d.facing * A.speech.dx), x + 2, x + w - 3);
    dot(ctx, tx, y + h - 1, "W"); dot(ctx, tx - 1, y + h - 1, "W");
    dot(ctx, tx, y + h, "K"); dot(ctx, tx - 1, y + h, "K"); dot(ctx, tx - 2, y + h - 1, "K"); dot(ctx, tx + 1, y + h - 1, "K");
    font.text(ctx, d.bubble, x + 3, y + 2 + up, { color: "K", outline: null });
  }

  /* ------------------------------------------------------------------ 6 */
  let confettiLanded = 0;
  function update(dt) {
    state.t += dt;
    const t = state.t;

    // the title screen is gone: the world starts counting quiet time, and the partner may walk in
    if (!state.begun && (!ui.hasBegun || ui.hasBegun())) { state.begun = true; state.beganAt = t; }
    if (state.begun) {
      const quiet = t - Math.max(state.lastInput, state.beganAt);
      if (quiet < IDLE_FIRST) state.idleN = 0;
      else if (quiet >= IDLE_FIRST + IDLE_EVERY * state.idleN) { // once per threshold, even if a long frame skipped several
        state.idleN = Math.floor((quiet - IDLE_FIRST) / IDLE_EVERY) + 1;
        emit("idle", { seconds: Math.floor(quiet) });
      }
    }

    if (state.partyT > 0) {
      state.partyT -= dt;
      state.autoFwT -= dt;
      if (state.autoFwT <= 0) { state.autoFwT = rand(0.35, 0.7) / INTENT.pace; launch(rand(16, LW - 16), rand(10 - SKY * 0.7, 44)); }
    }

    if (!REDUCED) {
      for (const b of balloons) b.y += b.vy * dt;
      for (let i = balloons.length - 1; i >= 0; i--) {
        if (balloons[i].y < -24 - SKY) {
          const b = balloons.splice(i, 1)[0];
          if (b.ambient) spawnBalloon();
        }
      }
      scenery.update(dt);
    }

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.y -= 120 * dt;
      r.x += (r.tx - r.x) * Math.min(1, dt * 3);
      particles.push({ kind: "pix", layer: "sky", x: r.x + rand(-0.5, 0.5), y: r.y + 2, vx: 0, vy: 10, g: 0, drag: 0, life: 0.35, max: 0.35, ramp: HB.FIRE_RAMPS.ember });
      if (r.y <= r.ty) { rockets.splice(i, 1); explode(r); }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      if (p.kind === "sprite" || p.kind === "flash") continue;
      if (p.trail) { p.trail.unshift([p.x, p.y]); if (p.trail.length > 3) p.trail.pop(); }
      p.vy += (p.g || 0) * dt;
      const k = Math.max(0, 1 - (p.drag || 0) * dt);
      p.vx *= k; p.vy *= k;
      if (p.kind === "smoke") p.x += Math.sin(t * 4 + p.ph) * 6 * dt;
      if (p.kind === "wisp") p.x += Math.sin(t * 3 + p.ph) * p.sway * dt;
      if (p.kind === "confetti") {
        p.vy = Math.min(p.vy, 22);
        p.x += Math.sin(t * 5 + p.ph) * 10 * dt;
        if (p.y >= FEET + 4) {
          if (MAT.fall === "bounce" && !p.hopped) { p.hopped = true; p.vy = -14; } // one little flutter back up
          else {
            p.y = FEET + 4; p.vy = 0; p.g = 0;
            if (MAT.fall !== "roll") p.vx = 0;
            if (!p.landed) {
              p.landed = true;
              if (MAT.fall === "sink") p.life = Math.min(p.life, 0.5); // gone into the ground
              if ((++confettiLanded & 3) === 0) emit("drop", { item: { kind: "confetti", x: p.x, y: p.y, color: p.color } }); // one in four
            }
          }
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= dt; f.y += f.vy * dt;
      if (f.life <= 0) floaters.splice(i, 1);
    }
    for (let i = paws.length - 1; i >= 0; i--) {
      paws[i].life -= dt;
      if (paws[i].life <= 0) paws.splice(i, 1);
    }
    for (let i = banners.length - 1; i >= 0; i--) {
      if (i > 0) continue; // banners queue: only the first one ticks
      banners[i].t += dt;
      if (banners[i].t >= banners[i].dur) { const [done] = banners.splice(i, 1); if (done.then) done.then(); }
    }

    for (const tr of treats) {
      if (tr.landed) { slide(tr, dt); continue; }
      tr.vy += 200 * dt; tr.x += tr.vx * dt; tr.y += tr.vy * dt;
      if (tr.y >= FEET - 4 && settle(tr, FEET - 4)) {
        tr.landed = true; tr.x = clamp(tr.x, L.heroMin + 10, LW - 10);
        emit("drop", { item: { kind: "treat", x: tr.x, y: tr.y, sprite: CS.treat } });
      }
    }
    for (const g of gifts) {
      const l = g.lid;
      if (!l) continue;
      if (l.rest) { slide(l, dt); continue; }
      l.vy += 220 * dt; l.x += l.vx * dt; l.y += l.vy * dt;
      if (l.y >= FEET - 5 && settle(l, FEET - 5)) {
        l.rest = true;
        emit("drop", { item: { kind: "lid", x: l.x, y: l.y, sprite: S.GIFT_LID, gift: g } });
      }
    }
    for (let i = dropped.length - 1; i >= 0; i--) { // things a pack dropped through env.ground.drop
      const it = dropped[i];
      it.life -= dt;
      if (it.life <= 0) { dropped.splice(i, 1); continue; }
      if (it.landed) { slide(it, dt); continue; }
      it.vy += 200 * dt; it.x += it.vx * dt; it.y += it.vy * dt;
      const rest = FEET + 1 - it.sprite.length; // its bottom row on the ground line
      if (it.y >= rest && settle(it, rest)) { it.landed = true; emit("drop", { item: it }); }
    }
    for (let i = prints.length - 1; i >= 0; i--) if (printFade(prints[i]) >= 1) prints.splice(i, 1);
    for (let i = flyers.length - 1; i >= 0; i--) {
      const f = flyers[i];
      f.t += dt;
      if (f.t >= f.dur) {
        flyers.splice(i, 1);
        hero.hat = f.def.hat;
        floatText(f.def.worn(character), headX(), heroY() + A.cheer.dy, "Y");
        sfx.twinkle();
        hero.happyT = 2;
      }
    }

    for (const c of candles) c.ph += dt;
    updateJet(dt);
    updateBall(dt);
    if (moment && moment.update) moment.update(dt);
    for (const { game } of games) if (game.update) game.update(dt);
    updateHero(dt);
    if (pn) updatePartner(dt);
    if (reactions.update) reactions.update(dt);
    if (posing) holdPose();
  }

  /* ------------------------------------------------------------------ 7 */
  function render() {
    const t = state.t;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (SKY) { // extra sky on tall screens: continues the top band of the gradient
      ctx.fillStyle = P[sceneryPack.skyTop];
      ctx.fillRect(0, 0, LW, SKY);
    }
    ctx.translate(0, SKY); // everything below is drawn in world coordinates
    ctx.drawImage(bg, 0, 0);

    scenery.drawBack(ctx, t); // sky, clouds, sun
    if (moment && moment.drawBack) moment.drawBack(ctx, t);
    for (const { game } of games) if (game.drawBack) game.drawBack(ctx, t);

    if (!film) { drawParticles("sky"); renderJet(); }

    scenery.drawMid(ctx, t);
    if (moment && moment.drawMid) moment.drawMid(ctx, t);
    for (const { game } of games) if (game.drawMid) game.drawMid(ctx, t);
    drawPrints();

    for (const b of balloons) {
      const x = b.x + (REDUCED ? 0 : Math.sin(beat(1.2, TAU) + b.ph) * 2);
      // string
      for (let k = 0; k < 10; k++) dot(ctx, x + 4 + Math.round(Math.sin(beat(2, TAU) + b.ph + k * 0.5) * 0.8), b.y + 9 + k, "g");
      draw(ctx, S.BALLOON, x, b.y, { swaps: b.sw });
      if (b.gold && Math.sin(beat(6, TAU) + b.ph) > 0.5) { dot(ctx, x - 1, b.y + 1, "W"); dot(ctx, x + 9, b.y + 5, "C"); }
    }

    // table, centerpiece, candles
    draw(ctx, OS.table || S.TABLE, L.table.x, L.table.y); // an occasion may dress the table itself
    for (const p of L.centerpiece.parts) draw(ctx, p.sprite, p.x, p.y);
    for (const c of candles) {
      if (c.kind === "digit") font.text(ctx, c.ch, c.x + 1, c.y + 1, { color: c.color, scale: 2, outline: "K" });
      else draw(ctx, OS.candle, c.x, c.y, { swaps: { a: c.color } });
      const fx = c.x + Math.floor(c.w / 2) - 2, fy = c.y - 5;
      if (c.lit) {
        draw(ctx, OS.flame[Math.floor(c.ph * 8) % OS.flame.length], fx, fy);
      } else {
        dot(ctx, c.x + Math.floor(c.w / 2), c.y - 1, "K");
      }
    }

    // presents
    for (const g of gifts) {
      draw(ctx, g.open ? S.GIFT_OPEN_BOX : S.GIFT_BOX, g.x, g.y + 5, { swaps: g.sw });
      if (!g.open) draw(ctx, S.GIFT_LID, g.x, g.y + (REDUCED ? 0 : Math.round(Math.max(0, Math.sin(beat(3, TAU) + g.x)) * -1)), { swaps: g.sw });
      else if (g.lid && (!film || g.lid.rest)) drawSunk(S.GIFT_LID, g.lid.x, g.lid.y, g.lid.sink, { swaps: g.sw });
    }
    if (!film) for (const pw of paws) if (pw.life > 0.4 || Math.floor(pw.life * 10) % 2) draw(ctx, S.PAW, pw.x - 2, pw.y);
    for (const tr of treats) if (!film || tr.landed) drawSunk(CS.treat, tr.x, tr.y, tr.sink);
    for (const it of dropped) if (!film || it.landed) drawSunk(it.sprite, it.x, it.y, it.sink, it.swaps ? { swaps: it.swaps } : undefined);
    if (!film) for (const f of flyers) {
      const k = f.t / f.dur, tx = headX() + A.hatLanding.dx, ty = heroY() + A.hatLanding.dy;
      draw(ctx, f.def.hat.sprite, f.x + (tx - f.x) * k, f.y + (ty - f.y) * k - Math.sin(k * Math.PI) * 24);
    }

    if (HAS_FETCH && (film ? ball.state === "rest" : ball.state !== "held")) draw(ctx, fetchBall, ball.x, ball.y);
    if (pn && pn.present) renderActor(pn);
    renderHero();
    if (!film && ball.state === "held") draw(ctx, fetchBall, hero.x + (hero.facing > 0 ? A.carry.right : A.carry.left), heroY() + A.carry.y);
    if (!film && reactions.drawFront) reactions.drawFront(ctx, t);
    if (!film) drawParticles("front");

    scenery.drawFront(ctx, t);
    if (moment && moment.drawFront) moment.drawFront(ctx, t);
    for (const { game } of games) if (game.drawFront) game.drawFront(ctx, t);

    if (film) return; // no words, bubbles, banners or counters on a film: they are what the player just did, not the party
    for (const f of floaters) {
      const fade = f.life / f.max;
      if (fade < 0.25 && Math.floor(f.life * 20) % 2) continue; // blink out
      if (f.sprite) draw(ctx, f.sprite, f.x - 2, f.y);
      else font.text(ctx, f.text, f.x, f.y, { color: f.color, scale: f.scale, align: "center" });
    }
    if (pn && pn.present) renderBubble(pn);
    renderBubble();

    const b = banners[0];
    if (b) {
      const s = b.big ? 2 : 1;
      const bounce = Math.max(0, 1 - b.t * 4);
      const y = Math.round(54 - bounce * 8); // below the flyer's flight band (y 18-50)
      if (!(b.t > b.dur - 0.3 && Math.floor(b.t * 20) % 2)) font.text(ctx, b.text, LW / 2, y, { color: b.color, scale: s, align: "center" });
    }

    // Keep an open letter above lanterns, speech bubbles and goal banners.
    moment?.drawOverlay?.(ctx);

    // HUD pinned to the top of the canvas (not the world)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    font.text(ctx, `*${state.goals.size}/${GOALS.length}`, LW - 2, 2, { color: "Y", align: "right" });
    if (state.pops) font.text(ctx, `POP ${state.pops}`, 2, 2, { color: "p" });
  }

  // footprints: two pixels each, thinning out (a dither, no alpha) before they are gone
  function drawPrints() {
    if (!prints.length) return;
    ctx.fillStyle = P[MAT.printColor];
    for (const p of prints) {
      const k = printFade(p);
      if (k > 0.85 || (k > 0.6 && (p.x & 1))) continue;
      ctx.fillRect(p.x, p.y, 1, 1);
      ctx.fillRect(p.x + p.f, p.y, 1, 1);
    }
  }

  function drawParticles(layer) {
    for (const p of particles) {
      if ((p.layer || "front") !== layer) continue;
      const k = 1 - p.life / p.max;
      if (p.kind === "sprite") { draw(ctx, p.grid, p.x, p.y); continue; }
      if (p.kind === "puff") {
        if (k > 0.75 && Math.floor(p.life * 30) % 2) continue; // dissolve
        const s = 1 + Math.floor(k * 2.5);
        ctx.fillStyle = P[p.color];
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
        continue;
      }
      if (p.kind === "wisp") { // fluff, flakes and drifting wisps: their own colour ramp, a tail where it helps
        if (k > 0.8 && Math.floor(p.life * 30) % 2) continue;
        const c = p.colors[Math.min(p.colors.length - 1, Math.floor(k * p.colors.length))];
        dot(ctx, p.x, p.y, c);
        if (p.style === "fluff" && k < 0.7) dot(ctx, p.x + 1, p.y, c);
        else if (p.style === "flake" && k < 0.5) { dot(ctx, p.x - 1, p.y, c); dot(ctx, p.x + 1, p.y, c); dot(ctx, p.x, p.y - 1, c); dot(ctx, p.x, p.y + 1, c); }
        else if (p.style === "drift") dot(ctx, p.x - Math.sign(p.vx), p.y, c);
        continue;
      }
      if (p.kind === "flash") { ctx.fillStyle = P.W; ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3); continue; }
      let col = p.color;
      if (p.ramp) col = p.ramp[Math.min(p.ramp.length - 1, Math.floor(k * p.ramp.length))];
      if (p.kind === "smoke") col = k < 0.5 ? "g" : "D";
      if (p.kind === "spark" && p.trail) {
        const tc = p.ramp[Math.min(p.ramp.length - 1, Math.floor(k * p.ramp.length) + 2)];
        for (const [tx, ty] of p.trail.slice(1)) dot(ctx, tx, ty, tc);
        if (k > 0.7 && Math.random() < 0.4) continue; // crackle
      }
      if (p.kind === "confetti") {
        ctx.fillStyle = P[col];
        const flip = Math.sin(state.t * 10 + p.ph) > 0;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), flip ? 2 : 1, 1);
        continue;
      }
      dot(ctx, p.x, p.y, col);
    }
  }

  /* ------------------------------------------------------------------ 8 */
  /* The reward's print can ask for a tall or a wide party, whatever the screen: `shape` is null or [world width, canvas rows]. */
  const SHAPES = { portrait: [Math.max(160, occasion.minWidth || 160), 220], landscape: [256, 135] };
  let shape = null;
  function resize() {
    const frame = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    // room for the pixel frame drawn with box-shadow + margin (thinner on phones)
    const pad = window.matchMedia("(max-width: 560px)").matches ? 22 : 52;
    const aw = Math.max(100, frame.width - pad), ah = Math.max(80, frame.height - pad);
    LW = shape ? shape[0] : clamp(Math.round(LH * (aw / ah)), occasion.minWidth || 160, 256);
    let scale = Math.floor(Math.min((aw * dpr) / LW, (ah * dpr) / (shape ? shape[1] : LH)));
    // At narrow widths, fit the complete pair and both activity areas.
    if (pn && scale < 2) scale = Math.min((aw * dpr) / LW, (ah * dpr) / LH);
    else if (scale < 1) scale = 1;
    // Portrait / tall space: keep the integer scale set by the width and grow
    // the canvas upward with extra sky instead of leaving empty page.
    CH = shape ? shape[1] : clamp(Math.floor((ah * dpr) / scale), LH, 220);
    SKY = CH - LH;
    canvas.width = LW;
    canvas.height = CH;
    canvas.style.width = `${(LW * scale) / dpr}px`;
    canvas.style.height = `${(CH * scale) / dpr}px`;
    ctx.imageSmoothingEnabled = false;
    layout();
    if (posing) holdPose();
    render();
  }

  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * LW, y: ((e.clientY - r.top) / r.height) * CH - SKY };
  }
  // Who takes a tap: the first of these that wants it. Returns its name, which the `tap` event carries.
  function routeTap(x, y) {
    if (jet && inBox(x, y, jet.x - 2, jet.y - 2, JET_W + 4, JET_H + 4)) { rollJet(); return "flyer"; }
    if (scenery.click(x, y)) return "scenery";
    // On narrow screens a game can share the ball's landing spot. Only
    // the visible ball takes priority. Its larger touch margin stays below.
    if (HAS_FETCH && ball.state === "rest" && x >= ball.x && x < ball.x + 5 && y >= ball.y && y < ball.y + 5) { throwBall(); return "ball"; }
    // The pet stands in front of the scenery. Keep its face tappable even
    // when a pot or a lantern's touch margin reaches across it.
    if (!hero.away && Math.abs(x - headX()) <= 4 && Math.abs(y - heroY() - character.face.eyes.y) <= 2) { pat(); return "hero"; }
    // Gifts at the foot of the table share the ground with pet tricks.
    if (occasion.giftOffsetY) {
      const gift = gifts.find(g => !g.open && inBox(x, y, g.x, g.y, 11, 12));
      if (gift) { openGift(gift); return "gift"; }
    }
    if (moment && moment.click && moment.click(x, y)) return "moment";
    for (const { id, game } of games) if (game.click && game.click(x, y)) return id;
    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i], bx = b.x + Math.sin(state.t * 1.2 + b.ph) * 2;
      if (inBox(x, y, bx - 1, b.y - 1, 11, 12)) { popBalloon(b); return "balloon"; }
    }
    for (const c of candles) {
      if (c.lit && inBox(x, y, c.x - 2, c.y - 7, c.w + 4, c.kind === "digit" ? 18 : 14)) { sfx.blow(); blowCandle(c); return "candle"; }
    }
    for (const g of gifts) {
      if (!g.open && inBox(x, y, g.x, g.y, 11, 12)) { openGift(g); return "gift"; }
    }
    if (HAS_FETCH && ball.state === "rest" && inBox(x, y, ball.x - 3, ball.y - 4, 11, 11)) { throwBall(); return "ball"; }
    const hit = A.hit;
    if (!hero.away && inBox(x, y, hero.x + hit.x, heroY() + hit.y, hit.w, hit.h)) { pat(); return "hero"; }
    // the partner only gets what the hero did not take
    if (pn && pn.present && !pn.away && inBox(x, y, pn.x + hit.x, heroY(pn) + hit.y, hit.w, hit.h)) { patPartner(); return "partner"; }
    const cp = L.centerpiece.anchor, cph = occasion.centerpiece.hit;
    if (inBox(x, y, cp.x + cph.x, cp.y + cph.y, cph.w, cph.h)) { floatText(pick(copy.centerpiecePokes), cp.x + 12, cp.y - 12, "p"); return "centerpiece"; }
    if (y < GROUND - 8) {
      launch(x, Math.max(6 - SKY, y));
      state.fireworks++;
      if (state.fireworks >= TARGET.fw) unlock("fw");
      return "sky";
    }
    walkTo(x - HERO_W / 2);
    paws.push({ x: Math.round(x), y: Math.round(clamp(y, GROUND + 2, LH - 6)), life: 1.5 });
    for (let k = 0; k < 4; k++) particles.push({ kind: "pix", x, y: Math.max(y, GROUND + 1), vx: rand(-15, 15), vy: rand(-15, -5), g: 60, drag: 1, life: 0.4, max: 0.4, color: sceneryPack.tapSpark });
    return "ground";
  }
  canvas.addEventListener("pointerdown", (e) => {
    HB.audio.ensure();
    state.lastInput = state.t;
    const { x, y } = toWorld(e);
    const took = routeTap(x, y);
    emit("tap", { x, y, took });
  });

  const keys = {};
  const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let konami = 0;
  window.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea, dialog, button")) return;
    if (document.querySelector("#lock, dialog[open]")) return; // the party is covered
    HB.audio.ensure();
    state.lastInput = state.t;
    konami = e.key === KONAMI[konami] ? konami + 1 : e.key === KONAMI[0] ? 1 : 0;
    if (konami === KONAMI.length) {
      konami = 0;
      state.legend = true;
      banner("PARTY MODE!", "C", 3, true);
      party(10);
    }
    if (["ArrowLeft", "ArrowRight", "ArrowUp", " "].includes(e.key)) e.preventDefault();
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") keys[e.key] = true;
    if (e.key === " " || e.key === "ArrowUp") { if (hero.state === "sleep") pat(); else jump(); }
    if (e.key === "j" || e.key === "J") flyby();
    if (e.key === "f" || e.key === "F") { launch(rand(16, LW - 16), rand(10 - SKY * 0.7, 44)); state.fireworks++; if (state.fireworks >= TARGET.fw) unlock("fw"); }
  });
  window.addEventListener("keyup", (e) => { keys[e.key] = false; });
  window.addEventListener("blur", () => { keys.ArrowLeft = keys.ArrowRight = false; });

  function snapshot() {
    const k = 6, c = document.createElement("canvas");
    c.width = LW * k; c.height = CH * k;
    const x = c.getContext("2d");
    x.imageSmoothingEnabled = false;
    x.drawImage(canvas, 0, 0, c.width, c.height);
    c.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${copy.snapshotFile}${params.name && font.fileSafe(params.name) ? "-" + font.fileSafe(params.name) : ""}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    sfx.click();
    particles.push({ kind: "flash", x: LW / 2, y: LH / 2 - SKY / 2, life: 0.08, max: 0.08 });
  }

  /* fixed-step loop */
  const STEP = 1 / 60;
  let last = performance.now(), acc = 0, paused = false;
  function loop(now) {
    requestAnimationFrame(loop); // first, so an error in one frame cannot stop the card for good
    if (paused) { last = now; return; }
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (acc >= STEP) { acc -= STEP; update(STEP); }
    // The lock screen covers the party until it opens: keep it running, but draw nothing nobody can see.
    if (!(HB.lock && HB.lock.isLocked())) render();
  }

  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas.parentElement);
  else window.addEventListener("resize", resize);
  resize();
  for (let i = 0; i < Math.round(6 * INTENT.pace); i++) spawnBalloon({ y: REDUCED ? rand(18, 70) : rand(20, LH + 30) });
  hero.x = pn ? L.heroSpot : Math.round(LW * 0.3);
  ball.x = pn ? hero.x + 4 : Math.round(hero.x + HERO_W + 10);
  if (pn) ball.y = FEET + 5;
  requestAnimationFrame(loop);

  /* ------------------------------------------------------------------ 9 */
  /* THE FILM. `film(n, skip, count, step, from)` draws THIS party, as the player left it (the opened presents, the lit candles, the hats worn),
     as frames 0 to n-1 of a loop of n frames of `step` seconds (100 ms): frame n would be frame 0 pixel for pixel.
     `count` frames are made from frame `from` on, so a long loop can be drawn a part at a time: pass every part the same `base`
     (`filmBase()`, taken once), because the live balloons and flames go on moving between two calls. The reward's moving print
     is made of it. It is not a recording of the live party: everything that moves goes round a whole number of times in the
     loop, the nearest whole number to its live speed, so there is no seam to hide. What is here:
       - the pets stay on their spots and wag, breathe and blink on whole cycles; nothing else of theirs is drawn;
       - balloons rise through the whole height and come in again from below, bobbing on whole cycles;
       - the flames flicker, the lids on unopened presents bob;
       - every pack animation that reads time through env.beat() goes round; a pack part that keeps its own state
         (drifting flakes, crossing flocks) lays it out for the frame in its `film(on)` hook and puts it back when `on` is false.
     What is not: speech, banners, counters, sparks, smoke, confetti, fireworks, a flyby and the pets' tricks. They are the
     player's moment, not the party. Whatever a pack animates without beat() stands still. A film changes nothing of the live
     party: it draws on a canvas of its own and puts back every field it set. Each canvas is the stage minus its top `skip` rows. */
  /** The scenery alone, as it is baked, with no one and nothing of the party on it. It is what goes on past the edges of the saved video's print. */
  function bareScene() {
    const c = document.createElement("canvas"), x = c.getContext("2d");
    c.width = LW; c.height = CH;
    if (SKY) { x.fillStyle = P[sceneryPack.skyTop]; x.fillRect(0, 0, LW, SKY); }
    x.translate(0, SKY);
    x.drawImage(bg, 0, 0);
    if (scenery.drawStill) scenery.drawStill(x);
    return c;
  }
  const FILM_FRAME_S = 0.1;  // the length of a frame of the moving print (print.js FRAME_MS)
  const FILM_BLINK_S = 3.5;  // a pet blinks about this often
  const BALLOON_MAX_RISE = 20; // px/s: the fastest a balloon may rise in a film (the live ones do 7-13)
  // The engine draws a pet's tail from floor(anim / 0.22) and its breath from floor(anim / 0.6): the `anim` that shows a wanted pair
  const animOf = {};
  for (let a = 0.005; a < 13.2; a += 0.01) animOf[`${Math.floor(a / 0.22) % 2}${Math.floor(a / 0.6) % 2}`] ??= a;
  let filmCanvas = null;
  const filmBase = () => ({ t: state.t, balloons: balloons.map((b) => ({ ...b })), candles: candles.map((c) => c.ph) });
  function filmFrames(n, skip = 0, count = n, step = FILM_FRAME_S, from = 0, base = null) {
    if (!(n >= 1)) throw new Error("film(n): n is the number of frames, 1 or more");
    if (!filmCanvas) filmCanvas = document.createElement("canvas");
    filmCanvas.width = LW; filmCanvas.height = CH;
    const mine = filmCanvas.getContext("2d");
    mine.imageSmoothingEnabled = false;
    const was = { ctx, hero: { ...hero }, pn: pn && { ...pn }, partyT: state.partyT, t: state.t, candles: candles.map((c) => c.ph) };
    // The clock, the balloons and the flames as they are now. A film drawn in parts takes this once (`filmBase`) and gives it to every part, or the parts
    // would not meet: the live clock goes on, and live balloons rise away, are made new and change places while the parts are being drawn.
    const start = base || filmBase();
    const live = balloons.splice(0, balloons.length, ...start.balloons.map((b) => ({ ...b }))); // the film draws copies, and the live ones wait
    const parts = [scenery, moment, ...games.map((g) => g.game), reactions].filter((x) => x && x.film);
    const top = -24 - SKY, drop = LH + 44, height = drop - top; // a balloon leaves above `top` and comes in below `drop`
    const span = n * step, blinks = Math.max(1, Math.round(span / FILM_BLINK_S)), frames = [];
    try {
      ctx = mine;
      state.partyT = 0;
      state.t = start.t; // `beat()` adds the live clock to the film's turn
      for (let at = 0; at < count; at++) {
        const i = (from + at) % n; // frame n is frame 0 again: it is the same moment of the loop, and a sine of 0 or of a whole turn can round either way
        film = { i, n, phase: i / n, span };
        balloons.forEach((b, k) => {
          if (REDUCED) return;
          // A balloon rises through the whole height and comes in again from below when that is a pace near its own (the live
          // ones rise 7-13 px/s); a loop too short for that holds the balloon where it floats, bobbing on whole cycles. A balloon
          // that raced across the picture in two seconds would be a rocket, and one cannot be told from a dissolve.
          if (height / span <= BALLOON_MAX_RISE) {
            const rounds = Math.max(1, Math.round((Math.abs(b.vy) * span) / height));
            b.y = top + ((((start.balloons[k].y - top - film.phase * rounds * height) % height) + height) % height);
          } else {
            const room = LH - 50, y = 10 + ((((start.balloons[k].y - 10) % room) + room) % room); // somewhere in view
            b.y = y + 2 * Math.sin(beat(1, TAU) + b.ph);
          }
        });
        candles.forEach((c, k) => { const len = OS.flame.length, k0 = Math.floor(start.candles[k] * 8) % len; c.ph = (((k0 + Math.floor(beat(8, len))) % len) + 0.5) / 8; });
        [[hero, pn ? L.heroSpot : Math.round(LW * 0.3), 1, 0], [pn && pn.present ? pn : null, pn && L.partnerSpot, -1, 1]].forEach(([d, spot, facing, k]) => {
          if (!d) return;
          const off = n - Math.round(n * 0.55) + k * Math.round(n / 3); // the hero blinks past the middle of the loop, the partner a third later
          Object.assign(d, {
            x: spot, facing, state: "idle", jy: 0, vy: 0, target: null, away: false, bubbleT: 0, mouthT: 0, happyT: 0,
            anim: animOf[`${Math.floor(beat(1 / 0.22, 2) + k) % 2}${Math.floor(beat(1 / 0.6, 2) + k) % 2}`],
            blinkT: ((i + off) * blinks) % n < 2 * blinks * Math.max(1, Math.round(FILM_FRAME_S / step)) ? -1 : 1, // a blink lasts the same 0.2 s however fast the frames come
          });
        });
        for (const x of parts) x.film(true);
        render();
        const c = document.createElement("canvas");
        c.width = LW; c.height = CH - skip;
        c.getContext("2d").drawImage(filmCanvas, 0, -skip);
        frames.push(c);
      }
    } finally {
      film = null;
      ctx = was.ctx;
      for (const x of parts) x.film(false);
      Object.assign(hero, was.hero);
      if (pn) Object.assign(pn, was.pn);
      state.partyT = was.partyT;
      state.t = was.t;
      balloons.splice(0, balloons.length, ...live);
      candles.forEach((c, k) => { c.ph = was.candles[k]; });
    }
    return frames;
  }

  /* ---- next(): the world point a player taps to progress a goal, or null when there is nothing
     to tap (done, or waiting for the world to catch up). Every goal answers it, built-in or a
     pack's game, so a test (or a hint) can drive any card the same way. ---- */
  let fwTaps = 0;
  const BUILTIN_NEXT = {
    wish() {
      const c = candles.find((k) => k.lit);
      return c ? [c.x + c.w / 2, c.y + 3] : null;
    },
    pop() {
      const b = balloons.find((x) => x.y > 4 && x.y < 100);
      return b ? [b.x + Math.sin(state.t * 1.2 + b.ph) * 2 + 4, b.y + 5] : null;
    },
    pet() { return [headX(), heroY() + character.face.eyes.y]; },
    gifts() {
      const g = gifts.find((x) => !x.open);
      return g ? [g.x + 5, g.y + 5] : null;
    },
    fw() { return [25 + ((fwTaps++ * 37) % Math.max(1, LW - 50)), 45]; }, // open sky, a new spot each time
    fetch() {
      return ball.state === "rest" && hero.state !== "eat" ? [ball.x + 2, ball.y + 2] : null;
    },
    topgun() {
      return jet ? [jet.x + JET_W / 2, jet.y + JET_H / 2] : null;
    },
  };
  function nextTap(id) {
    if (!GOALS.some((g) => g.id === id)) throw new Error(`next("${id}"): not a goal of this card`);
    if (state.goals.has(id)) return null;
    const own = games.find((g) => g.id === id);
    return own ? own.game.next() : BUILTIN_NEXT[id]();
  }

  /* ---- progress(): how far a goal that needs several steps has come, as [done, of], or null for a goal with no count
     (the goals sheet shows "2/5"). A pack's game answers with its own optional progress(); the built-ins are this table. ---- */
  const BUILTIN_PROGRESS = {
    pop: () => [state.pops, TARGET.pop],
    pet: () => [state.pets, TARGET.pet],
    fw: () => [state.fireworks, TARGET.fw],
    fetch: () => [state.fetches, TARGET.fetch],
    gifts: () => [gifts.filter((g) => g.open).length, gifts.length],
  };
  function goalProgress(id) {
    const own = games.find((g) => g.id === id);
    const get = own ? own.game.progress : BUILTIN_PROGRESS[id];
    const p = get && get();
    return p && p[1] > 1 ? [Math.min(p[0], p[1]), p[1]] : null;
  }

  HB.game = {
    GOALS, goals: () => state.goals, next: nextTap,
    /** Seconds of play since the title screen went, on the game's own clock: a hidden tab, where the browser stops the frames, does not count. */
    played: () => (state.begun ? state.t - state.beganAt : 0),
    blowAll, relight, snapshot, flyby, film: filmFrames, filmBase, bareScene,
    /** The pets hold still for the reward's print (true), or go about their party again (false). */
    pose: (on) => { posing = on; if (on) { holdPose(); render(); } },
    // The live party waits while the reward plays its film, so the clouds and all else that a film takes as it finds it are the same on screen and in the file.
    pause: (on) => { paused = on; },
    /** "portrait", "landscape", or null for the shape that fits the screen. */
    shape: (name) => { const next = SHAPES[name] || null; if (next !== shape) { shape = next; resize(); } },
    /** How far a goal with a count has come: [done, of], or null when it has none (see goalProgress). */
    progress: goalProgress,
    // this combo's moment (null when it has none) and its partner (null when the occasion has none)
    moment: moment ? { id: MOMENT.id, hint: MOMENT.hint || null, next: moment.next ? moment.next : () => null, found: () => state.momentFound } : null,
    partner: partnerApi,
    scheduleFlyby: (sec) => { state.jetT = sec; },
    // the sender's opening line: show(seconds) says it (no seconds: until end()), end() takes it down. Both do nothing without a line.
    opening: {
      show: (sec = Infinity) => { if (OPENING) { hero.bubble = OPENING; hero.bubbleT = sec; } },
      end: () => { if (openingShowing()) hero.bubbleT = 0; },
    },
    fireworks: () => { for (let i = 0; i < 4; i++) setTimeout(() => launch(rand(16, LW - 16), rand(10 - SKY * 0.7, 44)), i * 200); state.fireworks += 4; if (state.fireworks >= TARGET.fw) unlock("fw"); },
    debug: { state, hero, ball, partner: pn, prints, dropped, emit, ground: env.ground, throwBall, jet: () => jet, rollJet, candles: () => candles, gifts: () => gifts, balloons, banners, celebrate, unlock },
  };
})(window.HB);
