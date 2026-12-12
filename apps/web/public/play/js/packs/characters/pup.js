/* ==========================================================================
   CHARACTER PACK: pup
   Everything the engine needs to know about the character: its sprites, the
   anchor points where hats, shades, the tail and legs attach, its face, what
   it says, and the treat a present gives it. Palette keys come from the base
   palette (sprites.js). The engine draws it facing RIGHT and mirrors it.
   Coordinates are in sprite pixels from the body's top-left corner.

   WHAT THE PACK MAY ADD (all optional; leaving them out keeps the engine's own
   behaviour, which is what this pack does today)
     trick: "fetch" | { id, goal: (n) => ({ name, desc }), create(env) => Game }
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

  const POSES = {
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
  const WHEE = [{ freq: 500, dur: 0.18, slide: 700, vol: 0.3, type: "triangle" }, { freq: 900, dur: 0.14, slide: -500, vol: 0.3, at: 0.18, type: "triangle" }];

  /* TAIL WAG PACE by excitement level 0-5 (seconds per tail frame): the engine's
     wag while petted is 0.08; every pet in a streak makes it quicker. */
  const WAG = [0.22, 0.08, 0.065, 0.05, 0.04, 0.032];

  HB.packs.characters.pup = {
    id: "pup",
    trick: "fetch",    // the signature goal: the built-in ball game (or { id, goal, create }: see the header)
    noun: "pup",       // what occasion copy calls this character
    plural: "pups",
    look: "a peach puppy", // how the stage's screen-reader label describes it
    sendoff: "tail wags", // "with love & ..." on the wish card
    moveVerb: "trots over",  // how it comes when the ground is tapped: for the occasion's hint ("... and the pup trots over")
    trickHint: "Tap the ball to play fetch!", // the hint for its trick, standing in for "Tap the ball to play fetch!"
    treatName: "BONE",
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
      const { state, hero, REDUCED, TARGET, particles, FEET, hearts, say, rand, pick, sfx } = env;
      const played = () => state.pets + state.pops + state.fetches + state.goals.size > 0;
      let clock = 0;
      let act = null;          // { kind: "roll" | "sniff" | "chase" | "zoom", t, ... }
      let wag = 0, wagT = 0;   // tail excitement 0-5, and seconds until it calms

      const rollHeadX = () => hero.headX + hero.facing * 3; // the head rests a little further forward
      function puff(x, y, n, cols) {
        for (let i = 0; i < n; i++) particles.push({ kind: "pix", x, y, vx: rand(-14, 14), vy: rand(-22, -8), g: 70, drag: 1, life: 0.45, max: 0.45, color: pick(cols || ["W", "g"]) });
      }

      function startRoll(zoom) {
        const fresh = !act || act.kind !== "roll";
        act = { kind: "roll", t: 0, hold: 1.5, rubs: fresh ? 1 : act.rubs + 1, zoom: !!zoom || (act && act.zoom) };
        if (fresh) { sfx.play(THUMP); puff(hero.x + hero.width / 2, FEET, 5); }
      }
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
          if (!act) return;
          act.t += dt;
          // anything that gets the pup moving (a treat, the ball, a tap on the ground) ends the trick
          if (act.kind !== "zoom" && hero.state !== "idle") { act = null; return; }

          if (act.kind === "roll") {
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
                puff(hero.x + (hero.facing > 0 ? 2 : hero.width - 2), FEET, 1, ["W", "g", "G"]);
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
          startRoll(zoom);
          hearts(rollHeadX(), hero.y + 2, 2 + Math.min(2, act.rubs));
          sfx.play(SQUEAK);
          if (act.rubs % 2) say(pick(["WOOF!", "♥", "ARF!"]), 0.9);
          return true;
        },

        onIdle() {
          if (act) return true;                         // a trick is on: let it finish
          if (REDUCED || !played()) return false;       // untouched party: the engine's idle, byte for byte
          const r = Math.random();
          if (r < 0.2) act = { kind: "sniff", t: 0, dur: 2.4, sneeze: Math.random() < 0.45 };
          else if (r < 0.36) act = { kind: "chase", t: 0, dur: 2.2 };
          else return false;
          return true;
        },

        pose(stateName) {
          if (stateName !== "idle") return null;
          if (act && act.kind === "roll") {
            const kick = REDUCED ? 0 : Math.floor(clock / Math.max(0.07, 0.2 - act.rubs * 0.03)) % 2;
            const hop = !REDUCED && act.t < 0.12 ? -3 : 0; // the flop: up, then down on its back
            return { body: POSES.back[kick], tail: null, face: false, hat: false, dy: hop };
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
    },
  };
})(window.HB);
