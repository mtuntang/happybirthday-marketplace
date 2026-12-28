/* ==========================================================================
   CHARACTER PACK: pup
   Everything the engine needs to know about the character: its sprites, the
   anchor points where hats, shades, the tail and legs attach, its face, what
   it says, and the treat a present gives it. Palette keys come from the base
   palette (sprites.js). The engine draws it facing RIGHT and mirrors it.
   Coordinates are in sprite pixels from the body's top-left corner.

   WHAT THE PACK MAY ADD (all optional; leaving them out keeps the engine's own
   behaviour, which is what this pack does today)
     trick: "fetch" | { id, goal: (n, ground) => ({ name, desc }), create(env) => Game }
       The goal the occasion's "trick" slot stands for. "fetch" is the built-in
       ball game. A custom trick is a Game like an occasion's `games` entry
       (see the occasion pack) and unlocks its own `id`.
     gait: { period: { walk, run }, bob: [dy per step frame], legs: [pose names], speed: [pace per step frame] }
       How it walks: seconds per step frame, the body's vertical offset on each
       frame, the sprites.legs poses it cycles, and a pace multiplier per frame
       (0 = rest on the ground between hops). Absent = the engine's walk:
       { period: { walk: 0.13, run: 0.08 }, bob: [0, -1], legs: ["stand", "splay"], speed: [1] }.
     create(env) => { update?(dt), drawFront?(ctx, t), onPet?(count), onIdle?(), pose?(state) }
       Reactions. onPet runs on each pet with the running count; returning
       true replaces the default hearts, line and hop. onIdle runs when the
       idle timer fires; returning true replaces the engine's idle move.
       pose(state) returns null (the engine's pose) or { body, legs?, legY?,
       tail?, dy?, face?, hat? } to draw a pose of its own: tail null hides
       the tail, face false skips the eye/mouth overlay, hat false hides the
       hat. drawFront draws over the character.

     partnerCoat: { <palette key>: <palette key> }
       The coat the partner animal wears on an occasion with `partner: true`: each key
       is swapped for the other while the same sprites are drawn. Absent = the engine's
       swap (the warm fur ramp goes cool, the cool one warm). Keys must exist in the palette.
     voice.partner: { idle?: [lines], pet?: [lines], hello?: "line" }
       What the partner says: wandering (falls back to voice.idle), when petted, and when
       it arrives. Lines follow the same rules as the rest of voice (font glyphs only).
     The partner always uses the engine's own poses; pose(), onPet and the rest are the hero's.

   COMBO VERBS (all of it reacts to what the player does; nothing here fires on an untouched card)
     material  what it does with the ground it stands on (env.ground.material.id: grass, snow, sand)
       steps   a paw sound per material (a pat on grass, a crunch in snow, a hush on sand)
       pet     on snow it rolls a snow angel (prints), on sand it shakes the sand off,
               on grass it rolls in the clover
       dig     tap the ground close to an idle pup: it scrapes, env.ground.dig(x) turns something up,
               it shows it and wags
     occasion  candles: it trots over and HUFFS (puffed cheeks, a gust); presents: it rips the paper
               (shreds fly and land by the ground's rules); flyby: it barks and chases the shadow a few steps
     partner   a cream pup with peach ears, its own lines
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* ---------------------------------------------------------------- PUP --
     24 x 14 upper body, facing RIGHT: chibi proportions (big head, small
     body), droopy salmon ears, 2x2 shiny eyes at (11-12, 4-5) and
     (15-16, 4-5), button nose at (13-14, 6). Legs/tail are separate so
     poses can be composed.                                              */
  const DOG_TOP = [
    "...........KKKKKK.......",
    ".........KKOYYOOOKK.....",
    ".......KKKOYYOOOOOKKK...",
    "......KRRKOOOOOOOOKRRK..",
    "......KRRKOKWOOKWOKRRK..",
    "......KRRKOKKOOKKOKRRK..",
    "......KRRKpWWKKWWpKRRK..",
    "......KRRKOWWWWWWOKRRK..",
    "......KRRKKOWWWWOKKRRK..",
    ".KKKKKKKKKKKKKKKK..KK...",
    "KYYYYOOOOWWWWWWK........",
    "KOOOOOOOOWWWWWK.........",
    "KROOOOOOOOWWWK..........",
    ".KRRRRRRRRWWWWK.........",
  ];
  const LEGS = {
    stand: [
      ".KOK.KRK.KgKKWK.........",
      ".KOK.KRK.KgKKWK.........",
      ".KKK.KKK.KKKKKK.........",
    ],
    splay: [
      ".KOK..KRK.KgK.KWK.......",
      "KOK....KRKKgK...KWK.....",
      "KKK....KKKKKK...KKK.....",
    ],
    jump: [
      "KOK..........KWK........",
      "KK.............KK.......",
      "........................",
    ],
    sleep: [
      ".KKKKKKKKKKKWWWWK.......",
    ],
  };
  /* waggy tail, drawn at (-3, +5) relative to the body */
  const TAIL = [
    [
      ".KKK..",
      "KOYOK.",
      "KOKOK.",
      ".K.KOK",
      "....KO",
    ],
    [
      "......",
      ".KKK..",
      "KOYOK.",
      "KOKKOK",
      ".K..KO",
    ],
  ];
  /* drawn at (10, 4) relative to the body */
  const SHADES = [
    "KKKKKKKK",
    ".KC..KC.",
  ];
  const BONE = [
    ".K....K.",
    "KWKKKKWK",
    ".KWWWWK.",
    "KgKKKKgK",
    ".K....K.",
  ];

  /* --------------------------------------------------- COMPOSED POSES --
     The pup's own tricks (see create() below) are drawn from the parts above,
     put together here once at load: no randomness, nothing drawn until a
     trick asks for it. `blank` makes a transparent grid, `paste` lays a part
     on it ('.' leaves what is underneath), `mirror` flips a whole grid.   */
  const blank = (w, h) => Array.from({ length: h }, () => Array(w).fill("."));
  const paste = (g, part, x0, y0) => {
    part.forEach((row, y) => [...row].forEach((ch, x) => {
      const gy = y0 + y, gx = x0 + x;
      if (ch !== "." && gy >= 0 && gy < g.length && gx >= 0 && gx < g[0].length) g[gy][gx] = ch;
    }));
    return g;
  };
  const rows = (g) => g.map((r) => r.join(""));
  const mirror = (g) => g.map((r) => [...r].reverse().join(""));
  /* the head of DOG_TOP (x 6-22, y 0-8) and the trunk below it */
  const HEAD = DOG_TOP.slice(0, 9).map((r) => r.slice(6, 23));
  const TRUNK = DOG_TOP.slice(9).map((r, i) => (i === 0 ? r.slice(0, 9) + ".".repeat(r.length - 9) : r));
  const cell = (rowsIn, x, y, ch) => { rowsIn[y] = rowsIn[y].slice(0, x) + ch + rowsIn[y].slice(x + 1); };

  /* ON ITS BACK (28 x 17): four paws in the air, cream belly up, head
     resting at the right with happy shut eyes and a lolling tongue.
     Frame B kicks the other hind leg and wags the tail the other way. */
  function buildBack(frame) {
    const g = blank(28, 17);
    const trunk = [
      "..KKKKKKKKKKKKK..",
      ".KWWWWWWWWWWWWWK.",
      "KWWWWWWWWWWWWWWWK",
      "KWWgWWWWWWWWgWWWK",
      "KOWWWWWWWWWWWWWOK",
      "KOOOOOOOOOOOOOOOK",
      ".KROOOOOOOOOOORK.",
      "..KKKKKKKKKKKKK..",
    ];
    paste(g, trunk, 0, 9);
    // paws in the air, pink pads out: [x, height]; the two hind legs kick in turn
    const paw = (x, h) => {
      const leg = [".KK.", "KppK"].concat(Array(h).fill("KOOK"));
      paste(g, leg, x, 10 - leg.length);
    };
    paw(2, frame ? 2 : 5);
    paw(6, frame ? 5 : 2);
    paw(11, 4);
    paw(15, 3);
    // tail, wagging on the ground behind
    paste(g, frame ? ["..K.", ".KOK", "KOOK", "KKK."] : ["KK..", "KOK.", ".KOK", "..KK"], 0, 13);
    // head: the DOG_TOP head with its eyes closed happily and the tongue out
    const head = HEAD.slice();
    cell(head, 5, 4, "K"); cell(head, 6, 4, "K"); cell(head, 5, 5, "O"); cell(head, 6, 5, "O");
    cell(head, 9, 4, "K"); cell(head, 10, 4, "K"); cell(head, 9, 5, "O"); cell(head, 10, 5, "O");
    cell(head, 7, 7, "K"); cell(head, 8, 7, "m"); cell(head, 9, 7, "m"); cell(head, 10, 7, "K");
    cell(head, 8, 8, "m"); cell(head, 9, 8, "m");
    paste(g, head, 11, 8);
    return rows(g);
  }

  /* SNIFFING (27 x 17): trunk and legs as standing, the head dropped to the
     ground and nudged forward so the nose is at the grass. */
  function buildSniff(frame) {
    const g = blank(27, 17);
    paste(g, TRUNK, 0, 9);
    paste(g, LEGS.stand, 0, 14);
    paste(g, HEAD, 9 + frame, 8);
    return rows(g);
  }

  /* the whole pup turned the other way, tail and legs baked in: exactly what
     the engine shows when it mirrors a left-facing pup (x' = 23 - x) */
  function buildTurned(tailFrame) {
    const g = blank(27, 17);
    paste(g, TAIL[tailFrame], 0, 5);
    paste(g, DOG_TOP, 3, 0);
    paste(g, LEGS.stand, 3, 14);
    return mirror(rows(g));
  }

  /* THE SPIN (tail chase): the head stays where the hat sits, so the hat rides
     round with it. FRONT looks at you (the head is already a face-on head) on a
     narrow chest and two paws; BACK is the same head from behind, no face, with
     the tail stub wagging on the rump. Side on / turned are the poses above. */
  const SPIN_PAWS = [".KWK....KWK.", ".KWK....KWK.", ".KKK....KKK."];
  const SPIN_PAWS_BACK = [".KOK....KOK.", ".KOK....KOK.", ".KKK....KKK."];
  function buildFront() {
    const g = blank(27, 17);
    paste(g, HEAD, 6, 0);
    paste(g, [
      "..KKKKKKKK..",
      "KOOWWWWWWOOK",
      "KOOWWWWWWOOK",
      "KROWWWWWWORK",
      ".KRRRRRRRRK.",
    ], 8, 9);
    paste(g, SPIN_PAWS, 8, 14);
    return rows(g);
  }
  function buildBehind(frame) {
    const g = blank(27, 17);
    const head = HEAD.slice();
    // wipe the face: eyes, nose and muzzle become fur
    for (let y = 4; y <= 8; y++) {
      for (let x = y === 8 ? 5 : 4; x <= (y === 8 ? 10 : 11); x++) cell(head, x, y, "O");
    }
    paste(g, head, 6, 0);
    paste(g, [
      "..KKKKKKKK..",
      "KOOOOOOOOOOK",
      "KOOOYYOOOOOK",
      "KOOOOOOOOOOK",
      ".KRRRRRRRRK.",
    ], 8, 9);
    paste(g, [".KK.", "KOYK", ".KK."], 12 + frame, 10);   // the tail stub, wagging
    paste(g, SPIN_PAWS_BACK, 8, 14);
    return rows(g);
  }

  /* HUFFING: the DOG_TOP head with its eyes squeezed shut, the cheeks puffed out
     (pink bulges either side of the muzzle) and the mouth drawn small and round. */
  function buildPuff() {
    const g = DOG_TOP.map((r) => [...r]);
    for (const x of [11, 12, 15, 16]) g[4][x] = "O";                 // eyes shut: just the lower lid line
    for (const x of [9, 10, 17, 18]) { g[6][x] = "p"; g[7][x] = "p"; }  // cheeks
    g[8][9] = "m"; g[8][18] = "m";
    g[7][12] = "K"; g[7][13] = "m"; g[7][14] = "m"; g[7][15] = "K";    // the round mouth
    g[8][13] = "K"; g[8][14] = "K";
    return g.map((r) => r.join(""));
  }

  /* torn wrapping paper: b = the colour */
  const SHRED = [["bb.", ".bb"], ["b.b", "bb."], ["bbb"]];

  const POSES = {
    puff: buildPuff(),
    back: [buildBack(0), buildBack(1)],
    sniff: [buildSniff(0), buildSniff(1)],
    turned: [buildTurned(0), buildTurned(1)],
    front: buildFront(),
    behind: [buildBehind(0), buildBehind(1)],
  };

  /* The pup's own sounds, as data for env.sfx.play: [{ freq, dur, slide, vol, at, type }]. */
  const SQUEAK = [{ freq: 620, dur: 0.07, slide: 420, vol: 0.5 }, { freq: 900, dur: 0.1, slide: -380, vol: 0.5, at: 0.09 }];
  const THUMP = [{ freq: 170, dur: 0.13, slide: -110, vol: 0.9, type: "triangle" }, { freq: 90, dur: 0.1, slide: -40, vol: 0.7, at: 0.05, type: "triangle" }];
  const SNIFF = [{ freq: 1500, dur: 0.04, slide: 500, vol: 0.2, type: "sawtooth" }, { freq: 1700, dur: 0.04, slide: 400, vol: 0.2, at: 0.07, type: "sawtooth" }];
  const ACHOO = [{ freq: 1200, dur: 0.12, slide: -200, vol: 0.3, type: "sawtooth" }, { freq: 400, dur: 0.14, slide: -250, vol: 0.5, at: 0.13, type: "square" }];
  const ZOOM = [{ freq: 300, dur: 0.25, slide: 900, vol: 0.35, type: "triangle" }];
  const BARK = [{ freq: 380, dur: 0.07, slide: -120, vol: 0.28, type: "square" }, { freq: 340, dur: 0.08, slide: -110, vol: 0.28, at: 0.12, type: "square" }];
  const RIP = [{ noise: true, freq: 3200, dur: 0.14, vol: 0.12, q: 0.6, type: "highpass" }];
  const GUST = [{ noise: true, freq: 900, dur: 0.4, vol: 0.14, q: 0.4, type: "lowpass" }];
  // a paw on the ground, by material id: [notes]
  const STEP = {
    snow: [{ noise: true, freq: 1700, dur: 0.07, vol: 0.05, q: 0.9 }],                                  // a crunch
    sand: [{ noise: true, freq: 3200, dur: 0.1, vol: 0.035, q: 0.5, type: "highpass" }],                // a hush
    pat: [{ freq: 210, dur: 0.05, slide: -70, vol: 0.05, type: "triangle" }],                           // grass and anything else
  };
  const WHEE = [{ freq: 500, dur: 0.18, slide: 700, vol: 0.3, type: "triangle" }, { freq: 900, dur: 0.14, slide: -500, vol: 0.3, at: 0.18, type: "triangle" }];

  const CLOVER = ["G", "L", "T", "p"];                 // what a roll in the grass shakes loose
  const SANDY = ["Y", "O", "W"];                       // what a shake throws off
  const ANGEL = [-12, -9, -6, -3, 0, 3, 6, 9, 12];     // where a snow angel's prints go, from the pup's middle
  const SHRED_COLORS = ["p", "Y", "S", "L", "W", "m"];
  const ROUTE = ["zoom", "trot", "shadow", "dig"];     // tricks that walk the pup about themselves
  const BUSY = ["zoom", "huff", "rip", "dig", "shadow", "shake"];

  /* TAIL WAG PACE by excitement level 0-5 (seconds per tail frame): the engine's
     wag while petted is 0.08; every pet in a streak makes it quicker. */
  const WAG = [0.22, 0.08, 0.065, 0.05, 0.04, 0.032];

  // The fetch game uses the same 5x5 hitbox at rest, in flight and in the pup's mouth.
  const BALLS = {
    grass: { name: "ball", sprite: HB.SPRITES.BALL },
    rooftop: { name: "ball", sprite: HB.SPRITES.BALL },
    snow: { name: "snowball", sprite: [".KKK.", "KWWWK", "KWWCK", "KCSBK", ".KKK."] },
    sand: { name: "beach ball", sprite: [".KKK.", "KWRYK", "KRWWK", "KBSYK", ".KKK."] },
    moondust: { name: "little star", sprite: ["..K..", ".KYK.", "KYWYK", ".KOK.", "..K.."] },
  };
  const ball = (ground) => HB.forGround(BALLS, ground, "pup.js BALLS");

  HB.packs.characters.pup = {
    id: "pup",
    trick: "fetch",    // the signature goal: the built-in ball game (or { id, goal, create }: see the header)
    noun: "pup",       // what occasion copy calls this character
    plural: "pups",
    look: "a peach puppy", // how the stage's screen-reader label describes it
    sendoff: "tail wags", // "with love & ..." on the wish card
    moveVerb: "trots over",  // how it comes when the ground is tapped: for the occasion's hint ("... and the pup trots over")
    fetchBall: (ground) => ball(ground).sprite,
    fetchName: (ground) => ball(ground).name,
    trickHint: (ground) => `Tap the ${ball(ground).name} to play fetch!`,
    treatName: "BONE",
    // the anniversary partner: cream with peach ears (fur goes cream, the ears and shade peach, the muzzle stays cream).
    // Every default swap is pinned, so the face never goes butter.
    partnerCoat: { O: "W", R: "O", W: "W", Y: "Y", D: "D", P: "P", g: "g" },
    sprites: { body: DOG_TOP, legs: LEGS, tail: TAIL, shades: SHADES, treat: BONE, poses: POSES },

    width: 24,         // body sprite width
    height: 16,        // body top to the ground line when standing
    // offscreen buffer the character is composited in: margin around the body
    // (room for the tail and hats) and total height
    buffer: { ox: 5, oy: 10, h: 30 },

    anchors: {
      head: 14,                              // x of the face centre
      mouth: { right: 15, left: 8 },         // x of the mouth from the body's left edge, by facing
      carry: { right: 13, left: 6, y: 7 },   // where a carried ball is drawn
      hat: { x: 11, y: -7 },
      crown: { x: 10, y: -5 },
      shades: { x: 10, y: 4 },
      tail: { x: -3, y: 5 },
      legs: { y: 14, sleepY: 16 },
      hit: { x: -2, y: -7, w: 28, h: 25 },   // tap box around the body
      shadowW: 18,                           // ground shadow width when standing
      speech: { y: -18, dx: 4 },             // bubble above the head, and how far it sits to the side
      hearts: { dy: -4 },                    // hearts rise from above the head
      cheer: { dy: -14 },                    // "crowned" text above the head
      snore: { dx: 6, dy: 2 },               // sleep Z, beside the head
      crumbs: { x: 20, y: 9 },               // bits that fly while eating
      hatLanding: { dx: -4, dy: -5 },        // where a flying hat lands, from the head x and body top
      treatStop: 18,                         // how far left of a treat it stops to eat
    },

    /* The pup's tricks. Nothing here runs, draws or draws a random number until
       the player has done something (a pet, a pop, a goal): the original party
       is pinned pixel for pixel, so the pup stays exactly as it always was
       until it is played with.
         PET   the first pet of a streak flops it onto its back for a belly rub;
               each further pet kicks its legs faster and wags its tail quicker;
               the 5th (10th...) ends in a lap of ZOOMIES.
         IDLE  once played with, now and then it sniffs the ground (sometimes
               ending in a sneeze) or chases its own tail: a real spin, side
               on, then front, then the other side, then its back, round
               again.                                                    */
    create(env) {
      const { state, hero, REDUCED, TARGET, particles, FEET, hearts, say, rand, pick, clamp, sfx } = env;
      const played = () => state.pets + state.pops + state.fetches + state.goals.size > 0;
      let clock = 0, nextTrick = "sniff";
      let act = null;          // { kind: "roll" | "sniff" | "chase" | "zoom", t, ... }
      let wag = 0, wagT = 0;   // tail excitement 0-5, and seconds until it calms

      const ground = env.ground;
      const matId = () => ground.material.id;
      let jetX = 0, shadowOn = false, stepAt = -1, wasIdle = false;
      const mid = () => hero.x + hero.width / 2;
      const nose = () => hero.x + (hero.facing > 0 ? 17 : hero.width - 17);     // the sniffing nose, from the ground's view

      const rollHeadX = () => hero.headX + hero.facing * 3; // the head rests a little further forward
      function puff(x, y, n, cols) {
        for (let i = 0; i < n; i++) particles.push({ kind: "pix", x, y, vx: rand(-14, 14), vy: rand(-22, -8), g: 70, drag: 1, life: 0.45, max: 0.45, color: pick(cols || ["W", "g"]) });
      }

      function startRoll(zoom) {
        const fresh = !act || act.kind !== "roll";
        act = { kind: "roll", t: 0, hold: 1.5, rubs: fresh ? 1 : act.rubs + 1, zoom: !!zoom || (act && act.zoom), flavour: fresh ? matId() : act.flavour, angel: fresh ? 0 : act.angel };
        if (fresh) { sfx.play(THUMP); puff(hero.x + hero.width / 2, FEET, 5, act.flavour === "grass" ? CLOVER : undefined); }
      }
      function startShake(zoom) {
        act = { kind: "shake", t: 0, dur: REDUCED ? 0.8 : 1.2, zoom: !!zoom, sprayed: 0 };
        sfx.play(SQUEAK);
      }
      /* the pup comes over to `left` (its left edge) and then does `then` there; nothing else is under way */
      function trotTo(left, then, extra) {
        if (act && BUSY.concat("trot").includes(act.kind)) return false;
        if (hero.state !== "idle" && hero.state !== "walk") return false;
        act = Object.assign({ kind: "trot", t: 0, then, left }, extra);
        hero.busy(4);
        if (!REDUCED && Math.abs(left - hero.x) > 3) hero.walkTo(left, false);
        return true;
      }
      function gust() {
        sfx.play(GUST);
        say("HUFF!", 0.9);
        const x = hero.headX + hero.facing * 9, y = hero.y + 8;
        for (let i = 0; i < 9; i++) particles.push({ kind: "pix", x: x + hero.facing * rand(0, 3), y: y + rand(-2, 2), vx: hero.facing * rand(40, 80), vy: rand(-16, -2), g: -4, drag: 1.2, life: 0.55, max: 0.55, color: pick(["W", "g", "C"]) });
      }
      function shred() {
        const x = act.x + rand(-5, 5), y = act.y - 4;
        for (let i = 0; i < 3; i++) particles.push({ kind: "pix", x, y, vx: rand(-30, 30), vy: rand(-55, -20), g: 120, drag: 0.6, life: 0.7, max: 0.7, color: pick(SHRED_COLORS) });
        if (act.dropped < 6) { act.dropped++; ground.drop({ sprite: pick(SHRED), x: x - 1, y, vx: rand(-26, 26), vy: rand(-70, -35), life: 9, swaps: { b: pick(SHRED_COLORS) } }); }
        sfx.play(RIP);
      }
      function startDig(toX) {
        hero.face(toX > mid() ? 1 : -1);
        act = { kind: "dig", t: 0, phase: "walk", spray: 0 };
        if (!REDUCED && Math.abs(toX - hero.width / 2 - hero.x) > 3) hero.walkTo(toX - hero.width / 2, false);
        hero.busy(4);
      }

      /* ---- events ---- */
      env.on("step", () => {                                      // a paw on the ground, whatever the ground is
        if (state.t - stepAt < 0.12) return;
        stepAt = state.t;
        sfx.play(STEP[matId()] || STEP.pat);
      });
      env.on("candleOut", (e) => {
        const c = e.candle;
        if (act && act.kind === "huff") { act.queue = Math.min(2, (act.queue || 0) + 1); return; }
        const left = c.x - 28;
        trotTo(left, "huff", { cx: c.x, queue: 0 });
      });
      env.on("giftOpen", (e) => {
        if (act && act.kind === "rip") return;
        trotTo(e.x - 24, "rip", { x: e.x, y: e.y, gift: e.gift, dropped: 0, shreds: 0 });
      });
      env.on("flyby", (e) => {
        jetX = e.x;
        if (e.phase === "exit") { shadowOn = false; return; }
        if (e.phase !== "enter" || shadowOn) return;
        if (act && BUSY.concat("trot").includes(act.kind)) return;
        if (hero.state !== "idle" && hero.state !== "walk") return;
        act = { kind: "shadow", t: 0, last: -1, x0: hero.x, dur: 2.4 };
        shadowOn = true;
        say("WOOF!", 0.9); sfx.play(BARK);
        hero.busy(3);
      });
      env.on("tap", (e) => {                                      // the ground, tapped near a pup at rest: it digs there
        if (e.took !== "ground" || !wasIdle || act) return;
        if (Math.abs(e.x - mid()) > 26) return;
        startDig(e.x);
      });
      function startZoom() {
        say("ZOOMIES!", 1.2);
        if (REDUCED) { hearts(hero.headX, hero.y - 4, 4); return; } // still completable, no lap
        sfx.play(ZOOM);
        const home = hero.x;
        act = { kind: "zoom", t: 0, last: 0, stage: 0, legs: [home - 55, home + 55, home], dust: 0 };
        hero.walkTo(act.legs[0], true);
      }

      // what a test can see of the trick in progress
      HB.packs.characters.pup.peek = () => (act ? act.kind : null);

      return {
        update(dt) {
          clock += dt;
          if (wagT > 0 && (wagT -= dt) <= 0) wag = 0;
          wasIdle = hero.state === "idle" && !act;           // the tap handler asks: was the pup at rest before this tap?
          if (!act) return;
          act.t += dt;
          // anything that gets the pup moving (a treat, the ball, a tap on the ground) ends the trick,
          // except the ones that walk it about themselves
          if (!ROUTE.includes(act.kind) && hero.state !== "idle") { act = null; return; }

          if (act.kind === "trot") {                          // on its way to the candle or the present
            if (act.t > 5) { act = null; return; }
            if (hero.state !== "idle" || act.t < 0.1) return;
            if (act.then === "huff") {
              hero.face(act.cx > mid() ? 1 : -1);
              act = { kind: "huff", t: 0, dur: 1.15, blown: false, queue: act.queue };
            } else {
              hero.face(act.x > mid() ? 1 : -1);
              act = { kind: "rip", t: 0, dur: 1.4, x: act.x, y: act.y, gift: act.gift, dropped: 0, shreds: 0 };
              say("GRRR!", 0.8);
            }
            hero.busy(2);
            return;
          }
          if (act.kind === "huff") {
            if (!act.blown && act.t >= 0.5) { act.blown = true; gust(); }
            if (act.t >= act.dur) {
              if (act.queue > 0) { act.queue--; act.t = 0; act.blown = false; }
              else { act = null; wag = 3; wagT = 3; hearts(hero.headX, hero.y - 4, 1); }
            }
            return;
          }
          if (act.kind === "rip") {
            if (!REDUCED && act.t >= act.shreds * 0.14 && act.shreds < 8) { act.shreds++; shred(); }
            else if (REDUCED && !act.shreds) { act.shreds = 8; shred(); shred(); }
            if (act.t >= act.dur) { act = null; wag = 4; wagT = 3; hearts(hero.headX, hero.y - 4, 2); say(pick(["WOOF!", "YUM!"]), 0.9); }
            return;
          }
          if (act.kind === "shadow") {                        // barks, then chases the flyer's shadow a few steps
            if (act.t >= act.dur) { act = null; if (!REDUCED) hero.walkTo(hero.x, false); return; }
            if (!REDUCED && act.t - act.last > 0.2) {
              act.last = act.t;
              hero.walkTo(clamp(jetX - hero.width / 2, act.x0 - 34, act.x0 + 34), true);
            }
            hero.busy(0.6);
            return;
          }
          if (act.kind === "dig") {
            if (act.phase === "walk") {
              if (act.t > 3) { act = null; return; }
              if (hero.state !== "idle" || act.t < 0.1) return;
              act.phase = "scrape"; act.t = 0;
              hero.busy(3);
              return;
            }
            const cols = ground.material.colors || (ground.material.printColor && [ground.material.printColor]) || ["W", "g"];
            if (act.t >= (REDUCED ? 0.5 : 1.1)) {
              const loot = ground.dig(nose());
              const dir = hero.facing;
              if (loot) {
                ground.drop({ sprite: loot.sprite, x: nose() + dir * 3 - loot.sprite[0].length / 2, y: FEET - 16, vx: dir * rand(8, 18), vy: -90, life: 14 });
                env.floatText(loot.name, nose() + dir * 3, FEET - 22, "Y");
              }
              act = null; wag = 4; wagT = 4;
              say(pick(["WOOF!", "ARF!"]), 1); hearts(hero.headX, hero.y - 4, 2); sfx.play(SQUEAK);
              hero.busy(1.5);
              return;
            }
            if (!REDUCED && Math.floor((act.t - dt) / 0.09) !== Math.floor(act.t / 0.09)) {
              for (let i = 0; i < 2; i++) particles.push({ kind: "pix", x: nose() - hero.facing * 3, y: FEET, vx: -hero.facing * rand(10, 34), vy: rand(-46, -22), g: 150, drag: 0.5, life: 0.5, max: 0.5, color: pick(cols) });
              if (act.t > 0.2) sfx.play([{ noise: true, freq: 700, dur: 0.05, vol: 0.05, q: 0.7 }]);
            }
            return;
          }
          if (act.kind === "shake") {
            if (!REDUCED && act.t >= act.sprayed * 0.07 && act.sprayed < 14) {
              act.sprayed++;
              const side = act.sprayed % 2 ? 1 : -1;
              particles.push({ kind: "pix", x: mid() + side * 8, y: hero.y + 6, vx: side * rand(24, 52), vy: rand(-34, -8), g: 120, drag: 0.6, life: 0.55, max: 0.55, color: pick(SANDY) });
            }
            if (act.t >= act.dur) {
              const zoom = act.zoom;
              act = null;
              hearts(hero.headX, hero.y - 4, 1);
              if (zoom) startZoom(); else hero.jump();
            }
            return;
          }

          if (act.kind === "roll") {
            if (act.flavour === "snow") {                      // a snow angel: the kicks press the snow
              while (act.angel < ANGEL.length && (REDUCED || act.t >= act.angel * 0.09)) { ground.print(mid() + ANGEL[act.angel], act.angel % 2 ? 1 : -1); act.angel++; }
            }
            if (act.flavour === "grass" && !REDUCED && Math.floor((act.t - dt) / 0.2) !== Math.floor(act.t / 0.2)) puff(mid(), FEET - 1, 2, CLOVER);
            if (act.t >= act.hold) {
              const zoom = act.zoom;
              act = null;
              if (zoom) startZoom(); else { hero.jump(); }
            } else if (!REDUCED && Math.floor((act.t - dt) / 0.45) !== Math.floor(act.t / 0.45) && act.rubs > 1) {
              hearts(rollHeadX(), hero.y + 2, 1);
            }
          } else if (act.kind === "sniff") {
            if (!REDUCED && Math.floor((act.t - dt) / 0.3) !== Math.floor(act.t / 0.3)) {
              sfx.play(SNIFF);
              puff(hero.headX + hero.facing * 4, FEET - 1, 2, ["g", "W"]);
            }
            if (act.t >= act.dur) {
              const sneeze = act.sneeze;
              act = null;
              if (sneeze) { say("ACHOO!", 1); sfx.play(ACHOO); puff(hero.headX + hero.facing * 6, FEET - 3, 8); hero.jump(); }
            }
          } else if (act.kind === "chase") {
            if (act.t >= act.dur) { act = null; say("WHEE!", 1); sfx.play(WHEE); hearts(hero.headX, hero.y - 4, 2); }
          } else if (act.kind === "zoom") {
            if (act.t > 9) { act = null; return; }
            if (hero.state === "walk" || hero.state === "jump") {
              act.dust -= dt;
              if (hero.state === "walk" && act.dust <= 0) {
                act.dust = 0.07;
                puff(hero.x + (hero.facing > 0 ? 2 : hero.width - 2), FEET, 1, ["rooftop", "moondust"].includes(matId()) ? ["W", "g"] : ["W", "g", "G"]);
              }
            } else if (hero.state === "idle" && act.t - act.last > 0.06) {
              act.last = act.t;
              if (++act.stage < act.legs.length) { hero.walkTo(act.legs[act.stage], true); }
              else { act = null; hearts(hero.headX, hero.y - 4, 4); sfx.play(WHEE); hero.jump(); }
            }
          }
        },

        onPet() {
          wag = Math.min(5, wag + 1);
          wagT = 7;
          const zoom = state.pets % TARGET.pet === 0;        // the 5th pet, the 10th...
          const resting = hero.state === "idle" || (act && act.kind === "roll");
          if (!resting) return false;                        // walking, eating, mid-jump: the usual hearts and hop
          if (matId() === "sand" && !(act && act.kind === "roll")) {    // on sand it shakes the sand off instead
            startShake(zoom);
            hearts(rollHeadX(), hero.y + 2, 2);
            return true;
          }
          startRoll(zoom);
          hearts(rollHeadX(), hero.y + 2, 2 + Math.min(2, act.rubs));
          sfx.play(SQUEAK);
          if (act.rubs % 2) say(pick(["WOOF!", "♥", "ARF!"]), 0.9);
          return true;
        },

        onIdle() {
          if (act) return true;                         // a trick is on: let it finish
          if (REDUCED || !played()) return false;       // untouched party: the engine's idle, byte for byte
          // Right after a fetch or a pet a spin reads as the pup glitching on the ball, not as a trick.
          if (state.t - state.lastInput < 6) return false;
          // Vary the delay, but show both tricks before repeating one.
          if (Math.random() >= 0.36) return false;
          if (nextTrick === "sniff") {
            act = { kind: "sniff", t: 0, dur: 2.4, sneeze: Math.random() < 0.45 };
            nextTrick = "chase";
          } else {
            act = { kind: "chase", t: 0, dur: 2.2 };
            nextTrick = "sniff";
          }
          return true;
        },

        pose(stateName) {
          if (stateName !== "idle") return null;
          if (act && act.kind === "roll") {
            const kick = REDUCED ? 0 : Math.floor(clock / Math.max(0.07, 0.2 - act.rubs * 0.03)) % 2;
            const hop = !REDUCED && act.t < 0.12 ? -3 : 0; // the flop: up, then down on its back
            return { body: POSES.back[kick], tail: null, face: false, hat: false, dy: hop };
          }
          if (act && act.kind === "huff") {
            if (act.blown) return { body: DOG_TOP, legs: LEGS.stand, tail: TAIL[Math.floor(clock / 0.12) % 2], dy: 0 };
            return { body: POSES.puff, legs: LEGS.stand, tail: TAIL[0], face: false, dy: REDUCED ? 0 : (act.t > 0.25 ? -1 : 0) };
          }
          if (act && (act.kind === "rip" || act.kind === "dig")) {
            // head down, worrying the paper / scraping at the ground
            if (act.kind === "dig" && act.phase === "walk") return null;
            const f = REDUCED ? 0 : Math.floor(clock / 0.07) % 2;
            return { body: POSES.sniff[f], face: false, hat: false, tail: TAIL[Math.floor(clock / 0.1) % 2] };
          }
          if (act && act.kind === "shake") {
            const f = REDUCED ? 0 : Math.floor(clock / 0.05) % 2;
            return { body: DOG_TOP, legs: f ? LEGS.splay : LEGS.stand, tail: TAIL[f], dy: f ? -1 : 0 };
          }
          if (act && act.kind === "sniff") {
            const f = REDUCED ? 0 : Math.floor(clock / 0.15) % 2;
            return { body: POSES.sniff[f], face: false, hat: false, tail: TAIL[Math.floor(clock / 0.3) % 2] };
          }
          if (act && act.kind === "chase") {
            // four frames a turn, 0.1 s each: side, face on, the other side, its back; a hop on every other frame
            const f = Math.floor(act.t / 0.1) % 4, w = Math.floor(act.t / 0.2) % 2, dy = f % 2 ? -1 : 0;
            if (f === 0) return { body: DOG_TOP, legs: LEGS.stand, tail: TAIL[w], dy: 0, face: false };
            if (f === 1) return { body: POSES.front, tail: null, dy, face: false };
            if (f === 2) return { body: POSES.turned[w], tail: null, dy: 0, face: false };
            return { body: POSES.behind[w], tail: null, dy, face: false };
          }
          if (wagT > 0 && wag > 0) {
            // petted lately: the tail goes faster the more it was petted, and it keeps the engine's breathing
            return { body: DOG_TOP, legs: LEGS.stand, tail: TAIL[Math.floor(clock / WAG[wag]) % 2], dy: Math.floor(clock / 0.6) % 2 };
          }
          return null;
        },

        drawFront(ctx) {
          if (shadowOn) {
            // the flyer's shadow slides along the ground (a dithered ellipse, so it reads as soft)
            const k = (HB.pack.scenery && HB.pack.scenery.shadow) || "P", sx = Math.round(jetX);
            for (let dy = 0; dy < 3; dy++) {
              const half = dy === 1 ? 7 : 5;
              for (let dx = -half; dx <= half; dx++) if ((dx + dy) % 2 === 0) env.dot(ctx, sx + dx, FEET + 1 + dy, k);
            }
          }
          if (act && act.kind === "chase" && !REDUCED) {
            // a swirl of dust round the whole pup, as it spins
            const cx = hero.x + hero.width / 2, cy = FEET - 4;
            for (let k = 0; k < 6; k++) {
              const a = clock * 14 + k * 1.05, x = cx + Math.cos(a) * 17, y = cy + Math.sin(a) * 3;
              if (Math.sin(a) > -0.2) { env.dot(ctx, x, y, k % 2 ? "p" : "W"); env.dot(ctx, x + 1, y, k % 2 ? "W" : "g"); }
            }
          }
          if (act && act.kind === "zoom" && hero.state === "walk") {
            // speed lines behind it
            const back = hero.facing > 0 ? -1 : 1, x0 = hero.x + (hero.facing > 0 ? -2 : hero.width + 2);
            for (let k = 0; k < 3; k++) for (let j = 0; j < 4 - k; j++) env.dot(ctx, x0 + back * (j + k * 2), FEET - 12 + k * 4, k === 1 ? "g" : "W");
          }
          if (wag >= 3 && wagT > 0 && !act && hero.state === "idle" && !REDUCED) {
            // two little flicks beside a blurring tail
            const x0 = hero.x + (hero.facing > 0 ? -5 : hero.width + 4), up = Math.floor(clock / 0.1) % 2;
            env.dot(ctx, x0, hero.y + 4 + up, "W"); env.dot(ctx, x0 - hero.facing, hero.y + 7 - up, "W");
          }
        },
      };
    },

    // 2x2 eyes and the open mouth, drawn over the body
    face: {
      eyes: { xs: [11, 15], y: 4, lid: "O" },
      mouth: { xs: [13, 14], y: 7, open: ["K", "m"] },
    },

    // sounds as data: notes of { freq, dur, slide, vol, at, type }, played by audio.js
    sounds: {
      voice: [
        { freq: 520, dur: 0.07, slide: -180, vol: 0.25 },
        { freq: 440, dur: 0.09, slide: -200, vol: 0.25, at: 0.1 },
      ],
      alert: [{ freq: 700, dur: 0.06, slide: 300, vol: 0.2 }],   // woken up, startled
    },

    voice: {
      alert: "!",                              // woken up, a balloon pops nearby
      idle: ["WOOF!", "ARF!", "YIP!"],
      pet: ["WOOF!", "♥", "ARF!"],
      fireworks: ["WOW!", "!", "OOH"],
      jetRoll: ["WOW!", "COOL!"],
      jetPass: ["ZOOM!", "WOW!", "WOOF!"],
      throw: ["!", "BALL!", "WOOF!"],
      gotBall: "GOT IT!",
      fetchAgain: "AGAIN!",
      fetchMany: "AGAIN!!",
      eaten: "YUM!",
      cheer: "WOOF WOOF",                      // a line in the wish pool
      partner: { idle: ["YIP!", "ARF!", "♥"], pet: ["♥", "AWOO!", "WOOF!"], hello: "HI!" },
    },
  };
})(window.HB);
