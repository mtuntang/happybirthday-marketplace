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
     trick    Tap the ground to give the cat something local to chase.
              It stalks, wiggles and pounces. The second target dodges once.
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
    // the pounce: hind legs stretched back, front paws reaching for the target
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

  // write a patch of text rows over a grid (padded wider if needed); "." leaves the pixel alone
  const patch = (grid, x0, y0, rows) => {
    const w = Math.max(grid[0].length, x0 + Math.max(...rows.map((r) => r.length)));
    const out = grid.map((r) => r.padEnd(w, ".").split(""));
    rows.forEach((row, dy) => [...row].forEach((ch, dx) => { if (ch !== "." && out[y0 + dy]) out[y0 + dy][x0 + dx] = ch; }));
    return out.map((r) => r.join(""));
  };
  // a swat: the front paw cocked beside the head, then flung out forward along the chin
  const CAT_WINDUP = patch(CAT_TOP, 22, 5, [".KK", "KWWK", "KWWK", ".KK"]);
  const CAT_SWING = patch(CAT_TOP, 15, 10, [".....KKK", "KWWWWWWK", ".KKKKKKK"]);
  // a front paw reaching up beside the head (the cat grabs at the hand), in two heights
  const CAT_REACH = [patch(CAT_TOP, 22, 2, [".KK.", "KWWK", "KWWK", ".KK."]), patch(CAT_TOP, 22, 3, [".KK.", "KWWK", "KWWK", ".KK."])];
  const CAT_REACH_SHUT = patch(CAT_SHUT, 22, 3, [".KK.", "KWWK", "KWWK", ".KK."]);
  // chattering at a bird: the mouth works
  const CAT_CHATTER = edit(CAT_TOP, [[13, 8, "K"], [14, 8, "K"], [13, 9, "m"], [14, 9, "m"]]);
  // belly up, hind paws in the air (legs overlay drawn over the trunk; legY = 8 + the body's dy)
  const belly = (j) => {
    const blank = Array(24).fill(".");
    const row = (s) => s.padEnd(24, ".");
    return [
      row(j ? ".KK..KK" : "KK.KK"), row(j ? "KWWKWWK" : "KWWKWWK"), row("KWWKWWK"),
      row("KWWWWWWWWWWWWWWK"), row("KWWpWWWWWWWWWWK"), row(".KKKKKKKKKKKKKK"),
    ].map((r) => r || blank.join(""));
  };
  const BELLY = [belly(0), belly(1)];
  /* one front paw shaken in disgust: the other three stay down. legY = 11, the lifted paw hangs ahead of the chest */
  const shakeLegs = (side, j) => {
    const rows = LEGS.stand.map((r) => r.split(""));
    for (let x = side ? 9 : 12; x <= (side ? 11 : 14); x++) rows.forEach((r) => { r[x] = "."; });
    const up = Array.from({ length: 3 }, () => Array(24).fill("."));
    [[0, "KWWK"], [1, "KWWK"], [2, ".KK."]].forEach(([y, s]) => [...s].forEach((ch, i) => { if (ch !== ".") up[y][16 + j + i] = ch; }));
    return [...up, ...rows].map((r) => r.join(""));
  };
  const SHAKE = [[shakeLegs(0, 0), shakeLegs(0, 1)], [shakeLegs(1, 0), shakeLegs(1, 1)]];
  /* the cardboard box it settles into: 22 x 7, kraft with a strip of tape */
  const BOX = [
    ".KKKKKKKKKKKKKKKKKKKK.",
    "KYYYYYYYYYYYYYYYYYYYYK",
    "KOOOOOOOOOOWWWOOOOOOOK",
    "KOOOOOOOOOOWWWOOOOOOOK",
    "KOOOOOOOOOOWWWOOOOOOOK",
    "KRRRRRRRRRRRRRRRRRRRRK",
    ".KKKKKKKKKKKKKKKKKKKK.",
  ];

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
  const SWISH = [{ noise: true, freq: 2400, dur: 0.09, vol: 0.12, q: 0.9 }, { freq: 700, dur: 0.08, slide: -400, vol: 0.08, type: "triangle" }];
  const PLOP = [{ freq: 300, dur: 0.1, slide: -120, vol: 0.12, type: "triangle" }, { noise: true, freq: 700, dur: 0.07, vol: 0.08, q: 0.6, at: 0.02 }];
  const PFT = [{ noise: true, freq: 3000, dur: 0.06, vol: 0.06, q: 0.7 }];
  const BLEH = [{ freq: 330, dur: 0.18, slide: -90, vol: 0.12, type: "sawtooth" }];

  const SLEEP_Y = 16;    // where the engine puts the sleep legs (anchors.legs.sleepY)
  const TARGET_CATCHES = 3;
  const STANDOFF = 26;   // how far from the target it stops to wiggle
  const POUNCE_FROM = 14; // and how close it creeps before it springs
  const BOX_SIT = 6;     // seconds it stays in the box
  const BAT_EVERY = 14;  // seconds between bats at dropped things
  const PET_LEN = { sand: 2.4, snow: 2.6, grass: 3.4 }; // how long each material verb runs

  // Each catch leaves a burst of the same colours as the sprite.
  const CHASE = {
    grass: {
      name: "BUTTERFLY CHASE", target: "butterfly", colors: ["p", "m", "Y", "L"],
      frames: [
        ["KK...KK", "KpK.KpK", "KYmKmYK", ".KmKmK.", ".KpKpK.", "..K.K.."],
        ["..K.K..", ".KpKpK.", ".KYKYK.", "..mKm..", "..pKp..", "...K..."],
      ],
    },
    frost: {
      name: "JINGLE CHASE", target: "jingle bell", colors: ["Y", "R", "W", "G"],
      frames: [["..KKK..", "..KRK..", ".KYYYK.", ".KWYOK.", ".KYYOK.", "KYYYOOK", ".KKKKK.", "...O..."]],
    },
    snow: {
      name: "SNOWFLAKE CHASE", target: "snowflake", colors: ["W", "C", "S", "B"],
      frames: [[
        "....K....",
        ".K..W..K.",
        "..W.W.W..",
        "...WCW...",
        "KWWCSCWWK",
        "...WCW...",
        "..W.W.W..",
        ".K..W..K.",
        "....K....",
      ]],
    },
    sand: {
      name: "BUBBLE CHASE", target: "sea bubble", colors: ["W", "C", "S", "p"],
      frames: [["..KKK..", ".KCWSK.", "KCW..SK", "KW...BK", "KS..SpK", ".KBpWK.", "..KKK.."]],
    },
    moondust: {
      name: "COMET CHASE", target: "comet", colors: ["Y", "O", "W", "C"],
      frames: [
        ["S....KKK.", ".CS.KYYYK", "S.CKYKYKY", ".CWKYYYYK", "S..CKOOK.", ".S..KKK.."],
        [".S...KKK.", "S.C.KYYYK", ".CSKYKYKY", "S.WKYYYYK", ".C.SKOOK.", "S...KKK.."],
      ],
    },
  };
  CHASE.rooftop = CHASE.grass; // butterflies visit the pots
  const chase = (ground) => ground === "grass" && HB.spec.occasion === "christmas" ? CHASE.frost : HB.forGround(CHASE, ground, "cat.js CHASE");
  const trickHint = (ground) => `Tap the ${ground} to make a ${chase(ground).target} appear!`;

  // the pack's own runtime state, shared by the trick and the reactions (one card, one cat)
  const C = {};
  const reset = () => Object.assign(C, {
    target: null, phase: "none", t: 0, wiggleFor: 0.9, left: false, dodge: false, caught: 0,
    petT: 0, petKind: "", petLen: 0, groomT: 0, loafT: 0,
    swipeT: 0, swat: null, flyT: 0, flyX: 0, box: null, bat: null, batCool: 3,
  });
  reset();

  HB.packs.characters.cat = {
    id: "cat",
    noun: "cat",       // what occasion copy calls this character
    plural: "cats",
    look: "a lilac cat", // how the stage's screen-reader label describes it
    sendoff: "purrs", // "with love & ..." on the wish card
    moveVerb: "slinks over",  // how it comes when the ground is tapped: for the occasion's hint ("... and the cat slinks over")
    trickHint,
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
      partner: { idle: ["MRRP", "MEW?", "PRRT"], pet: ["PRRR", "♥", "MRRP!"], hello: "MEW!" },
    },

    // the partner cat: a ginger, peach fur and a coral shade where the hero is lilac, the same cream chest and face.
    // Every default swap is pinned, so the chest stays cream instead of going butter.
    partnerCoat: { D: "O", P: "R", O: "Y", R: "R", Y: "Y", W: "W", g: "g" },

    trick: {
      id: "pounce",
      goal: (_, ground) => ({
        name: chase(ground).name,
        desc: `${trickHint(ground)} Help the cat catch it ${TARGET_CATCHES} times`,
      }),
      create(env) {
        reset();
        const { FEET, REDUCED, hero } = env;
        const { frames, colors } = chase(env.ground.material.id);
        const ground = (y) => y >= FEET + 3 && y <= env.LH - 1;

        function aim(x, y) {
          const first = !C.target;
          C.target = { x: Math.round(env.clamp(x, 8, env.LW - 8)), y: Math.round(env.clamp(y, FEET + 4, FEET + 9)), t: 0, dodged: false };
          if (C.phase === "none" || C.phase === "stalk" || C.phase === "turn") { C.phase = "stalk"; C.t = 0; hero.walkTo(hero.x); } // look up from whatever it was doing
          env.sfx.click();
          if (first) env.say("?", 0.8);
          if (hero.state === "sleep") hero.jump();
        }

        function pounce(dir) {
          hero.jump();
          if (hero.state !== "jump") return;
          C.phase = "pounce"; C.left = false; C.t = 0; C.dir = dir;
          C.dodge = C.caught === 1 && !C.target.dodged;
          env.sfx.play(POUNCE);
        }

        function land() {
          const d = C.target;
          if (C.dodge) { // it was never there
            C.dodge = false;
            C.phase = "stalk"; C.t = 0;
            env.say("MRRP?", 1);
            env.floatText("MISS!", hero.headX, hero.y - 8, "p");
            env.sfx.play(WHIFF);
            return;
          }
          C.caught++;
          C.target = null; C.phase = "none"; C.groomT = 1.8; // it meant to do that
          env.burst(d.x, d.y - 2, 12, { colors, min: 15, max: 40, up: 25 });
          env.sfx.pop();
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
            const d = C.target;
            if (!d) return;
            hero.busy(0.5); // a pause to turn or wiggle is part of the chase, not time for a nap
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
            const d = C.target;
            if (!d) return;
            const t = REDUCED ? 0 : d.t;
            const sprite = frames[Math.floor(t * 8) % frames.length];
            const lift = Math.round(1 + Math.sin(t * 6));
            env.draw(ctx, sprite, d.x - Math.floor(sprite[0].length / 2) + Math.sin(t * 4), d.y + 3 - sprite.length - lift);
            for (let dx = -1; dx <= 1; dx++) env.dot(ctx, d.x + dx, d.y + 3, HB.pack.scenery.shadow);
          },

          next() {
            if (env.state.goals.has("pounce") || C.target || C.phase !== "none") return null;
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
      const centre = () => hero.x + hero.width / 2;
      const idle = () => hero.state === "idle";
      // the world x of a body column (the engine mirrors a left-facing cat about the body's centre)
      const colX = (c) => hero.x + (hero.facing > 0 ? c : hero.width - 1 - c);
      const puff = (x, y, colors, n, up = 22) => {
        for (let k = 0; k < n; k++) env.particles.push({ kind: "pix", x: x + env.rand(-2, 2), y, vx: env.rand(-18, 18), vy: -env.rand(up * 0.4, up), g: 110, drag: 0.7, life: env.rand(0.35, 0.6), max: 0.6, color: env.pick(colors) });
      };
      // what the ground is, said in the cat's terms: sand, snow, grass or neither (then the pets are the old ones)
      const mat = () => {
        const m = env.ground.material, id = String(m.id || "").toLowerCase();
        if (/sand|beach/.test(id) || m.prints === "wash") return "sand";
        if (/snow/.test(id) || m.prints === "keep") return "snow";
        if (/grass|soil|meadow|clover/.test(id) || (m.prints === "none" && id !== "default")) return "grass";
        return "";
      };
      const swipe = (secs = 0.5) => { C.swipeT = secs; env.sfx.play(SWISH); };
      const jobless = () => !C.target && C.phase === "none" && !C.box && !C.swat && !C.bat && C.petT <= 0 && C.flyT <= 0;

      /* candleOut: the cat swats the flame; the flame flicks off sideways */
      env.on("candleOut", (e) => {
        const c = e.candle, x = c.x + Math.floor((c.w || 2) / 2), dir = x >= centre() ? 1 : -1;
        for (let k = 0; k < 5; k++) env.particles.push({ kind: "pix", x, y: c.y - 3, vx: dir * env.rand(25, 55), vy: env.rand(-35, -10), g: 70, drag: 0.4, life: 0.5, max: 0.5, color: env.pick(["Y", "O", "R"]) });
        if (hero.state === "sleep" || C.target || C.phase !== "none") return;
        C.swat = { x, dir, left: 8 };
      });

      /* giftOpen: it ignores the present and sits in the box instead */
      env.on("giftOpen", (e) => {
        if (hero.state === "sleep" || C.target || C.phase !== "none") return;
        C.box = { x: e.x, phase: "walk", sat: 0, total: 0 };
        C.swat = C.bat = null;
      });
      function endBox(leave) {
        const b = C.box;
        C.box = null;
        if (!b) return;
        if (b.phase === "sit") {
          puff(centre(), env.FEET - 4, ["O", "Y", "W"], 8, 30);
          env.sfx.play(PLOP);
          if (leave && idle()) hero.jump();
          hero.busy(0);
        }
      }

      /* flyby: it drops into a crouch, tail lashing, and follows the flyer with its head */
      env.on("flyby", (e) => {
        if (e.phase === "exit") { C.flyT = Math.min(C.flyT, 0.9); return; }
        if (hero.state === "sleep" || C.target || C.phase !== "none" || C.box) return;
        if (e.phase === "enter" && hero.state === "walk") settle();
        C.flyT = e.phase === "enter" ? 1.4 : 0.8;
        C.flyX = e.x;
        if (e.phase === "enter") { env.say("?", 0.8); C.swat = C.bat = null; }
      });

      /* drop: now and then it walks over to a thing that landed and bats it along the ground */
      env.on("drop", (e) => {
        const it = e.item;
        if (!it || typeof it.remove !== "function" || !Array.isArray(it.sprite)) return; // only things the ground tracks can be moved
        if (C.batCool > 0 || !jobless() || hero.state === "sleep" || env.rand(0, 1) > 0.6) return;
        C.bat = { it, stage: "walk", wait: 0, v: 0, t: 0 };
      });

      return {
        update(dt) {
          tick += dt;
          C.petT = Math.max(0, C.petT - dt);
          C.groomT = Math.max(0, C.groomT - dt);
          C.loafT = Math.max(0, C.loafT - dt);
          C.swipeT = Math.max(0, C.swipeT - dt);
          C.batCool = Math.max(0, C.batCool - dt);

          // swat the flame: walk up to the table if need be, then swipe
          if (C.swat) {
            const s = C.swat;
            s.left -= dt;
            if (s.left <= 0 || hero.state === "sleep") C.swat = null;
            else if (idle() && C.swipeT <= 0 && C.petT <= 0) {
              hero.busy(0.8);
              if (Math.abs(centre() - (s.x - s.dir * 20)) > 8) hero.walkTo(s.x - s.dir * 20 - hero.width / 2);
              else { hero.face(s.dir); swipe(0.5); C.swat = null; env.burst(s.x, env.FEET - 22, 4, { colors: ["Y", "O"], min: 10, max: 30, up: 15 }); }
            }
          }

          // flyby crouch: head follows the flyer, the engine's own wander is held off
          if (C.flyT > 0) {
            C.flyT -= dt;
            if (idle()) {
              hero.busy(0.5);
              const dx = C.flyX - centre();
              if (Math.abs(dx) > 8) hero.face(dx > 0 ? 1 : -1);
            }
          }

          // the box: walk to the opened present, climb in, stay six seconds, hop out
          if (C.box) {
            const b = C.box;
            b.total += dt;
            if (C.target || b.total > 18 || hero.state === "sleep") endBox(false);
            else if (b.phase === "walk") {
              if (idle() && C.flyT <= 0) {
                hero.busy(0.6);
                if (Math.abs(centre() - b.x) > 3) hero.walkTo(b.x - hero.width / 2);
                else { b.phase = "sit"; settle(); hero.busy(1); env.sfx.play(PLOP); puff(b.x, env.FEET - 6, ["O", "Y"], 6, 26); env.say("MRRP.", 1.2); }
              }
            } else {
              if (hero.state !== "idle") b.phase = "walk"; // a treat or a hop pulled it out: it comes back
              else { hero.busy(1); b.sat += dt; if (b.sat >= BOX_SIT) endBox(true); }
            }
          }

          // batting a dropped thing along the ground
          const bt = C.bat;
          if (bt) {
            bt.t += dt;
            const it = bt.it, w = it.sprite[0].length, mid = it.x + w / 2;
            if (bt.stage === "walk") {
              if (bt.t > 7 || it.life <= 0 || hero.state === "sleep" || C.box || C.target || C.phase !== "none") C.bat = null;
              else if (idle() && C.swipeT <= 0 && C.petT <= 0 && C.flyT <= 0) {
                bt.dir = bt.dir || (mid < env.LW / 2 ? 1 : -1); // it sends the thing toward the middle of the beach
                const stand = mid - bt.dir * (w / 2 + 17);
                hero.busy(0.8);
                if (Math.abs(centre() - stand) > 4) hero.walkTo(stand - hero.width / 2);
                else { hero.face(bt.dir); swipe(0.5); bt.stage = "strike"; bt.t = 0; }
              }
            } else if (bt.stage === "strike") {
              hero.busy(0.8);
              if (bt.t >= 0.22) {
                bt.stage = "roll"; bt.t = 0; bt.v = bt.dir * env.rand(62, 85); it.vx = 0;
                puff(mid, env.FEET - 2, ["Y", "W"], 4, 18);
                env.say("!", 0.8);
              }
            } else {
              it.x = env.clamp(it.x + bt.v * dt, 2, env.LW - w - 2);
              bt.v *= Math.max(0, 1 - 3.2 * dt);
              if (Math.abs(bt.v) < 3 || it.x <= 2 || it.x >= env.LW - w - 2 || it.life <= 0) { C.bat = null; C.batCool = BAT_EVERY; hero.busy(0.8); }
            }
          }

          // little extras while a material pet plays
          if (C.petT > 0 && !REDUCED) {
            const e = C.petLen - C.petT;
            if (C.petKind === "sand" && Math.floor(e * 6) !== Math.floor((e - dt) * 6)) { puff(colX(18), hero.y + 12, ["Y", "O", "W"], 2, 16); env.sfx.play(PFT); }
            if (C.petKind === "snow" && Math.floor(e * 8) !== Math.floor((e - dt) * 8)) puff(colX(19), hero.y + 12, ["W", "C"], 2, 20);
          }
        },

        onPet(count) {
          const n = ((count - 1) % 5) + 1;
          C.groomT = C.loafT = 0;
          settle();
          if (C.box && C.box.phase === "sit") { // purring in the box
            env.sfx.play(PURR); env.hearts(hero.headX, hero.y - 4, 3); env.say("PRRR", 1.2);
            return true;
          }
          C.swipeT = 0; C.flyT = 0; C.swat = C.bat = null;
          const m = mat();
          if (m && (n === 2 || n === 4)) { // the ground shows up in the pet: sand grooms, snow is shaken off, grass is rolled in
            C.petKind = m; C.petLen = C.petT = PET_LEN[m];
            env.hearts(hero.headX, hero.y - 4, m === "grass" ? 4 : 2);
            if (m === "sand") { env.say("PFT", 1); }
            else if (m === "snow") { env.say("BLEH", 1.2); env.sfx.play(BLEH); }
            else { env.sfx.play(PURR_DEEP); env.say("PRRR", 1.2); }
            return true;
          }
          if (n === 3 && Math.random() < 0.5) { // not now, human
            C.petKind = "flick"; C.petT = C.petLen = 1.1;
            env.say("HMPH.", 1.1);
            return true;
          }
          C.petKind = n === 5 ? "melt" : n === 2 ? "blink" : n === 4 ? "knead+blink" : "knead";
          C.petT = C.petLen = n === 5 ? 2.8 : 1.7;
          env.sfx.play(n === 5 ? PURR_DEEP : PURR);
          env.hearts(hero.headX, hero.y - 4, n === 5 ? 5 : 3);
          env.say(n === 5 ? "♥" : "PRRR", 1.2);
          return true;
        },

        onIdle() {
          if (C.target || C.phase !== "none" || C.box || C.bat || C.swat) return true; // busy
          const r = Math.random();
          if (r < 0.3) { C.groomT = 2.4; return true; }
          if (r < 0.55) { C.loafT = 3.4; return true; }
          return false;
        },

        pose(state) {
          if (state === "jump" && C.phase === "pounce") return { body: CAT_TOP, legs: LEGS.pounce, tail: TAIL_UP[0] };
          if (state !== "idle") return null;
          const flip = REDUCED ? 0 : Math.floor(tick / 0.18) % 2;

          if (C.box && C.box.phase === "sit") { // in the box: just ears and eyes over the rim, a slow blink now and then
            const blink = !REDUCED && tick % 3.2 > 2.7;
            return { body: blink || C.petT > 0 ? CAT_SHUT : CAT_TOP, legs: LEGS.sleep, legY: SLEEP_Y + 2, dy: 3, tail: null, face: false };
          }
          if (C.swipeT > 0) { // the swat: paw cocked, then flung out
            const e = 0.5 - C.swipeT;
            return { body: e < 0.2 ? CAT_WINDUP : CAT_SWING, legs: LEGS.stand, dy: e < 0.2 ? 0 : 1, tail: TAIL_UP[0], face: false };
          }
          if (C.phase === "wiggle") { // rump up, tail up, feet shuffling
            const w = REDUCED ? 0 : Math.floor(tick / 0.07) % 2;
            return { body: CAT_TOP, legs: w ? LEGS.wiggleB : LEGS.wiggleA, dy: 2, tail: TAIL_UP[w] };
          }
          if (C.petT > 0) {
            const e = C.petLen - C.petT;
            if (C.petKind === "sand") return { body: CAT_LICK[flip], legs: LEGS.stand, tail: TAIL[0], face: false }; // licking the sand off its paws
            if (C.petKind === "snow") { // shaking each paw in turn, eyes screwed shut
              const side = Math.floor(e / 0.65) % 2, j = REDUCED ? 0 : Math.floor(tick / 0.09) % 2;
              return { body: CAT_SHUT, legs: SHAKE[side][j], legY: 11, dy: 0, tail: TAIL[flip], face: false };
            }
            if (C.petKind === "grass") { // flops over, shows its belly, then grabs at the hand
              const w = REDUCED ? 0 : Math.floor(tick / 0.25) % 2;
              if (e < 0.5) return { body: CAT_SHUT, legs: LEGS.sleep, legY: SLEEP_Y, dy: 2, tail: TAIL[1], face: false };
              if (e < 1.7) { const shut = e > 0.9 && e < 1.5; return { body: shut ? CAT_SHUT : CAT_TOP, legs: BELLY[w], legY: 11, dy: 3, tail: TAIL[flip], face: false }; }
              if (e < 2.9) return { body: CAT_REACH[REDUCED ? 0 : flip], legs: BELLY[w], legY: 11, dy: 3, tail: TAIL[flip], face: false };
              return { body: e > 3.0 && e < 3.3 ? CAT_REACH_SHUT : CAT_REACH[0], legs: BELLY[0], legY: 11, dy: 3, tail: TAIL[0], face: false }; // the slow blink
            }
            if (C.petKind === "melt") return { body: CAT_SHUT, legs: LEGS.sleep, legY: SLEEP_Y, dy: 2, tail: TAIL[1], face: false };
            if (C.petKind === "flick") return { body: CAT_SHUT, legs: LEGS.stand, tail: flip ? TAIL_FLICK : TAIL_UP[0], face: false };
            const shut = C.petKind === "knead" || (e > 0.3 && e < 0.8) || e > 1.1; // a slow blink: open, shut, open, shut
            const kneading = C.petKind !== "blink";
            return { body: shut ? CAT_SHUT : CAT_TOP, legs: kneading ? (flip ? LEGS.kneadB : LEGS.kneadA) : LEGS.stand, dy: kneading ? flip : 0, tail: TAIL[flip], face: false };
          }
          if (C.flyT > 0 && C.phase === "none" && !C.target) { // crouched at the flyer, tail lashing
            const lash = REDUCED ? 0 : Math.floor(tick / 0.1) % 3;
            const near = Math.abs(C.flyX - centre()) < 36;
            return { body: near && !REDUCED && Math.floor(tick / 0.12) % 2 ? CAT_CHATTER : CAT_TOP, legs: LEGS.crouch, dy: near ? 2 : 3, tail: lash === 2 ? TAIL_FLICK : TAIL_UP[lash], face: false };
          }
          if (C.groomT > 0) return { body: CAT_LICK[flip], legs: LEGS.stand, tail: TAIL[0], face: false };
          if (C.loafT > 0) {
            const blink = !REDUCED && Math.floor(tick / 1.1) % 3 === 0 && tick % 1.1 < 0.5;
            return { body: blink ? CAT_SHUT : CAT_TOP, legs: LEGS.sleep, legY: SLEEP_Y, dy: 2, tail: TAIL[1], face: false };
          }
          return null;
        },

        // the box's front goes over the cat so only ears and eyes show above the rim
        drawFront(ctx) {
          const b = C.box;
          if (!b || b.phase !== "sit" || !idle()) return;
          env.draw(ctx, BOX, Math.round(centre()) - 11, env.FEET - 6);
        },
      };
    },
  };
})(window.HB);
