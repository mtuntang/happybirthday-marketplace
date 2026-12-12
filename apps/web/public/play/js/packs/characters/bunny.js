/* ==========================================================================
   CHARACTER PACK: bunny
   Everything the engine needs to know about the character: its sprites, the
   anchor points where hats, shades, the tail and legs attach, its face, what
   it says, its sounds, and the treat a present gives it. Palette keys come
   from the base palette (sprites.js). The engine draws it facing RIGHT and
   mirrors it. Coordinates are in sprite pixels from the body's top-left
   corner.

   What makes the bunny the bunny (see the header of pup.js for the hooks):
     look     a chibi: a big round head on a small bean of a body, big highlighted eyes,
              blush, a tiny nose and 'w' mouth, a round tail puff (see BUNNY below)
     gait     tiny hops: crouch, spring, peak, fall, land, with the pace at 0
              while it is on the ground, so it never glides. pose() tells the frame of
              the hop from how the bunny moves and squashes it on landing (the ear tips
              lag a frame), stretches it at take-off, and blinks slowly at rest;
              all of it stops under env.REDUCED
     trick    CARROT PATCH: tap the grass to plant a carrot; it sprouts, the
              bunny hops over, pulls it up and munches it. Every third carrot
              ends in a BINKY (a leap with a twist in the air and a sparkle)
     onPet    nose wiggle, ears flop, a contented tooth-purr, and a hind-foot
              thump (with a puff of dust) on every other pet
     onIdle   a sniff
   And how it meets the ground and the occasion (events, see docs/architecture.md, "Combos"):
     burrow   tap the ground right next to it while it is idle and it digs in, sinks into a mound
              that travels under the ground, and pops up elsewhere with whatever env.ground.dig turned up
     landings every hop kicks up the ground's own puff (snow, sand spray, grass blades)
     candles  it hops near the candle and wiggles its nose (a tiny sparkle snuffs the flame)
     presents it nibbles through the ribbon (bits drop)
     flyby    it freezes, ears up, then thumps
     pet      snow: flops and leaves a bunny-shaped print; sand: hops in place shaking sand off;
              grass: flops into the clover
     partner  a lilac-grey bunny with the same pink ears and its own lines (partnerCoat, voice.partner)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* --------------------------------------------------------------- BUNNY --
     A chibi: the head is the biggest mass (17 x 10) on a small soft bean of a
     body (13 x 7, no neck, no visible legs: only a pair of 2 px paw nubs), and
     every corner is cut on a diagonal. 24 x 26, facing RIGHT. Two ears (9 px,
     the tallest thing on it) are a little thicker at the root and lean a touch
     apart, tips rounded, pink inside. The eyes are big solid 3x4 dark blocks
     set low and wide with a 1 px highlight at the top-left, a 2x1 soft pink
     blush under each, a 1 px rose nose and a tiny 'w' mouth right under it.
     The face sits a pixel right of the head's centre (the three-quarter turn).
     Cream fur lit from the top-left, lavender shade on the right and under
     the chin; the only colours are cream, lavender, pink and the plum ink.
     SKULL is the bunny with a blank face; face() draws the eyes, nose, mouth
     and blush on it, which is how every expression and every turn of the head
     (the binky's twist) is made. A flop (petting, munching) lets the ears hang
     down beside the head (28 wide). The tail is a round puff with one shade
     pixel. */
  const H = 26; // body rows: ears 0-8, head 9-18, body 19-25
  const SKULL = [
    ".......KKK.........KKK..",
    "......KWWWK.......KWWWK.",
    "......KWppK.......KppgK.",
    "......KWppK.......KppgK.",
    "......KWppK.......KppgK.",
    ".......KWppK.....KppgK..",
    ".......KWppK.....KppgK..",
    ".......KWppK.....KppgK..",
    ".......KWpppK...KpppgK..",
    ".......KWWWWWKKKWWWWWK..",
    "......KWWWWWWWWWWWWWWgK.",
    "......KWWWWWWWWWWWWWWgK.",
    "......KWWWWWWWWWWWWWWgK.",
    "......KWWWWWWWWWWWWWWgK.",
    "......KWWWWWWWWWWWWWWgK.",
    "......KWWWWWWWWWWWWWWgK.",
    "......KWWWWWWWWWWWWWWgK.",
    ".......KWWWWWWWWWWWggK..",
    "........KKKKKKKKKKKKK...",
    ".........KgggggggggK....",
    "........KWWWWWWWWgggK...",
    "........KWWWWWWWWgggK...",
    "........KWWWWWWWWgggK...",
    "........KWWWWWWWWgggK...",
    ".........KWWWWWWWggK....",
    "..........KKKKKKKKK.....",
  ];
  /* the ears hang beside the head, drooping outward: 6 wide, drawn at column 1 (left) and 22 (right, mirrored) of a 28-wide sprite, from row 11 down */
  const LOP_L = ["..KKK.", ".KWWWK", ".KWppK", ".KWppK", ".KWppK", ".KWppK", ".KWppK", "KWppK.", "KWppK.", ".KKK.."];
  const LOP_R = LOP_L.map((r, y) => r.split("").reverse().join("").replace(/W/g, y > 1 ? "g" : "W"));
  /* the fluffy round tail puff with its one shade pixel, drawn at (3, 20); the second frame sits a pixel higher */
  const PUFF = [".KKK.", "KWWWK", "KWWWK", "KWWgK", ".KKK."];
  const TAIL = [[".....", ...PUFF], [...PUFF, "....."]]; // it bobs up a pixel
  const LEGS = (() => {
    const pad = (s) => s.padEnd(30, ".");
    const dots = (n) => ".".repeat(n);
    return {
      // two 2 px paw nubs under the chin, nothing else
      stand: [pad(dots(11) + "KWWKWWK"), pad("")],
      // the squash: the body spreads a pixel and the paws with it
      crouch: [pad(dots(8) + "KWWWKWWKWWggK"), pad(dots(9) + "K".repeat(11))],
      // mid-hop: the paws are tucked into the fur, nothing hangs below
      tuck: [pad(""), pad("")],
      lift: [pad(""), pad("")],
      // a leap: stretched out, the paws tucked in
      jump: [pad(""), pad("")],
      front: [pad(dots(11) + "KWWKWWK"), pad("")],
      // the back of it: a hind foot either side of the cotton ball
      back: [pad(dots(8) + "KWWWK" + dots(3) + "KWWWK"), pad(dots(8) + "KKKKK" + dots(3) + "KKKKK")],
      // loaf: the whole bottom spreads
      sleep: [pad(dots(7) + "KWWWWWWWWWWWWgK"), pad(dots(8) + "K".repeat(13))],
      splay: [pad(dots(8) + "KWWWKWWKWWggK"), pad(dots(9) + "K".repeat(11))],
    };
  })();
  /* drawn at (9, 12) relative to the body: covers both eyes */
  const SHADES = [
    "KKKKKKKKKKKKK",
    "KCKKK...KCKKK",
    "KKKKK...KKKKK",
    ".KKK.....KKK.",
  ];
  const CARROT = [
    "..KKKKK.KK",
    ".KOYOORKGK",
    "KOOORRRKLG",
    ".KRRRRKGGK",
    "..KKKKK.KK",
  ];

  /* ------------------------------------------------- pixel edits for poses */
  const edit = (grid, edits) => grid.map((row, y) => {
    const out = row.split("");
    for (const [ex, ey, ch] of edits) if (ey === y) out[ex] = ch;
    return out.join("");
  });
  // lay a sprite over a grid (growing it to the right if it hangs out)
  const stamp = (grid, sprite, x, y) => {
    const w = Math.max(grid[0].length, x + sprite[0].length);
    const out = grid.map((r) => r.padEnd(w, "."));
    sprite.forEach((row, j) => {
      const r = out[y + j].split("");
      for (let i = 0; i < row.length; i++) if (row[i] !== ".") r[x + i] = row[i];
      out[y + j] = r.join("");
    });
    return out;
  };
  // the eyes, 3 x 3: a solid block with the highlight top-left; a lid; arches for a happy one; '>' '<' for a binky
  const EYE = {
    open: ["KKK", "KCK", "KKK", "KKK"], // the highlight is ice, which a partner coat leaves alone
    half: ["WWW", "WWW", "KKK", "KKK"],
    shut: ["WWW", "WWW", "KKK", "WWW"],
    happy: ["WWW", "WWW", "WKW", "KWK"],
    sleep: ["WWW", "WWW", "KWK", "WKW"],
    gt: ["KKW", "WKK", "WKK", "KKW"],
    lt: ["WKK", "KKW", "KKW", "WKK"],
  };
  const MOUTH = { // row 17, centred under the nose
    w: ["K", "W", "K"],
    open: ["K", "m", "K"],
    chew: ["K", "m", "K", "m", "K"],
  };
  /* the face drawn on a blank head: o = { dx (turn of the head), eyes (a name, or [left, right]), nose (-1/0/1 wiggle), mouth, blush ("p" soft, "m" rosy) } */
  const face = (o) => {
    const dx = o.dx || 0, [el, er] = Array.isArray(o.eyes) ? o.eyes : [o.eyes || "open", o.eyes || "open"];
    const xl = 10 + dx, xr = 18 + dx, nx = 15 + dx, e = [];
    for (let y = 12; y <= 17; y++) for (let x = y === 17 ? 8 : 7; x <= 20; x++) e.push([x, y, y === 17 && x >= 19 ? "g" : "W"]); // wipe the old face
    EYE[el].forEach((r, j) => { for (let i = 0; i < 3; i++) e.push([xl + i, 12 + j, r[i]]); });
    EYE[er].forEach((r, j) => { for (let i = 0; i < 3; i++) e.push([xr + i, 12 + j, r[i]]); });
    const b = o.blush || "p"; // a 2x1 cheek under each eye, always on
    e.push([xl, 16, b], [xl + 1, 16, b], [xr + 1, 16, b], [xr + 2, 16, b]);
    e.push([nx + (o.nose || 0), 16, "m"]);
    const m = MOUTH[o.mouth || "w"], mx = nx - Math.floor(m.length / 2);
    m.forEach((ch, i) => e.push([mx + i, 17, ch]));
    return e;
  };
  // ear tips that lag behind a landing: they flick outward a pixel or two (the root stays put)
  const lean = (g, n) => g.map((row, y) => {
    const s = n === 2 ? (y < 2 ? 2 : y < 3 ? 1 : 0) : (y < 3 ? 1 : 0);
    if (!s || !n) return row;
    return row.slice(0, 12).slice(s) + ".".repeat(2 * s) + row.slice(12, row.length - s);
  });
  const squash = (g) => g.filter((_, y) => y !== 21);                 // one row less body: a squash
  const stretch = (g) => [...g.slice(0, 21), g[21], ...g.slice(21)];  // one row more: a stretch
  const flopped = (g) => {
    const out = g.map((r, y) => (y < 9 ? "" : y === 9 ? ".......KKKKKKKKKKKKKKK" : r).padEnd(28, ".")); // no ears to dip between: the head is a round top
    return stamp(stamp(out, LOP_L, 1, 11), LOP_R, 22, 11);
  };

  const variants = {};
  const variant = (key, make) => variants[key] || (variants[key] = make());
  /* any look of the bunny: { ears: "up" | "flop", lean: 0-2, sq: -1 squash | 1 stretch | 2 loaf, + face options } */
  const body = (o = {}) => variant(JSON.stringify(o), () => {
    let g = o.ears === "flop" ? flopped(SKULL) : SKULL;
    g = edit(g, face(o));
    if (o.lean) g = lean(g, o.lean);
    if (o.sq === -1) g = squash(g);
    if (o.sq === 1) g = stretch(g);
    if (o.sq === 2) g = g.filter((_, y) => y !== 21 && y !== 22);
    return g;
  });
  const BUNNY_TOP = body();

  /* the binky's twist, frame by frame: a three-quarter turn, face on, the other
     three-quarter (the tail swings round to the right), the back with the cotton
     tail toward us, and round again. The tail is baked into the grid. */
  const VIEW_THREEQ = stamp(body({ eyes: ["gt", "lt"] }), PUFF, 3, 21);
  const VIEW_FRONT = body({ dx: -1, eyes: ["gt", "lt"] });
  const VIEW_THREEQ_L = stamp(body({ dx: -2, eyes: ["gt", "lt"] }), PUFF, 21, 21);
  const VIEW_BACK = (() => {
    let g = SKULL.map((r) => r.replace(/p/g, "W"));
    g = stamp(g, PUFF, 12, 20);
    return g;
  })();
  const TWIST = [
    { body: VIEW_THREEQ, legs: LEGS.stand, dy: 0 },
    { body: VIEW_FRONT, legs: LEGS.stand, dy: -1 },
    { body: VIEW_THREEQ_L, legs: LEGS.stand, dy: 0 },
    { body: VIEW_BACK, legs: LEGS.back, dy: -1 },
    { body: VIEW_THREEQ, legs: LEGS.stand, dy: 0 },
  ];
  const TWIST_AT = 0.08, TWIST_STEP = 0.06;

  /* ------------------------------------------------------ the poses, whole
     Each is the engine's pose format ({ body, legs, legY, dy, tail, face }); the
     face is drawn into the body, so `face: false` keeps the engine's own blink
     and mouth off it. Shared by pose() and by peek(). A squash is one row less
     body drawn a pixel lower (the paws spread), a stretch one row more. */
  const POSE = {
    sit: (o) => ({ body: body(o), legs: LEGS.stand, face: false }),
    squash: (o) => ({ body: body({ ...o, sq: -1 }), legs: LEGS.crouch, dy: 1, face: false }),
    takeoff: (o) => ({ body: body({ ...o, sq: 1 }), legs: LEGS.tuck, dy: -2, face: false }),
    peak: (o) => ({ body: body(o), legs: LEGS.tuck, dy: -2, face: false }),
    fall: (o) => ({ body: body({ ...o, lean: 1 }), legs: LEGS.tuck, dy: -1, face: false }),
    stretched: (o) => ({ body: body({ ...o, sq: 1 }), legs: LEGS.stand, dy: -1, face: false }),
    flop: (o, low) => ({ body: body({ eyes: "happy", ...o, ears: "flop", sq: low ? -1 : 0 }), legs: low ? LEGS.crouch : LEGS.stand, dy: low ? 1 : undefined, face: false }),
    thumpUp: () => ({ body: body({ ears: "flop", eyes: "happy" }), legs: LEGS.lift, dy: -1, face: false }),
    nap: () => ({ body: body({ sq: 2, eyes: "sleep", lean: 1 }), legs: LEGS.sleep, legY: 24, dy: 2, face: false }),
    leap: () => ({ body: body({ sq: 1, eyes: ["gt", "lt"] }), legs: LEGS.jump, dy: -2, face: false }),
  };

  /* ---------------------------------------------------- sounds, as notes */
  const PURR = Array.from({ length: 11 }, (_, i) => ({ freq: 1650 + (i % 2) * 260, dur: 0.022, vol: 0.075, type: "square", at: i * 0.05 })); // teeth
  const THUMP = [
    { freq: 170, dur: 0.11, slide: -120, vol: 0.34, type: "sine" },
    { freq: 85, dur: 0.14, slide: -40, vol: 0.28, type: "triangle", at: 0.01 },
  ];
  const BINKY = [523, 659, 784, 1047, 1319].map((f, i) => ({ freq: f, dur: 0.09, vol: 0.12, type: "triangle", at: i * 0.05 }));

  const ALERT = [{ freq: 1500, dur: 0.05, slide: 600, vol: 0.12, type: "sine" }];
  const TSS = [{ freq: 2400, dur: 0.05, slide: -900, vol: 0.07, type: "triangle" }, { freq: 3100, dur: 0.04, slide: -1200, vol: 0.05, type: "triangle", at: 0.04 }];
  const NIBBLE = [{ noise: true, freq: 2600, dur: 0.04, vol: 0.12, q: 1.5 }, { freq: 900, dur: 0.03, vol: 0.05, type: "square", at: 0.01 }];
  const DIGGING = [{ noise: true, freq: 500, dur: 0.12, vol: 0.14, q: 0.8 }, { noise: true, freq: 380, dur: 0.12, vol: 0.12, q: 0.8, at: 0.14 }, { noise: true, freq: 450, dur: 0.1, vol: 0.12, q: 0.8, at: 0.28 }];
  const POPUP = [{ freq: 330, dur: 0.08, slide: 500, vol: 0.12, type: "triangle" }, { freq: 660, dur: 0.06, slide: 300, vol: 0.1, type: "triangle", at: 0.07 }];

  /* ----------------------------------------------- the ground it meets */
  /* a mound of whatever the ground is (a/b/c = light, body, shade; swapped per ground) and the hole it leaves */
  const BUMP = [
    "...KKKKK...",
    "..KaaabbK..",
    ".KaabbbbcK.",
    "KabbbbbbccK",
    ".KKKKKKKKK.",
  ];
  const HOLE = [
    ".aaaaaaa.",
    "KKKKKKKKK",
    ".KKKKKKK.",
  ];
  /* a bunny lying in the snow, seen as the dent it leaves ('x' = the print colour): the new silhouette seen at a slant (21 wide),
     two rounded ears, the wide round head, the small bean of a body and the round tail puff at the back */
  const BUNNY_PRINT = [
    "....xxx.......xxx....",
    "....xxx.......xxx....",
    "...xxxxxxxxxxxxxxx...",
    "..xxxxxxxxxxxxxxxxx..",
    "..xxxxxxxxxxxxxxxxx..",
    "...xxxxxxxxxxxxxxx...",
    ".....xxxxxxxxxxx.....",
    ".xxx.xxxxxxxxxxxx....",
    "xxxxx.xxxxxxxxxx.....",
  ];
  const TERRAIN = {
    snow:  { bits: ["W", "C", "S"], mound: { a: "W", b: "C", c: "S" }, fx: [{ noise: true, freq: 420, dur: 0.1, vol: 0.07, q: 0.6 }], line: ["FLUMP!", "♥"] },
    sand:  { bits: ["Y", "O", "W"], mound: { a: "Y", b: "O", c: "R" }, fx: [{ noise: true, freq: 3200, dur: 0.07, vol: 0.05, q: 0.6 }], line: ["SHAKE SHAKE", "PTOO!"] },
    grass: { bits: ["L", "G", "T"], mound: { a: "D", b: "P", c: "P" }, fx: [{ noise: true, freq: 2200, dur: 0.06, vol: 0.04, q: 0.8 }], line: ["FLOP!", "CLOVER!"] },
  };
  // the ground's name from the scenery's material (a scenery with none, today's meadow, is grass)
  const groundKind = (env) => {
    const id = String((env.ground && env.ground.material && env.ground.material.id) || "");
    return /snow/i.test(id) ? "snow" : /sand|beach/i.test(id) ? "sand" : "grass";
  };
  // the body with its bottom rows hidden in the ground, k px deep (ears go last)
  const sunk = (k) => variant(`sunk${k}`, () => {
    const g = BUNNY_TOP.slice(0, Math.max(1, H - k));
    return g.length < 2 ? ["."] : g;
  });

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
  const G = {}; // what the reactions hand to the trick (startBurrow)
  const reset = () => Object.assign(B, {
    patches: [], eaten: 0, job: null, munch: null, binky: null,
    petT: 0, petN: 0, thumpT: 0, sniffT: 0,
    burrow: null, burrowCool: 0, decals: [], wig: null, nib: null, freeze: null, shake: 0, shakeT: 0, shakeSpark: 0,
  });
  reset();

  HB.packs.characters.bunny = {
    id: "bunny",
    noun: "bunny",       // what occasion copy calls this character
    plural: "bunnies",
    look: "a white bunny with long pink-lined ears", // how the stage's screen-reader label describes it
    sendoff: "nose wiggles", // "with love & ..." on the wish card
    moveVerb: "hops over",  // how it comes when the ground is tapped: for the occasion's hint ("... and the bunny hops over")
    trickHint: "Tap the grass to plant a carrot!", // the hint for its trick, standing in for "Tap the ball to play fetch!"
    // the partner bunny: a lilac-grey coat (lilac fur, mauve shade) with the same pink ears and nose, so it never reads as a second white bunny
    partnerCoat: { W: "D", g: "P" },
    treatName: "CARROT",
    // for tests and close-ups: the pose frames without running the card
    peek: () => ({
      poses: {
        sit: () => POSE.sit(),
        blink: (half) => POSE.sit({ eyes: half ? "half" : "shut" }),
        crouch: (n) => POSE.squash({ lean: n || 0 }),
        takeoff: () => POSE.takeoff(),
        peak: () => POSE.peak(),
        fall: () => POSE.fall(),
        earsIn: (n) => POSE.sit({ lean: n }),
        flop: () => POSE.flop({}),
        thump: (up) => (up ? POSE.thumpUp() : POSE.flop({}, true)),
        munch: (open) => POSE.flop({ nose: 1, mouth: open ? "chew" : "w", blush: open ? "m" : "p" }, true),
        sleep: () => POSE.nap(),
        wiggle: (nose) => POSE.sit({ nose: nose === "left" ? -1 : nose === "right" ? 1 : 0, mouth: "open" }),
        freeze: () => POSE.stretched(),
        burrow: (k) => ({ body: sunk(k), dy: k, tail: null, face: false }),
        view: (v) => { const f = { q3r: TWIST[0], front: TWIST[1], q3l: TWIST[2], back: TWIST[3] }[v]; return { body: f.body, legs: f.legs, dy: f.dy, tail: null, face: false }; },
        leap: () => POSE.leap(),
      },
      print: BUNNY_PRINT,
    }),
    sprites: { body: BUNNY_TOP, legs: LEGS, tail: TAIL, shades: SHADES, treat: CARROT },

    width: 24,         // body sprite width
    height: 26,        // body top to the ground line when standing: ears, head, the bean of a body
    // offscreen buffer the character is composited in: margin around the body
    // (room for the tail and a hop) and total height
    buffer: { ox: 5, oy: 4, h: 34 },

    anchors: {
      head: 15,                              // x of the face centre (a pixel right of the head's centre: the three-quarter turn)
      mouth: { right: 15, left: 8 },         // x of the mouth from the body's left edge, by facing
      carry: { right: 14, left: 7, y: 19 },  // where a carried ball is drawn
      hat: { x: 11, y: 2 },                  // between the ears (3 px apart), its base on the dip between them
      crown: { x: 10, y: 5 },                // in front of the ear roots, resting on the head
      shades: { x: 9, y: 12 },
      tail: { x: 3, y: 20 },
      legs: { y: 24, sleepY: 24 },
      hit: { x: -2, y: 0, w: 28, h: 28 },    // tap box around the body
      shadowW: 18,                           // ground shadow width when standing
      speech: { y: -13, dx: 4 },             // bubble above the head, and how far it sits to the side
      hearts: { dy: -4 },                    // hearts rise from above the ears
      cheer: { dy: -12 },                    // "crowned" text above the ears
      snore: { dx: 6, dy: 10 },              // sleep Z, beside the head
      crumbs: { x: 17, y: 18 },              // bits that fly while eating
      hatLanding: { dx: -4, dy: 2 },         // where a flying hat lands, from the head x and body top
      treatStop: 17,                         // how far left of a treat it stops to eat
    },

    // solid 3x4 eyes with a top-left highlight; the lid is drawn across the eye's top row. The mouth opens a dash under the nose.
    face: {
      eyes: { xs: [10, 11, 18, 19], y: 12, lid: "W" },
      mouth: { xs: [15], y: 17, open: ["K", "K"] },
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
      partner: {                              // the other bunny: shy and soft
        hello: "HI!",
        idle: ["SNIFF", "...", "♥", "SQUEAK"],
        pet: ["♥", "SQUEAK!", "NUZZLE"],
      },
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
        const mouthX = () => hero.x + (hero.facing > 0 ? 15 : 8);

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
          hero.walkTo(p.x - (face > 0 ? 15 : 8), true);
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
          env.sfx.play(BINKY);
        }

        return {
          click(x, y) {
            if (!ground(y)) return false;
            if (B.burrow) return true; // under the ground: nothing to plant for
            // a tap right next to an idle bunny: it burrows instead of planting
            const cx = hero.x + hero.width / 2;
            if (Math.abs(x - cx) < 28 && hero.state === "idle" && !B.job && !B.munch && !B.binky && !B.patches.length && B.burrowCool <= 0 && !B.freeze) {
              G.startBurrow();
              return true;
            }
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
                env.particles.push({ kind: "pix", x: mouthX(), y: hero.y + 17, vx: env.rand(-12, 12), vy: -20, g: 120, drag: 0, life: 0.5, max: 0.5, color: "O" });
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
            const mx = hero.x + (hero.facing > 0 ? 16 : 8);
            const k = Math.min(1, m.t / 0.25); // flies up from the ground into the paws
            const tx = hero.facing > 0 ? mx - w : mx, ty = hero.y + 18;
            const x = m.from[0] + (tx - m.from[0]) * k, y = m.from[1] + (ty - m.from[1]) * k - Math.sin(k * Math.PI) * 6;
            env.draw(ctx, crop, x, y, { flip: hero.facing < 0 });
          },

          next() {
            if (env.state.goals.has("patch") || B.patches.length || B.munch || B.job || B.burrow) return null;
            const left = hero.x + hero.width / 2 < env.LW / 2;
            return [Math.round(env.clamp(hero.x + hero.width / 2 + (left ? 40 : -40), 24, env.LW - 24)), FEET + 7];
          },
        };
      },
    },

    create(env) {
      const { hero, REDUCED } = env;
      const A = HB.pack.character.anchors;
      const kind = groundKind(env), T = TERRAIN[kind];
      let tick = 0;
      // the motion the pose needs: how long the squash and the ear bounce after a landing last, the slow blink, and
      // where in a hop it is (the hop is told from how it moves: resting = crouching, then stretch, peak, fall)
      let sqT = 0, earT = 0, blinkClock = 2.6, blinkSeq = 0, blinkN = 0, lastX = hero.x, lastY = hero.y, moveT = 0, moving = false, rising = false, spd = 0;
      const rand = env.rand, pick = env.pick;
      const cx = (a = hero) => a.x + a.width / 2;
      const mouthX = (a = hero) => a.x + (a.facing > 0 ? A.mouth.right : A.mouth.left);
      const dust = () => env.particles.push(...Array.from({ length: 4 }, () => ({ kind: "pix", x: hero.x + (hero.facing > 0 ? 6 : 18) + rand(-3, 3), y: env.FEET, vx: rand(-14, 14) * (hero.facing > 0 ? -1 : 1), vy: rand(-22, -8), g: 60, drag: 1, life: 0.4, max: 0.4, color: "g" })));
      const settle = () => hero.walkTo(hero.x); // stop where it is: it is being petted
      const bit = (x, y, vx, vy, color, g = 90, life = 0.5) => env.particles.push({ kind: "pix", x, y, vx, vy, g, drag: 0.6, life, max: life, color });
      const idle = () => hero.state === "idle";
      const busyAct = () => B.burrow || B.freeze || B.wig || B.nib || B.shake > 0;

      /* ---- what a landing kicks up, by ground ---- */
      function landPuff(x, big) {
        const y = env.FEET, n = big ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const side = i % 2 ? 1 : -1;
          if (kind === "snow") bit(x + rand(-5, 5), y - 1, rand(-10, 10), rand(-22, -8), pick(T.bits), 26, rand(0.55, 0.9));
          else if (kind === "sand") bit(x + side * rand(2, 6), y, side * rand(25, 60), rand(-16, -5), pick(T.bits), 90, rand(0.3, 0.5));
          else bit(x + rand(-6, 6), y - 1, rand(-14, 14), rand(-34, -16), pick(T.bits), 70, rand(0.5, 0.8));
        }
        if (kind === "snow") for (let i = 0; i < 2; i++) env.particles.push({ kind: "puff", x: x + (i ? 4 : -4), y: y - 1, vx: i ? 6 : -6, vy: -5, g: 0, drag: 1.5, life: 0.5, max: 0.5, color: "W" });
        env.sfx.play(T.fx);
      }
      env.on("land", (e) => {
        if (e.who === "hero" && !REDUCED && !B.burrow) { sqT = 0.09; earT = 0.26; } // squash, and the ear tips lag a frame
        if (e.who === "hero" && B.burrow && B.burrow.phase === "under") { // tunnelling: a little spray where it surfaces for air
          for (let i = 0; i < 3; i++) bit(e.x + rand(-4, 4), env.FEET - 2, rand(-14, 14), rand(-24, -10), pick(T.bits), 80, 0.45);
          return;
        }
        landPuff(e.x, false);
        if (e.who === "hero" && B.shake > 0 && hero.state !== "jump") { B.shake--; B.shakeT = 0.9; hero.jump(); } // sand: hop again, shaking
      });

      /* ---- candles: hops near, wiggles its nose, a tiny sparkle snuffs the flame ---- */
      env.on("candleOut", (e) => {
        const c = e.candle, fx = c.x + (c.w || 6) / 2;
        for (let i = 0; i < 5; i++) env.particles.push({ kind: "pix", x: fx + rand(-2, 2), y: c.y - 4 + rand(-2, 1), vx: rand(-14, 14), vy: rand(-20, -4), g: 25, drag: 1, life: 0.45, max: 0.45, ramp: HB.FIRE_RAMPS.gold });
        env.sfx.play(TSS);
        if (B.burrow || B.freeze || B.job || B.munch || B.binky || hero.state === "sleep") return;
        if (B.wig) { B.wig.dur = Math.max(B.wig.dur, B.wig.t + 0.8); return; } // more candles: keep wiggling
        if (B.nib) return;
        B.wig = { x: fx, t: 0, wait: 0, dur: 1.3, start: false };
        hero.walkTo(env.clamp(fx - A.mouth.right - 8, 4, env.LW - hero.width - 4), false);
        hero.busy(6);
      });

      /* ---- presents: nibbles through the ribbon, the bits drop ---- */
      env.on("giftOpen", (e) => {
        if (B.burrow || B.freeze || B.wig || B.nib || B.job || B.munch || B.binky || hero.state === "sleep") return;
        const sw = e.gift && e.gift.sw, ribbon = (sw && sw.r) || "R";
        B.nib = { x: e.x, t: 0, wait: 0, bit: 0, color: ribbon };
        for (let i = 0; i < 4; i++) bit(e.x + rand(-3, 3), e.y, rand(-12, 12), rand(-26, -10), ribbon, 90, 0.7);
        hero.walkTo(env.clamp(e.x - A.mouth.right - 6, 4, env.LW - hero.width - 4), false);
        hero.busy(6);
      });

      /* ---- flyby: freezes, ears up, then thumps ---- */
      env.on("flyby", (e) => {
        if (B.burrow) return;
        if (e.phase === "enter") {
          if (B.freeze || hero.state === "sleep" || hero.state === "jump") return;
          B.wig = null; B.nib = null; B.shake = 0;
          B.freeze = { t: 0, go: false };
          settle(); hero.busy(10);
          env.say("!", 1.2);
          env.sfx.play(ALERT);
        } else if (B.freeze) {
          if (e.phase === "pass" && Math.abs(e.x - cx()) > 8) hero.face(e.x > cx() ? 1 : -1); // the ears follow it
          if (e.phase === "exit") { B.freeze.go = true; B.freeze.t = Math.max(B.freeze.t, 0.8); }
        }
      });

      /* ---- burrow ---- */
      function startBurrow() {
        const x = cx();
        B.burrow = { phase: "down", t: 0, x, loot: null, dir: hero.facing };
        B.wig = null; B.nib = null;
        settle(); hero.busy(30);
        for (let i = 0; i < 10; i++) bit(x + rand(-4, 4), env.FEET, rand(-24, 24), rand(-44, -18), pick(T.bits), 130, rand(0.4, 0.75));
        env.sfx.play(DIGGING);
      }
      G.startBurrow = startBurrow;
      const hole = (x) => { B.decals.push({ kind: "hole", x, t: 0, life: 9 }); if (B.decals.length > 8) B.decals.shift(); };
      function pickTarget(x) {
        const LW = env.LW, left = x - 24, right = LW - 24 - x;
        const dir = left > right ? -1 : 1, room = Math.max(left, right);
        const dist = Math.min(room, rand(50, 90));
        return Math.round(env.clamp(x + dir * dist, 20, LW - hero.width - 20));
      }
      function updateBurrow(dt) {
        const b = B.burrow;
        b.t += dt;
        hero.busy(2);
        if (b.phase === "down") {
          if (b.t >= 0.5) {
            hole(b.x);
            b.phase = "under"; b.t = 0;
            hero.walkTo(pickTarget(b.x), true);
          }
        } else if (b.phase === "under") {
          b.x = cx();
          if (!REDUCED && Math.floor(b.t * 18) !== Math.floor((b.t - dt) * 18)) bit(b.x + rand(-5, 5), env.FEET - 1, rand(-8, 8), rand(-14, -6), pick(T.bits), 60, 0.35);
          if ((idle() && b.t > 0.5) || b.t > 7) {
            b.phase = "up"; b.t = 0; b.x = cx();
            hole(b.x);
            const loot = env.ground.dig(b.x); // pops up with what it found
            b.loot = loot;
            env.sfx.play(POPUP);
            if (loot && loot.sprite) {
              const w = loot.sprite[0].length;
              env.ground.drop({ sprite: loot.sprite, x: b.x - w / 2 + b.dir * 6, y: env.FEET - 22 - loot.sprite.length, vx: b.dir * rand(8, 20), vy: -45 });
            }
          }
        } else if (b.t >= 0.45) {
          B.burrow = null; B.burrowCool = 1.2;
          hero.busy(0.6);
          hero.face(b.dir);
          env.hearts(hero.headX, hero.y - 4, 2);
          env.say(b.loot ? b.loot.name + "!" : "BOING!", 1.6);
        }
      }
      // how deep it has sunk (0 = out, H = gone)
      function depth() {
        const b = B.burrow;
        if (b.phase === "under") return H;
        if (b.phase === "down") return Math.round((H - 2) * Math.min(1, b.t / 0.5));
        return Math.round((H - 2) * (1 - Math.min(1, b.t / 0.45)));
      }

      /* ---- pets, by ground ---- */
      function printAt(x) {
        const col = env.ground.material.printColor;
        if (kind !== "snow" || !col) return;
        if (B.decals.some((d) => d.kind === "print" && Math.abs(d.x - x) < 14)) return;
        B.decals.push({ kind: "print", x, t: 0, life: Math.min(env.ground.material.printFadeS || 20, 20), col });
        if (B.decals.length > 8) B.decals.shift();
      }

      return {
        update(dt) {
          tick += dt;
          sqT = Math.max(0, sqT - dt); earT = Math.max(0, earT - dt);
          if (!REDUCED) {
            if (blinkSeq > 0) blinkSeq -= dt;
            else if ((blinkClock -= dt) <= 0) { blinkSeq = 0.36; blinkClock = 3 + (blinkN++ % 3) * 0.9; } // a slow blink every few seconds
          }
          const mv = Math.abs(hero.x - lastX);
          lastX = hero.x; moving = mv > 0.001; moveT = moving ? moveT + dt : 0; spd = mv / Math.max(dt, 0.001);
          rising = hero.y < lastY - 0.01; lastY = hero.y;
          B.petT = Math.max(0, B.petT - dt);
          B.sniffT = Math.max(0, B.sniffT - dt);
          B.burrowCool = Math.max(0, B.burrowCool - dt);
          for (const d of B.decals) d.t += dt;
          B.decals = B.decals.filter((d) => d.t < d.life);
          if (B.thumpT > 0) {
            const before = B.thumpT;
            B.thumpT = Math.max(0, B.thumpT - dt);
            // each thump lands when the foot comes down
            for (const edge of [0.39, 0.13]) if (before > edge && B.thumpT <= edge) { env.sfx.play(THUMP); dust(); }
          }
          if (B.burrow) { updateBurrow(dt); return; }

          // sand flies off a shaking bunny
          if (B.shakeT > 0) {
            B.shakeT -= dt;
            B.shakeSpark -= dt;
            if (B.shakeSpark <= 0 && !REDUCED) {
              B.shakeSpark = 0.04;
              const s = Math.random() < 0.5 ? -1 : 1;
              bit(cx() + s * 8, hero.y + rand(6, 18), s * rand(20, 45), rand(-18, -2), pick(T.bits), 110, 0.5);
            }
          }
          if (B.shake > 0 && hero.state === "idle" && B.shakeT <= 0) B.shake = 0; // the second hop got lost

          // the flyby freeze, then the thump
          if (B.freeze) {
            const f = B.freeze;
            f.t += dt;
            hero.busy(2);
            if ((f.go && f.t > 1.1) || f.t > 8) {
              B.freeze = null; B.thumpT = 0.52;
              env.say("THUMP!", 1.1);
            }
            return;
          }

          // nose wiggle at the candle
          const w = B.wig;
          if (w) {
            hero.busy(2);
            w.wait += dt;
            const near = Math.abs(mouthX() - w.x) < 22;
            if (idle() && (near || w.wait > 3)) {
              if (!w.start) { w.start = true; for (let i = 0; i < 3; i++) bit(mouthX() + rand(-2, 2), hero.y + 17 + rand(-2, 0), rand(-8, 8), rand(-16, -6), "Y", 30, 0.4); env.sfx.play(TSS); }
              hero.face(w.x > cx() ? 1 : -1);
              w.t += dt;
              if (w.t >= w.dur) { B.wig = null; hero.busy(0.5); env.hearts(hero.headX, hero.y - 4, 1); }
            }
          }
          // ribbon nibbling
          const n = B.nib;
          if (n) {
            hero.busy(2);
            n.wait += dt;
            const near = Math.abs(mouthX() - n.x) < 22;
            if (idle() && (near || n.wait > 3)) {
              hero.face(n.x > cx() ? 1 : -1);
              n.t += dt;
              if (Math.floor(n.t / 0.24) > n.bit && n.t < 1.5) {
                n.bit++;
                env.sfx.play(NIBBLE);
                bit(mouthX() + hero.facing * 2, hero.y + 17, rand(-10, 10), rand(-16, -6), n.color, 110, 0.6);
              }
              if (n.t >= 1.7) { B.nib = null; hero.busy(0.5); env.say("NOM NOM", 1.1); }
            }
          }
        },

        onPet(count) {
          if (B.burrow || B.freeze) return true;
          const n = ((count - 1) % 5) + 1;
          B.petT = 1.6; B.petN = n;
          B.wig = null; B.nib = null;
          settle();
          env.sfx.play(PURR);
          env.hearts(hero.headX, hero.y - 4, n === 5 ? 5 : 3);
          if (kind === "sand") {
            // hops in place, shaking the sand off
            B.shake = 1; B.shakeT = 0.9;
            hero.jump();
            env.say(pick(T.line), 1.3);
            return true;
          }
          if (n % 2 === 0) B.thumpT = 0.52;
          if (kind === "snow") {
            B.petT = 2; landPuff(cx(), true);
            printAt(Math.round(cx()) - 10);
          } else {
            B.petT = 2.2; // into the clover
            for (let i = 0; i < 8; i++) bit(cx() + rand(-12, 12), env.FEET - rand(0, 4), rand(-12, 12), rand(-30, -12), pick(["L", "G", "T", "W"]), 60, rand(0.6, 0.95));
          }
          env.say(n % 2 === 0 ? "THUMP!" : n === 5 ? "♥" : pick(T.line), 1.2);
          return true;
        },

        onIdle() {
          if (B.job || B.munch || B.patches.length || busyAct()) return true; // busy
          if (Math.random() < 0.4) { B.sniffT = 1.3; env.say("SNIFF SNIFF", 1.2); return true; }
          return false;
        },

        // the mound it digs in and travels under, and what it leaves on the ground
        drawFront(ctx) {
          for (const d of B.decals) {
            if (d.life - d.t < 2.5 && Math.floor(d.t * 8) % 2) continue; // blink out
            if (d.kind === "hole") env.draw(ctx, HOLE, d.x - 4, env.FEET + 1, { swaps: { a: T.mound.a } });
            else env.draw(ctx, BUNNY_PRINT, d.x, env.FEET + 2, { swaps: { x: d.col } });
          }
          const b = B.burrow;
          if (!b) return;
          let rows = 5, bob = 0;
          if (b.phase === "down") rows = Math.max(1, Math.ceil(5 * Math.min(1, b.t / 0.5)));
          else if (b.phase === "under") bob = REDUCED ? 0 : Math.floor(b.t * 8) % 2;
          else rows = Math.max(1, Math.ceil(5 * (1 - Math.min(1, b.t / 0.45))));
          env.draw(ctx, BUMP.slice(5 - rows), b.x + (hero.facing > 0 ? 2 : -3) - 5, env.FEET - rows + 1 - bob, { swaps: T.mound }); // under the head, which is a little off the body's centre
        },

        pose(state) {
          if (B.burrow) {
            const k = depth();
            if (k >= H - 1) return { body: ["."], tail: null, face: false, hat: false };
            return { body: sunk(Math.max(1, k)), dy: Math.max(1, k), tail: k >= 3 ? null : undefined, face: false, hat: k < 9 };
          }
          if (state === "jump" && B.binky) {
            // a twist in the air: three-quarter, face on, the other three-quarter, the back (cotton tail to us), round again
            const i = Math.floor((B.binky.t - TWIST_AT) / TWIST_STEP);
            if (REDUCED || i < 0 || i >= TWIST.length) return POSE.leap();
            const f = TWIST[i];
            return { body: f.body, legs: f.legs, dy: f.dy, tail: null, face: false }; // the tail is baked into the grid
          }
          if (state === "sleep") return POSE.nap();
          if (state === "eat") return POSE.flop({});
          const bl = !REDUCED && blinkSeq > 0 ? (0.36 - blinkSeq < 0.09 || 0.36 - blinkSeq >= 0.27 ? "half" : "shut") : "open"; // the slow blink
          const lean = earT > 0.13 ? 2 : earT > 0 ? 1 : 0; // the ear tips: flicked out, then settling
          if (state === "jump") {
            const jy = hero.y - (env.FEET - H);
            if (REDUCED) return POSE.peak({});
            if (rising) return jy > -5 ? POSE.takeoff({}) : POSE.peak({});
            return POSE.fall({});
          }
          if (state === "walk") {
            if (REDUCED) return null;
            if (!moving) return POSE.squash({ lean, eyes: bl });
            const f = Math.floor(moveT / (spd > 52 ? 0.05 : 0.075));
            return f === 0 ? POSE.takeoff({}) : f === 1 ? POSE.peak({}) : POSE.fall({});
          }
          if (state !== "idle") return null;
          const flip = REDUCED ? 0 : Math.floor(tick / 0.12) % 2;
          if (B.freeze) return POSE.stretched({}); // stretched tall, ears up, not a hair moving
          if (B.wig && B.wig.start) {
            const step = REDUCED ? 0 : Math.floor(tick / 0.07) % 2;
            return { ...POSE.sit({ nose: step ? -1 : 1, mouth: step ? "open" : "w" }), dy: !REDUCED && Math.floor(tick / 0.14) % 2 ? 0 : 1 };
          }
          if (B.nib && B.nib.t > 0) {
            const open = !REDUCED && Math.floor(B.nib.t / 0.12) % 2 === 0 && B.nib.t < 1.5;
            return POSE.flop({ nose: flip ? -1 : 1, mouth: open ? "open" : "w", blush: open ? "m" : "p" }, true);
          }
          if (B.munch && B.munch.t > 0.2) {
            const m = B.munch, open = !REDUCED && Math.floor(m.t / 0.13) % 2 === 0 && m.bites < 4;
            return POSE.flop({ nose: flip ? -1 : 1, mouth: open ? "chew" : "w", blush: open ? "m" : "p" }, true);
          }
          if (B.thumpT > 0) {
            const up = B.thumpT > 0.39 || (B.thumpT <= 0.26 && B.thumpT > 0.13); // up, down (thump), up, down (thump)
            return up ? POSE.thumpUp() : POSE.flop({}, true);
          }
          if (B.petT > 0) {
            // snow and clover: it flops right down (low, ears out)
            const low = kind !== "sand" && B.petT > 0.2;
            return POSE.flop({ nose: flip ? -1 : 1 }, low);
          }
          if (B.sniffT > 0) return POSE.sit({ nose: flip ? -1 : 1, eyes: bl });
          if (sqT > 0) return POSE.squash({ lean, eyes: bl });
          return POSE.sit({ lean, eyes: bl });
        },
      };
    },
  };
})(window.HB);
