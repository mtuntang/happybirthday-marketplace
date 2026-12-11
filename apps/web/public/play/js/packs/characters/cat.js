/* ==========================================================================
   CHARACTER PACK: cat
   Everything the engine needs to know about the character: its sprites, the
   anchor points where hats, shades, the tail and legs attach, its face, what
   it says, its sounds, and the treat a present gives it. Palette keys come
   from the base palette (sprites.js). The engine draws it facing RIGHT and
   mirrors it. Coordinates are in sprite pixels from the body's top-left
   corner.

   What makes the cat the cat (see the header of pup.js for the hooks):
     gait     a slink: low, slow and smooth, a hair of speed variation
     trick    LASER CHASE: tap the grass to aim a laser dot. The cat stalks it,
              wiggles its rump, then pounces. The dot slips away once, to
              keep it honest. Three catches
     onPet    a purr (a low rumble), kneading paws, a slow blink; sometimes the
              3rd pet earns a dismissive tail flick; the 5th melts it into a loaf
     onIdle   grooms a paw, or loafs
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* ---------------------------------------------------------------- CAT --
     24 x 14 upper body, facing RIGHT: chibi proportions (big round head,
     small body), lilac fur lit from the top-left, pointy ears with pink
     insides, 2x2 shiny eyes at (11-12, 5-6) and (15-16, 5-6), a button nose
     at (13-14, 7) and a little "w" mouth. Legs/tail are separate so poses
     can be composed.                                                     */
  const CAT_TOP = [
    "........K..........K....",
    ".......KpK........KpK...",
    "......KpppK......KpppK..",
    "......KDpDKKKKKKKKDpDK..",
    "......KgDDDDPDDPDDDDPK..",
    "......KgDDDKWDDKWDDDPK..",
    "......KgDDDKKDDKKDDDPK..",
    "......KDDDpWWmmWWpDDPK..",
    "......KDDDDWKWWKWDDDPK..",
    ".......KDDWWWWWWWWDPK...",
    ".KKKKKKKKKKKKKKKKKKK....",
    "KgDDDDDDDDWWWWWK........",
    "KDDDDDDDDDWWWWK.........",
    ".KPPPPPPPPPWWWK.........",
  ];
  const LEGS = {
    stand: [
      ".KDK.KPK.KWKKWK.........",
      ".KDK.KPK.KWKKWK.........",
      ".KKK.KKK.KKKKKK.........",
    ],
    splay: [
      ".KDK..KPK.KWK.KWK.......",
      "KDK....KPKKWK...KWK.....",
      "KKK....KKKKKK...KKK.....",
    ],
    jump: [
      "KDK..........KWK........",
      "KK.............KK.......",
      "........................",
    ],
    sleep: [
      ".KKKKKKKKKKKKWWWWK......",
    ],
    // stalking: the body drops 2 px, so only the feet show under it
    crouch: [
      "........................",
      ".KDK.KPK.KWKKWK.........",
      ".KKK.KKK.KKKKKK.........",
    ],
    // the rump wiggle: the hind legs shuffle a pixel left, a pixel right
    wiggleA: [
      "........................",
      "KDK.KPK..KWKKWK.........",
      "KKK.KKK..KKKKKK.........",
    ],
    wiggleB: [
      "........................",
      "..KDK.KPKKWKKWK.........",
      "..KKK.KKKKKKKKK.........",
    ],
    // the pounce: hind legs stretched back, front paws reaching for the dot
    pounce: [
      "KDDK.........KWWWWWK....",
      ".KKK.........KKKKKKK....",
      "........................",
    ],
    // kneading: the front paws press in turn, one lifted while the other is down
    kneadA: [
      ".KDK.KPK....KWK.........",
      ".KDK.KPK.KWKKWK.........",
      ".KKK.KKK.KKKKKK.........",
    ],
    kneadB: [
      ".KDK.KPK.KWK............",
      ".KDK.KPK.KWKKWK.........",
      ".KKK.KKK.KKKKKK.........",
    ],
  };
  /* curled tail, drawn at (-3, +2) relative to the body: the grids have 4 blank rows on top so
     a tail held high has room to go up. A curl sits where it always did, at rows 4-8. */
  const BLANK = ["......", "......", "......", "......"];
  const TAIL = [
    [
      ...BLANK,
      "..KK..",
      ".KWWK.",
      ".KDDK.",
      "..KDDK",
      "...KDK",
    ],
    [
      ...BLANK,
      ".KK...",
      "KWWK..",
      "KDDK..",
      ".KDDK.",
      "..KDDK",
    ],
  ];
  // held high and quivering: the stalk
  const TAIL_UP = [
    [
      "..KK..",
      ".KWWK.",
      ".KDDK.",
      ".KDDK.",
      ".KDDK.",
      ".KDDK.",
      ".KDDK.",
      "..KDDK",
      "...KDK",
    ],
    [
      "...KK.",
      "..KWWK",
      "..KDDK",
      ".KDDK.",
      ".KDDK.",
      ".KDDK.",
      ".KDDK.",
      "..KDDK",
      "...KDK",
    ],
  ];
  // lashing back: the tail flicks out and over
  const TAIL_FLICK = [
    "KK....",
    "KWK...",
    ".KDK..",
    ".KDK..",
    "..KDK.",
    "..KDK.",
    "..KDDK",
    "..KDDK",
    "...KDK",
  ];
  /* drawn at (10, 5) relative to the body */
  const SHADES = [
    "KKKKKKKK",
    ".KC..KC.",
  ];
  const FISH = [
    "K..KKK..",
    "KKKCSSK.",
    "KBBSSKSK",
    "KKKSBBK.",
    "K..KKK..",
  ];

  /* ------------------------------------------------ pixel edits for poses */
  const edit = (grid, edits) => grid.map((row, y) => {
    const out = row.split("");
    for (const [ex, ey, ch] of edits) if (ey === y) out[ex] = ch;
    return out.join("");
  });
  // eyes shut: the lid is drawn over the glint, leaving the line below
  const SHUT = [[11, 5, "D"], [12, 5, "D"], [15, 5, "D"], [16, 5, "D"]];
  // a front paw raised to the face, up (a lick) and down
  const PAW = (y) => [[15, y, "K"], [16, y, "W"], [17, y, "W"], [18, y, "K"], [15, y + 1, "K"], [16, y + 1, "W"], [17, y + 1, "W"], [18, y + 1, "K"], [16, y + 2, "K"], [17, y + 2, "K"]];
  const CAT_SHUT = edit(CAT_TOP, SHUT);
  const CAT_LICK = [edit(CAT_TOP, [...SHUT, ...PAW(8)]), edit(CAT_TOP, [...SHUT, ...PAW(7)])];

  /* ---------------------------------------------------- sounds, as notes */
  // a purr is a low rumble in pulses; a deeper, longer one when it melts
  const purr = (n) => Array.from({ length: n }, (_, i) => [
    { freq: 82, dur: 0.06, vol: 0.2, type: "sawtooth", at: i * 0.065 },
    { freq: 164, dur: 0.05, vol: 0.07, type: "triangle", at: i * 0.065 },
  ]).flat();
  const PURR = purr(14), PURR_DEEP = purr(30);
  const POUNCE = [
    { freq: 900, dur: 0.05, slide: 600, vol: 0.1, type: "triangle" },
    { freq: 220, dur: 0.12, slide: -120, vol: 0.18, type: "triangle", at: 0.28 },
  ];
  const WHIFF = [{ freq: 520, dur: 0.18, slide: -300, vol: 0.12, type: "triangle" }];

  const SLEEP_Y = 16;    // where the engine puts the sleep legs (anchors.legs.sleepY)
  const TARGET_CATCHES = 3;
  const STANDOFF = 26;   // how far from the dot it stops to wiggle
  const POUNCE_FROM = 14; // and how close it creeps before it springs

  // the pack's own runtime state, shared by the trick and the reactions (one card, one cat)
  const C = {};
  const reset = () => Object.assign(C, {
    dot: null, phase: "none", t: 0, wiggleFor: 0.9, left: false, dodge: false, caught: 0,
    petT: 0, petKind: "", groomT: 0, loafT: 0,
  });
  reset();

  HB.packs.characters.cat = {
    id: "cat",
    noun: "cat",       // what occasion copy calls this character
    plural: "cats",
    look: "a lilac cat", // how the stage's screen-reader label describes it
    sendoff: "purrs", // "with love & ..." on the wish card
    moveVerb: "slinks over",  // how it comes when the ground is tapped: for the occasion's hint ("... and the cat slinks over")
    trickHint: "Tap the grass to aim the laser dot!", // the hint for its trick, standing in for "Tap the ball to play fetch!"
    treatName: "FISH",
    sprites: { body: CAT_TOP, legs: LEGS, tail: TAIL, shades: SHADES, treat: FISH },

    width: 24,         // body sprite width
    height: 16,        // body top to the ground line when standing
    // offscreen buffer the character is composited in: margin around the body
    // (room for the tail and hats) and total height
    buffer: { ox: 5, oy: 10, h: 30 },

    anchors: {
      head: 14,                              // x of the face centre
      mouth: { right: 15, left: 8 },         // x of the mouth from the body's left edge, by facing
      carry: { right: 13, left: 6, y: 8 },   // where a carried ball is drawn
      hat: { x: 11, y: -4 },
      crown: { x: 10, y: -2 },
      shades: { x: 10, y: 5 },
      tail: { x: -3, y: 2 },                 // the tail grids start 4 rows above where a curl sits
      legs: { y: 14, sleepY: 16 },
      hit: { x: -2, y: -5, w: 28, h: 24 },   // tap box around the body
      shadowW: 18,                           // ground shadow width when standing
      speech: { y: -17, dx: 4 },             // bubble above the head, and how far it sits to the side
      hearts: { dy: -4 },                    // hearts rise from above the head
      cheer: { dy: -12 },                    // "crowned" text above the head
      snore: { dx: 6, dy: 3 },               // sleep Z, beside the head
      crumbs: { x: 19, y: 9 },               // bits that fly while eating
      hatLanding: { dx: -4, dy: -2 },        // where a flying hat lands, from the head x and body top
      treatStop: 18,                         // how far left of a treat it stops to eat
    },

    // 2x2 eyes and the open mouth, drawn over the body
    face: {
      eyes: { xs: [11, 15], y: 5, lid: "D" },
      mouth: { xs: [13, 14], y: 8, open: ["K", "m"] },
    },

    // a slink: slow, smooth steps with the body held low (it drops 1-2 px) and the pace swelling and easing
    gait: {
      period: { walk: 0.15, run: 0.07 },
      bob: [1, 2, 1, 2],
      legs: ["stand", "splay", "stand", "splay"],
      speed: [1.1, 0.85, 1.1, 0.85],
    },

    // sounds as data: notes of { freq, dur, slide, vol, at, type }, played by audio.js
    sounds: {
      voice: [                                // mee-ow: up, then down
        { freq: 520, dur: 0.12, slide: 380, vol: 0.2, type: "triangle" },
        { freq: 900, dur: 0.2, slide: -480, vol: 0.2, type: "triangle", at: 0.12 },
      ],
      alert: [                                // woken up: a short, sharp mrp
        { freq: 650, dur: 0.05, slide: 500, vol: 0.18, type: "triangle" },
        { freq: 1150, dur: 0.06, slide: -250, vol: 0.14, type: "triangle", at: 0.05 },
      ],
      purr: PURR,                             // the pack's own: played through the voice slot, see `note`
      purrDeep: PURR_DEEP,
      pounce: POUNCE,
      whiff: WHIFF,
    },

    voice: {
      alert: "!",                              // woken up, a balloon pops nearby
      idle: ["MEOW!", "MRRP!", "MEW!"],
      pet: ["PRRR", "♥", "MRRP!"],
      fireworks: ["WOW!", "!", "OOH"],
      jetRoll: ["WOW!", "COOL!"],
      jetPass: ["ZOOM!", "WOW!", "MEOW!"],
      throw: ["!", "BALL!", "MRRP!"],
      gotBall: "GOT IT!",
      fetchAgain: "AGAIN!",
      fetchMany: "AGAIN!!",
      eaten: "YUM!",
      cheer: "MEOW MEOW",                      // a line in the wish pool
    },

    trick: {
      id: "pounce",
      goal: () => ({
        name: "LASER CHASE",
        desc: `Tap the grass to aim a laser dot. The cat stalks it, wiggles and POUNCES. Catch it ${TARGET_CATCHES} times`,
      }),
      create(env) {
        reset();
        const { FEET, REDUCED, hero } = env;
        const ground = (y) => y >= FEET + 3 && y <= env.LH - 1; // the grass in front of the cat's feet

        function aim(x, y) {
          const first = !C.dot;
          C.dot = { x: Math.round(env.clamp(x, 8, env.LW - 8)), y: Math.round(env.clamp(y, FEET + 4, FEET + 9)), t: 0, dodged: false };
          if (C.phase === "none" || C.phase === "stalk" || C.phase === "turn") { C.phase = "stalk"; C.t = 0; hero.walkTo(hero.x); } // look up from whatever it was doing
          env.sfx.click();
          if (first) env.say("?", 0.8);
          if (hero.state === "sleep") hero.jump();
        }

        function pounce(dir) {
          hero.jump();
          if (hero.state !== "jump") return;
          C.phase = "pounce"; C.left = false; C.t = 0; C.dir = dir;
          C.dodge = C.caught === 1 && !C.dot.dodged; // the second dot slips away once
          note(env, POUNCE);
        }

        function land() {
          const d = C.dot;
          if (C.dodge) { // it was never there
            C.dodge = false;
            C.phase = "stalk"; C.t = 0;
            env.say("MRRP?", 1);
            env.floatText("MISS!", hero.headX, hero.y - 8, "p");
            note(env, WHIFF);
            return;
          }
          C.caught++;
          C.dot = null; C.phase = "none"; C.groomT = 1.8; // it meant to do that
          env.burst(d.x, d.y - 2, 12, { colors: ["R", "m", "W", "p"], min: 15, max: 40, up: 25 });
          env.sfx.chomp();
          env.sfx.twinkle();
          env.hearts(hero.headX, hero.y - 4, 3);
          env.say("GOT IT!", 1);
          env.floatText(`CAUGHT ${Math.min(C.caught, TARGET_CATCHES)}/${TARGET_CATCHES}`, d.x, d.y - 10, "L");
          if (C.caught >= TARGET_CATCHES) env.unlock("pounce");
        }

        return {
          click(x, y) {
            if (!ground(y)) return false;
            if (C.phase !== "pounce") aim(x, y);
            return true;
          },

          update(dt) {
            const d = C.dot;
            if (!d) return;
            d.t += dt;
            const cx = hero.x + hero.width / 2, dist = d.x - cx, dir = dist >= 0 ? 1 : -1, ad = Math.abs(dist);
            switch (C.phase) {
              case "stalk":
                if (hero.state === "sleep") { hero.jump(); break; }
                if (ad <= STANDOFF + 4) { C.phase = "turn"; break; }
                if (hero.state === "idle") hero.walkTo(d.x - dir * STANDOFF - hero.width / 2); // walkTo takes the left edge
                break;
              case "turn":
                if (ad > STANDOFF + 12) { C.phase = "stalk"; break; }
                if (hero.state !== "idle") break;
                if (hero.facing !== dir) hero.walkTo(hero.x + dir * 6); // a step toward it turns it round
                else { C.phase = "wiggle"; C.t = 0; C.wiggleFor = REDUCED ? 0.5 : env.rand(0.9, 1.2); }
                break;
              case "wiggle":
                if (hero.state !== "idle" || ad > STANDOFF + 12) { C.phase = "stalk"; break; }
                C.t += dt;
                if (C.t >= C.wiggleFor) { C.phase = "dash"; hero.walkTo(d.x - dir * POUNCE_FROM - hero.width / 2, true); }
                break;
              case "dash":
                if (hero.state !== "idle") break;
                if (ad <= POUNCE_FROM + 6) pounce(dir);
                else hero.walkTo(d.x - dir * POUNCE_FROM - hero.width / 2, true);
                break;
              case "pounce":
                C.t += dt;
                if (C.dodge && !d.dodged && C.t > 0.2) { d.dodged = true; d.x = env.clamp(d.x + C.dir * 34, 8, env.LW - 8); if (Math.abs(d.x - cx) < 20) d.x = env.clamp(cx - C.dir * 40, 8, env.LW - 8); }
                if (hero.state === "jump") C.left = true;
                else if (C.left || C.t > 1.2) land();
                break;
            }
          },

          drawMid(ctx) {
            const d = C.dot;
            if (!d) return;
            const t = env.state.t, still = REDUCED;
            const x = Math.round(d.x + (still ? 0 : Math.sin(t * 17) * 0.6)), y = Math.round(d.y);
            const flash = still || Math.floor(t * 8) % 2;
            for (let dx = -1; dx <= 2; dx++) for (let dy = -1; dy <= 2; dy++) {
              if ((dx === -1 || dx === 2) && (dy === -1 || dy === 2)) continue; // the glow is round
              if (dx >= 0 && dx <= 1 && dy >= 0 && dy <= 1) continue;
              env.dot(ctx, x + dx, y + dy, flash ? "Y" : "p");
            }
            env.dot(ctx, x, y + 3, "K"); env.dot(ctx, x + 1, y + 3, "K"); // a speck of shadow, so it reads on pale ground
            ctx.fillStyle = env.P.R; ctx.fillRect(x, y, 2, 2);
            env.dot(ctx, x + 1, y + 1, "m");
            env.dot(ctx, x, y, "W");
          },

          next() {
            if (env.state.goals.has("pounce") || C.dot || C.phase !== "none") return null;
            const left = hero.x + hero.width / 2 < env.LW / 2;
            return [Math.round(env.clamp(hero.x + hero.width / 2 + (left ? 56 : -56), 24, env.LW - 24)), FEET + 7];
          },
        };
      },
    },

    create(env) {
      const { hero, REDUCED } = env;
      let tick = 0;
      const settle = () => hero.walkTo(hero.x); // stop where it is: it is being petted

      return {
        update(dt) {
          tick += dt;
          C.petT = Math.max(0, C.petT - dt);
          C.groomT = Math.max(0, C.groomT - dt);
          C.loafT = Math.max(0, C.loafT - dt);
        },

        onPet(count) {
          const n = ((count - 1) % 5) + 1;
          C.groomT = C.loafT = 0;
          settle();
          if (n === 3 && Math.random() < 0.5) { // not now, human
            C.petKind = "flick"; C.petT = 1.1;
            env.say("HMPH.", 1.1);
            return true;
          }
          C.petKind = n === 5 ? "melt" : n === 2 ? "blink" : n === 4 ? "knead+blink" : "knead";
          C.petT = n === 5 ? 2.8 : 1.7;
          note(env, n === 5 ? PURR_DEEP : PURR);
          env.hearts(hero.headX, hero.y - 4, n === 5 ? 5 : 3);
          env.say(n === 5 ? "♥" : "PRRR", 1.2);
          return true;
        },

        onIdle() {
          if (C.dot || C.phase !== "none") return true; // busy with the dot
          const r = Math.random();
          if (r < 0.3) { C.groomT = 2.4; return true; }
          if (r < 0.55) { C.loafT = 3.4; return true; }
          return false;
        },

        pose(state) {
          if (state === "jump" && C.phase === "pounce") return { body: CAT_TOP, legs: LEGS.pounce, tail: TAIL_UP[0] };
          if (state !== "idle") return null;
          const flip = REDUCED ? 0 : Math.floor(tick / 0.18) % 2;

          if (C.phase === "wiggle") { // rump up, tail up, feet shuffling
            const w = REDUCED ? 0 : Math.floor(tick / 0.07) % 2;
            return { body: CAT_TOP, legs: w ? LEGS.wiggleB : LEGS.wiggleA, dy: 2, tail: TAIL_UP[w] };
          }
          if (C.petT > 0) {
            if (C.petKind === "melt") return { body: CAT_SHUT, legs: LEGS.sleep, legY: SLEEP_Y, dy: 2, tail: TAIL[1], face: false };
            if (C.petKind === "flick") return { body: CAT_SHUT, legs: LEGS.stand, tail: flip ? TAIL_FLICK : TAIL_UP[0], face: false };
            const e = 1.7 - C.petT;
            const shut = C.petKind === "knead" || (e > 0.3 && e < 0.8) || e > 1.1; // a slow blink: open, shut, open, shut
            const kneading = C.petKind !== "blink";
            return { body: shut ? CAT_SHUT : CAT_TOP, legs: kneading ? (flip ? LEGS.kneadB : LEGS.kneadA) : LEGS.stand, dy: kneading ? flip : 0, tail: TAIL[flip], face: false };
          }
          if (C.groomT > 0) return { body: CAT_LICK[flip], legs: LEGS.stand, tail: TAIL[0], face: false };
          if (C.loafT > 0) {
            const blink = !REDUCED && Math.floor(tick / 1.1) % 3 === 0 && tick % 1.1 < 0.5;
            return { body: blink ? CAT_SHUT : CAT_TOP, legs: LEGS.sleep, legY: SLEEP_Y, dy: 2, tail: TAIL[1], face: false };
          }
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
