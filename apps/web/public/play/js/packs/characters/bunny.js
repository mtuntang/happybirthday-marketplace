/* ==========================================================================
   CHARACTER PACK: bunny
   Everything the engine needs to know about the character: its sprites, the
   anchor points where hats, shades, the tail and legs attach, its face, what
   it says, its sounds, and the treat a present gives it. Palette keys come
   from the base palette (sprites.js). The engine draws it facing RIGHT and
   mirrors it. Coordinates are in sprite pixels from the body's top-left
   corner.

   What makes the bunny the bunny (see the header of pup.js for the hooks):
     gait     tiny hops: crouch, spring, peak, fall, land, with the pace at 0
              while it is on the ground, so it never glides
     trick    CARROT PATCH: tap the grass to plant a carrot; it sprouts, the
              bunny hops over, pulls it up and munches it. Every third carrot
              ends in a BINKY (a leap with a twist in the air and a sparkle)
     onPet    nose wiggle, ears flop, a contented tooth-purr, and a hind-foot
              thump (with a puff of dust) on every other pet
     onIdle   a sniff
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* --------------------------------------------------------------- BUNNY --
     24 x 19 upper body, facing RIGHT: a mochi. The head is 16 px wide and 11
     tall (most of the sprite), the body a small haunch peeking out behind it.
     Cream fur lit from the top-left, one upright ear and one that tips out
     and droops, pink insides, 3x3 round eyes with a glint (the lid is drawn
     across 3 px, see `face`), a rose nose at (12-13, 14) and blush at
     (6-7, 14) and (18-19, 14). Legs and the cotton-ball tail are separate so
     poses can be composed. BUNNY_FLOP is the same head with both ears
     flopped down, for petting and munching.                                */
  const BUNNY_TOP = [
    "......KWgK........KKKK..",
    ".....KWWWgK......KWWWgK.",
    ".....KWppgK.....KWWWWgK.",
    ".....KWppWgK...KWWpppgK.",
    ".....KWppWgK...KWpppWgK.",
    ".....KWppWgKKKKWWpppgK..",
    ".....KgWKKKKWgKKKKpgK...",
    "......KKWWWWWWWWWgKK....",
    "......KWWWWWWWWWWWgK....",
    ".....KWWWWWWWWWWWWWgK...",
    "...KKWWWWWWWWWWWWWWWgK..",
    "..KWKWWWKKKWWWWKKKWWgK..",
    ".KWWKWWWKWKWWWWKWKWWgK..",
    ".KWWKgWWKKKWWWWKKKWWgK..",
    "KgWWWKppWWWWmmWWWWppK...",
    ".KWWWWKpWWWWWWWWWWpK....",
    ".KgWWWWKggggWWggggK.....",
    "..KgggWWKKKKggKKKK......",
    "...KKKWWWgKKKK..........",
  ];
  const BUNNY_FLOP = [
    "........................",
    "........................",
    "........................",
    "........................",
    ".....K...........KKK....",
    "...KKgK.....KK..KWWgK...",
    "..KWWWgKKKKKWgKKKKpWgK..",
    ".KWWppgKWWWWWWWWWgKpWgK.",
    "KWWppWKWWWWWWWWWWWgKpWgK",
    "KWppWKWWWWWWWWWWWWWgKpgK",
    "KgggKWWWWWWWWWWWWWWWgKgK",
    ".KKKKWWWKKKWWWWKKKWWgKK.",
    ".KWWKWWWKWKWWWWKWKWWgK..",
    ".KWWKgWWKKKWWWWKKKWWgK..",
    "KgWWWKppWWWWmmWWWWppK...",
    ".KWWWWKpWWWWWWWWWWpK....",
    ".KgWWWWKggggWWggggK.....",
    "..KgggWWKKKKggKKKK......",
    "...KKKWWWgKKKK..........",
  ];
  /* drawn at (10, 11) relative to the body: a 3x3 eye is a ring with a glint */
  const LEGS = {
    stand: [
      "..KWWWWWK.KWWKWWK.......",
      "..KKKKKKK.KKKKKKK.......",
      "........................",
    ],
    // landing squash: the paws spread a pixel
    crouch: [
      ".KWWWWWWWKKWWWKWWWK.....",
      ".KKKKKKKKKKKKKKKKKK.....",
      "........................",
    ],
    // mid-hop: the feet are tucked up into the fur, nothing hangs below
    tuck: [
      "........................",
      "........................",
      "........................",
    ],
    // the hind foot is up for a thump: only the front paws touch the ground
    lift: [
      "..........KWWKWWK.......",
      "..........KKKKKKK.......",
      "........................",
    ],
    splay: [
      "..KWWWWWK.KWWKWWK.......",
      "..KKKKKKK.KKKKKKK.......",
      "........................",
    ],
    // a leap: hind feet stretched back, front paws reaching forward
    jump: [
      "KWWWWWK.........KWWWWWK.",
      ".KKKKKK.........KKKKKK..",
      "........................",
    ],
    sleep: [
      "..KgggggggggggK.........",
      "...KKKKKKKKKKK..........",
    ],
  };
  /* round cotton-ball tail, drawn at (-4, +12) relative to the body */
  const TAIL = [
    [
      "..KK..",
      ".KWWK.",
      "KWWWWK",
      "KWWWgK",
      ".KggK.",
      "..KK..",
    ],
    [
      "......",
      "..KK..",
      ".KWWK.",
      "KWWWWK",
      "KWWWgK",
      ".KggK.",
    ],
  ];
  /* drawn at (9, 11) relative to the body */
  const SHADES = [
    "KKKKKKKK",
    ".KC..KC.",
  ];
  const CARROT = [
    "..KKKKK.KK",
    ".KOYOORKGK",
    "KOOORRRKLG",
    ".KRRRRKGGK",
    "..KKKKK.KK",
  ];

  /* ------------------------------------------------ pixel edits for poses */
  const edit = (grid, edits) => grid.map((row, y) => {
    const out = row.split("");
    for (const [ex, ey, ch] of edits) if (ey === y) out[ex] = ch;
    return out.join("");
  });
  const both = (f) => [...f(8), ...f(15)]; // the same edit on both eyes
  // eyes: blissful ^ ^ (a pet, a bite), a closed line
  const HAPPY = both((x) => [[x, 11, "W"], [x + 1, 11, "K"], [x + 2, 11, "W"], [x, 12, "K"], [x + 1, 12, "W"], [x + 2, 12, "K"], [x, 13, "W"], [x + 1, 13, "W"], [x + 2, 13, "W"]]);
  // nose wiggle: the rose nose steps left or right of centre
  const NOSE = {
    mid: [],
    left: [[12, 14, "W"], [13, 14, "W"], [11, 14, "m"], [12, 14, "m"]],
    right: [[12, 14, "W"], [13, 14, "W"], [13, 14, "m"], [14, 14, "m"]],
  };
  // chewing: the mouth opens under the nose
  const CHEW = [[12, 15, "K"], [13, 15, "K"], [12, 16, "m"], [13, 16, "m"]];
  // pulse the blush rose while it chews
  const CHEEKS = [[6, 14, "m"], [7, 14, "m"], [18, 14, "m"], [19, 14, "m"]];

  // sampling a sprite sideways, about the face centre, makes a turn in the air:
  // k = 1 is the sprite, 0 < k < 1 a narrower view of it, a negative k the back of it
  const WIDE = 26;
  const turned = (grid, k) => grid.map((row) => {
    let out = "";
    for (let x = 0; x < WIDE; x++) {
      const src = Math.round(12.5 + (x - 12.5) / k);
      out += src >= 0 && src < row.length ? row[src] : ".";
    }
    return out;
  });

  const TURN = [0.7, 0.28, -0.7, -1, -0.7, -0.28, 0.7];

  // the tail ball with its centre at column `cx` of the body (it is drawn from the tail anchor, x = -4)
  const tailAt = (cx) => variant(`tail${cx}`, () => TAIL[0].map((row) => ".".repeat(cx + 1) + row));

  const variants = {};
  const variant = (key, make) => variants[key] || (variants[key] = make());
  const body = (ears, eyes, nose, chew, cheeks) => variant(`${ears}|${eyes}|${nose}|${chew}|${cheeks}`, () => {
    let g = ears === "flop" ? BUNNY_FLOP : BUNNY_TOP;
    const edits = [];
    if (eyes === "happy") edits.push(...HAPPY);
    edits.push(...NOSE[nose]);
    if (chew) edits.push(...CHEW);
    if (cheeks) edits.push(...CHEEKS);
    return edit(g, edits);
  });
  const view = (grid, k) => variant(`${grid === LEGS.jump ? "legs" : "body"}${grid[0]}${k}`, () => turned(grid, k));

  /* ---------------------------------------------------- sounds, as notes */
  const PURR = Array.from({ length: 11 }, (_, i) => ({ freq: 1650 + (i % 2) * 260, dur: 0.022, vol: 0.075, type: "square", at: i * 0.05 })); // teeth
  const THUMP = [
    { freq: 170, dur: 0.11, slide: -120, vol: 0.34, type: "sine" },
    { freq: 85, dur: 0.14, slide: -40, vol: 0.28, type: "triangle", at: 0.01 },
  ];
  const BINKY = [523, 659, 784, 1047, 1319].map((f, i) => ({ freq: f, dur: 0.09, vol: 0.12, type: "triangle", at: i * 0.05 }));

  /* ---------------------------------------------------- the carrot patch */
  const MOUND = [
    "..KKKKK..",
    ".KPPPPPK.",
    "KPDDDDDPK",
    ".KKKKKKK.",
  ];
  const SPROUT = [
    "...K.K...",
    "..KLKLK..",
    "...KGK...",
    ...MOUND,
  ];
  const LEAVES = [
    "K..K.K..K",
    "KLKKLKKLK",
    ".KGKGKGK.",
    "..KGGGK..",
    "...KGK...",
    ...MOUND,
  ];
  const RIPE = [
    "K..K.K..K",
    "KLKKLKKLK",
    ".KGKGKGK.",
    "..KGGGK..",
    "..KOYOK..",
    ".KPOOORK.",
    "KPDOORDPK",
    ".KKKKKKK.",
  ];
  const STAGES = [SPROUT, LEAVES, RIPE];
  const GROW = [0, 0.5, 1.1]; // seconds of age at which each stage begins
  const TARGET_CARROTS = 3;

  // the pack's own runtime state, shared by the trick and the reactions (one card, one bunny)
  const B = {};
  const reset = () => Object.assign(B, {
    patches: [], eaten: 0, job: null, munch: null, binky: null,
    petT: 0, petN: 0, thumpT: 0, sniffT: 0,
  });
  reset();

  HB.packs.characters.bunny = {
    id: "bunny",
    noun: "bunny",       // what occasion copy calls this character
    plural: "bunnies",
    look: "a cream bunny with long ears", // how the stage's screen-reader label describes it
    sendoff: "nose wiggles", // "with love & ..." on the wish card
    moveVerb: "hops over",  // how it comes when the ground is tapped: for the occasion's hint ("... and the bunny hops over")
    trickHint: "Tap the grass to plant a carrot!", // the hint for its trick, standing in for "Tap the ball to play fetch!"
    treatName: "CARROT",
    sprites: { body: BUNNY_TOP, legs: LEGS, tail: TAIL, shades: SHADES, treat: CARROT },

    width: 24,         // body sprite width
    height: 19,        // body top to the ground line when standing: ears and head, no neck
    // offscreen buffer the character is composited in: margin around the body
    // (room for the tail and a hop) and total height
    buffer: { ox: 5, oy: 6, h: 30 },

    anchors: {
      head: 13,                              // x of the face centre
      mouth: { right: 14, left: 9 },         // x of the mouth from the body's left edge, by facing
      carry: { right: 13, left: 6, y: 12 },  // where a carried ball is drawn
      hat: { x: 10, y: 0 },                  // between the ears, its base on the head
      crown: { x: 9, y: 2 },
      shades: { x: 9, y: 11 },
      tail: { x: -4, y: 12 },
      legs: { y: 18, sleepY: 19 },
      hit: { x: -2, y: 0, w: 28, h: 22 },    // tap box around the body
      shadowW: 18,                           // ground shadow width when standing
      speech: { y: -13, dx: 4 },             // bubble above the head, and how far it sits to the side
      hearts: { dy: -4 },                    // hearts rise from above the ears
      cheer: { dy: -12 },                    // "crowned" text above the ears
      snore: { dx: 6, dy: 8 },               // sleep Z, beside the head
      crumbs: { x: 17, y: 15 },              // bits that fly while eating
      hatLanding: { dx: -4, dy: 0 },         // where a flying hat lands, from the head x and body top
      treatStop: 17,                         // how far left of a treat it stops to eat
    },

    // 3x3 eyes and the open mouth, drawn over the body. The lid is drawn across 3 px, so each eye lists two x's.
    face: {
      eyes: { xs: [8, 9, 15, 16], y: 12, lid: "W" },
      mouth: { xs: [12, 13], y: 15, open: ["K", "m"] },
    },

    // tiny hops: crouch, spring, peak, fall, land. The pace is 0 on the ground, so it rests between hops.
    gait: {
      period: { walk: 0.075, run: 0.05 },
      bob: [1, -1, -2, -1, 1],
      legs: ["crouch", "tuck", "tuck", "tuck", "crouch"],
      speed: [0, 1.5, 1.5, 1.2, 0],
    },

    // sounds as data: notes of { freq, dur, slide, vol, at, type }, played by audio.js
    sounds: {
      voice: [                                // a soft squeak: two quick high sine peeps
        { freq: 1300, dur: 0.05, slide: 450, vol: 0.14, type: "sine" },
        { freq: 1750, dur: 0.07, slide: -500, vol: 0.12, type: "sine", at: 0.06 },
      ],
      alert: [                                // woken up: one startled squeak
        { freq: 1100, dur: 0.06, slide: 800, vol: 0.14, type: "sine" },
      ],
      purr: PURR,                             // the pack's own: played through the voice slot, see `note`
      thump: THUMP,
      binky: BINKY,
    },

    voice: {
      alert: "!",                              // woken up, a balloon pops nearby
      idle: ["BOING!", "SNIFF SNIFF", "SQUEAK!"],
      pet: ["SQUEAK!", "♥", "SNIFF SNIFF", "THUMP!"],
      fireworks: ["WOW!", "!", "OOH"],
      jetRoll: ["WOW!", "COOL!"],
      jetPass: ["ZOOM!", "WOW!", "BOING!"],
      throw: ["!", "BALL!", "BOING!"],
      gotBall: "GOT IT!",
      fetchAgain: "AGAIN!",
      fetchMany: "AGAIN!!",
      eaten: "CRUNCH!",
      cheer: "BOING BOING",                   // a line in the wish pool
    },

    trick: {
      id: "patch",
      goal: () => ({
        name: "CARROT PATCH",
        desc: `Tap the grass to plant carrots and the bunny hops over to munch them. Eat ${TARGET_CARROTS} and it BINKYs`,
      }),
      create(env) {
        reset();
        const { FEET, REDUCED, hero } = env;
        const ground = (y) => y >= FEET + 3 && y <= env.LH - 1; // the grass in front of the bunny's feet
        const age = (p) => (REDUCED ? 9 : p.age);
        const stage = (p) => (age(p) >= GROW[2] ? 2 : age(p) >= GROW[1] ? 1 : 0);
        const mouthX = () => hero.x + (hero.facing > 0 ? 14 : 9);

        function plant(x, y) {
          if (B.patches.filter((p) => p.state !== "gone").length >= 6) { env.floatText("FULL!", x, y - 8, "p"); return; }
          const p = { x: Math.round(env.clamp(x, 18, env.LW - 18)), y: Math.round(env.clamp(y, FEET + 5, FEET + 11)), age: 0, state: "grow", fade: 0 };
          B.patches.push(p);
          env.sfx.click();
          env.burst(p.x, p.y - 2, 7, { colors: ["P", "D", "g"], angle: -Math.PI / 2, spread: 1, min: 12, max: 30, up: 12 });
        }

        // the bunny goes for the nearest ripe carrot
        function claim() {
          const ripe = B.patches.filter((p) => p.state === "grow" && stage(p) === 2);
          if (!ripe.length) return;
          const cx = hero.x + hero.width / 2;
          ripe.sort((a, b) => Math.abs(a.x - cx) - Math.abs(b.x - cx));
          B.job = { patch: ripe[0], tries: 0, t: 0 };
          ripe[0].state = "claimed";
          go(B.job);
        }
        function go(job) {
          const p = job.patch, face = p.x >= hero.x + hero.width / 2 ? 1 : -1;
          hero.walkTo(p.x - (face > 0 ? 14 : 9), true);
          job.tries++;
        }

        function pull(p) {
          p.state = "pulled";
          p.fade = 1.2;
          env.sfx.pop();
          env.burst(p.x, p.y - 3, 10, { colors: ["G", "L", "P", "D"], angle: -Math.PI / 2, spread: 1.1, min: 15, max: 40, up: 25 });
          B.munch = { patch: p, t: 0, bites: 0, from: [p.x - 5, p.y - 8] };
        }

        function finish() {
          B.munch = null; B.job = null;
          B.eaten++;
          env.hearts(hero.headX, hero.y - 4, 3);
          env.say("CRUNCH!", 1);
          env.floatText(`CARROT ${Math.min(B.eaten, TARGET_CARROTS)}/${TARGET_CARROTS}`, hero.headX, hero.y - 10, "O");
          if (B.eaten >= TARGET_CARROTS) env.unlock("patch");
          if (B.eaten >= TARGET_CARROTS && B.eaten % TARGET_CARROTS === 0) startBinky();
        }

        function startBinky() {
          hero.jump();
          if (hero.state !== "jump") return;
          B.binky = { t: 0, spark: 0 };
          env.floatText("BINKY!", hero.headX, hero.y - 20, "Y", { scale: 2, life: 1.8 });
          note(env, BINKY);
        }

        return {
          click(x, y) {
            if (!ground(y)) return false;
            plant(x, y);
            return true;
          },

          update(dt) {
            for (const p of B.patches) {
              const was = stage(p);
              if (p.state === "grow" || p.state === "claimed") p.age += dt;
              if (was < 2 && stage(p) === 2) { env.sfx.twinkle(); env.burst(p.x, p.y - 8, 6, { colors: ["Y", "W", "O"], min: 10, max: 25, up: 10 }); } // ripe: ding
              if (p.state === "pulled") { p.fade -= dt; if (p.fade <= 0) p.state = "gone"; }
            }
            B.patches = B.patches.filter((p) => p.state !== "gone");

            if (B.binky) {
              B.binky.t += dt;
              if (hero.state !== "jump" && B.binky.t > 0.1) B.binky = null;
              else if (!REDUCED) {
                B.binky.spark -= dt;
                if (B.binky.spark <= 0) {
                  B.binky.spark = 0.05;
                  env.particles.push({ kind: "pix", x: hero.x + 12 + env.rand(-8, 8), y: hero.y + 8 + env.rand(-4, 8), vx: env.rand(-10, 10), vy: env.rand(-20, 4), g: 20, drag: 1, life: 0.6, max: 0.6, ramp: HB.FIRE_RAMPS.gold });
                }
              }
              return;
            }

            const j = B.job;
            if (B.munch) {
              if (hero.state !== "idle") return; // a hop or a nap waits for the bunny to settle
              const m = B.munch;
              m.t += dt;
              const bite = Math.floor(m.t / 0.26);
              if (m.t > 0.22 && bite + 1 > m.bites) {
                m.bites = Math.min(4, bite + 1);
                env.sfx.chomp();
                env.particles.push({ kind: "pix", x: mouthX(), y: hero.y + 15, vx: env.rand(-12, 12), vy: -20, g: 120, drag: 0, life: 0.5, max: 0.5, color: "O" });
              }
              if (m.bites >= 4 && m.t > 1.2) finish();
              return;
            }
            if (!j) { claim(); if (B.job && hero.state === "sleep") hero.jump(); return; } // a nap ends for a ripe carrot
            j.t += dt;
            if (hero.state === "idle") {
              if (Math.abs(mouthX() - j.patch.x) <= 10 || j.tries >= 8) pull(j.patch);
              else go(j);
            } else if (j.t > 9) { j.patch.state = "grow"; B.job = null; } // lost on the way: let it try again
          },

          drawMid(ctx) {
            for (const p of B.patches) {
              if (p.state === "gone") continue;
              const grid = p.state === "pulled" ? MOUND : STAGES[stage(p)];
              if (p.state === "pulled" && p.fade < 0.35 && Math.floor(p.fade * 20) % 2) continue; // blink out
              const sway = !REDUCED && stage(p) > 0 && p.state !== "pulled" && Math.floor(env.state.t * 2 + p.x) % 2 === 0; // the leaves flutter
              env.draw(ctx, grid, p.x - 4, p.y - grid.length, { flip: sway });
            }
          },

          // the carrot in the bunny's paws, shorter with every bite
          drawFront(ctx) {
            const m = B.munch;
            if (!m) return;
            const cols = 10 - m.bites * 2.5;
            if (cols < 1) return;
            const w = Math.round(cols), crop = CARROT.map((r) => r.slice(0, w)); // the leafy end goes first
            const mx = hero.x + (hero.facing > 0 ? 15 : 9);
            const k = Math.min(1, m.t / 0.25); // flies up from the ground into the paws
            const tx = hero.facing > 0 ? mx - w : mx, ty = hero.y + 14;
            const x = m.from[0] + (tx - m.from[0]) * k, y = m.from[1] + (ty - m.from[1]) * k - Math.sin(k * Math.PI) * 6;
            env.draw(ctx, crop, x, y, { flip: hero.facing < 0 });
          },

          next() {
            if (env.state.goals.has("patch") || B.patches.length || B.munch || B.job) return null;
            const left = hero.x + hero.width / 2 < env.LW / 2;
            return [Math.round(env.clamp(hero.x + hero.width / 2 + (left ? 40 : -40), 24, env.LW - 24)), FEET + 7];
          },
        };
      },
    },

    create(env) {
      const { hero, REDUCED } = env;
      let tick = 0;
      const dust = () => env.particles.push(...Array.from({ length: 4 }, () => ({ kind: "pix", x: hero.x + (hero.facing > 0 ? 6 : 18) + env.rand(-3, 3), y: env.FEET, vx: env.rand(-14, 14) * (hero.facing > 0 ? -1 : 1), vy: env.rand(-22, -8), g: 60, drag: 1, life: 0.4, max: 0.4, color: "g" })));
      const settle = () => hero.walkTo(hero.x); // stop where it is: it is being petted

      return {
        update(dt) {
          tick += dt;
          B.petT = Math.max(0, B.petT - dt);
          B.sniffT = Math.max(0, B.sniffT - dt);
          if (B.thumpT > 0) {
            const before = B.thumpT;
            B.thumpT = Math.max(0, B.thumpT - dt);
            // each thump lands when the foot comes down
            for (const edge of [0.39, 0.13]) if (before > edge && B.thumpT <= edge) { note(env, THUMP); dust(); }
          }
        },

        onPet(count) {
          const n = ((count - 1) % 5) + 1;
          B.petT = 1.6; B.petN = n;
          settle();
          note(env, PURR);
          env.hearts(hero.headX, hero.y - 4, n === 5 ? 5 : 3);
          if (n % 2 === 0) B.thumpT = 0.52;
          env.say(n % 2 === 0 ? "THUMP!" : n === 5 ? "♥" : env.pick(["SQUEAK!", "SNIFF SNIFF"]), 1.1);
          return true;
        },

        onIdle() {
          if (B.job || B.munch || B.patches.length) return true; // busy with a carrot
          if (Math.random() < 0.4) { B.sniffT = 1.3; env.say("SNIFF SNIFF", 1.2); return true; }
          return false;
        },

        pose(state) {
          if (state === "jump" && B.binky) {
            // a full turn about its own axis, seen as 0.7 wide, edge-on, the back of it, and round again
            const i = Math.floor((B.binky.t - 0.08) / 0.055);
            if (REDUCED || i < 0 || i >= TURN.length) return { body: BUNNY_TOP, legs: LEGS.jump };
            const k = TURN[i];
            return { body: view(BUNNY_TOP, k), legs: view(LEGS.jump, k), tail: Math.abs(k) < 0.5 ? null : tailAt(Math.round(12.5 - 13.5 * k)) }; // the cotton tail turns with it
          }
          if (state !== "idle") return null;
          const flip = REDUCED ? 0 : Math.floor(tick / 0.12) % 2;
          if (B.munch && B.munch.t > 0.2) {
            const m = B.munch, open = !REDUCED && Math.floor(m.t / 0.13) % 2 === 0 && m.bites < 4;
            return { body: body("flop", "happy", flip ? "left" : "right", open, open), legs: LEGS.crouch, dy: 1, face: false };
          }
          if (B.thumpT > 0) {
            const up = B.thumpT > 0.39 || (B.thumpT <= 0.26 && B.thumpT > 0.13); // up, down (thump), up, down (thump)
            return { body: body("flop", "happy", "mid", false, false), legs: up ? LEGS.lift : LEGS.crouch, dy: up ? -1 : 1, face: false };
          }
          if (B.petT > 0) return { body: body("flop", "happy", flip ? "left" : "right", false, false), legs: LEGS.stand, face: false };
          if (B.sniffT > 0) return { body: body("base", "open", flip ? "left" : "right", false, false), legs: LEGS.stand };
          return null;
        },
      };
    },
  };

  /* A pack's own sounds play through the engine's voice slot, so they keep its master volume and mute. */
  function note(env, notes) {
    const sounds = HB.pack.character.sounds, own = sounds.voice;
    sounds.voice = notes;
    try { env.sfx.voice(); } finally { sounds.voice = own; }
  }
})(window.HB);
