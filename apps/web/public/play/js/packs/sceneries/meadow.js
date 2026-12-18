/* ==========================================================================
   SCENERY PACK: meadow
   A pastel meadow that dresses itself for the occasion (see `moods`): the
   baked sky, hills, village and grass, plus what moves in it (clouds, party
   decor, butterflies / snow / petals / fireflies) and the sun with its click
   gag.

   Value structure (light -> dark -> mid): a calm 3-band sky, hills one step
   darker, and a clear MID-value play ground, so cream, peach and lilac
   characters, cakes and presents are the lightest things in the frame.
   Scenery props live in the back plane only; the ground stays clear.

   A scenery may ADD palette keys, never redefine a base one (see packs.js).

   MATERIAL (optional data: what the ground is and does; absent = the engine's own behaviour)
     material: {
       id: "grass",                       // a name, for logs
       prints: "none" | "keep" | "wash",  // footprints: none; kept until they fade; or kept until clearPrints() washes them
       printColor: "<palette key>",       // required unless prints is "none"
       printFadeS: 40,                    // seconds until a print is gone (absent = never; "wash" clears by env.ground.clearPrints(a, b))
       fall: "land" | "bounce" | "sink" | "roll", // what treats, present lids, confetti and env.ground.drop items do on landing ("land" = stop dead, today's)
       sound: { lowpass: 3200, gain: 0.8 }, // the master audio path: a low-pass filter (Hz) and a level, set once at boot
       smoke: { kind: "smoke" | "fluff" | "flake" | "drift", colors: ["W", "g"] }, // what blown-out candles give off (colors: palette keys)
       colors: ["G", "T"],                // optional: the specks a dig kicks up (default: printColor, then smoke colors, then tapSpark)
       dig(env, x) { return { sprite, name, sound? } | null }, // what a dig at x turns up, called by env.ground.dig(x)
     }
   The runtime may use, beyond the helpers above (docs/architecture.md, "Combos"):
     env.on(name, fn)   events: step, land, candleOut, giftOpen, flyby, pet, tap, idle, drop
     env.ground         { material, dig(x), drop({ sprite, x, y, vx, vy }), print(x, facing), clearPrints(a, b) }
     env.partner / env.intent / env.hero (x, y, headX, facing, state, width, walkTo, jump, say, face, busy)
   `create(env)` returns this scenery's runtime for one card; `env` is the
   engine's view of the world (sizes, helpers, and the effects it can fire).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* smiling sun, 12x12 — rays are drawn procedurally around it */
  const SUN = [
    "....KKKK....",
    "..KKYYYYKK..",
    ".KYWWYYYYYK.",
    ".KYWYYYYYYK.",
    "KYYYYYYYYYOK",
    "KYYKYYYYKYOK",
    "KYYKYYYYKYOK",
    "KYpYYYYYYpOK",
    ".KYYYKKYYOK.",
    ".KYYYYYYOOK.",
    "..KKOOOOKK..",
    "....KKKK....",
  ];
  /* secret: the sun puts on sunglasses */
  const SUN_SHADES = [
    "............",
    "............",
    "............",
    "............",
    "............",
    "..KKKKKKKK..",
    "..KCK..KCK..",
  ];
  /* clouds: W = body, g = shade (swapped per mood) */
  const CLOUD = [
    "......gggg......",
    "...gggWWWWgg....",
    "..gWWWWWWWWWgg..",
    ".gWWWWWWWWWWWWg.",
    "gWWWWWWWWWWWWWWg",
    ".gggggggggggggg.",
  ];
  const CLOUD_SMALL = [
    "...gggg...",
    ".ggWWWWgg.",
    "gWWWWWWWWg",
    ".gggggggg.",
  ];
  const CLOUD_HEART = [
    "..ggg...ggg..",
    ".gWWWg.gWWWg.",
    "gWWWWWgWWWWWg",
    "gWWWWWWWWWWWg",
    "gWWWWWWWWWWWg",
    ".gWWWWWWWWWg.",
    "..gWWWWWWWg..",
    "...gWWWWWg...",
    "....gWWWg....",
    ".....gWg.....",
    "......g......",
  ];
  /* bunting pennant: b = colour, a = its shade */
  const FLAG = ["bbbbb", ".bbba", ".bba.", "..a.."];
  const BUTTERFLY = [
    ["b.b", "bKb"],
    ["...", "bKb"],
  ];
  const PETAL = [["b.", ".b"], ["bb"]];
  /* little heart star, b = colour */
  const HEART_STAR = [".b.b.", "bbbbb", ".bbb.", "..b.."];
  /* a tiny far-away pine: p = needles, s = snow cap */
  const PINE = [
    "..s..",
    ".sps.",
    "..p..",
    ".ppp.",
    "ppppp",
    "..p..",
  ];
  // The eaves, walls and foundation share a continuous outline against the snow.
  const COTTAGE = [
    "....KKK....",
    "...KsssK...",
    "..KsrrrsK..",
    ".KsrrrrrsK.",
    "KrrrrrrrrrK",
    ".KKKKKKKKK.",
    ".KwwwwwwwK.",
    ".KllwKKwlK.",
    ".KllwKDwlK.",
    ".KwwwKDwwK.",
    ".KKKKKKKKK.",
  ];

  /* what a dig turns up (dug_up by the pup, shown by whoever dug) */
  const LOOT = {
    root: { name: "ROOT", weight: 3, sprite: [
      ".....KK..",
      "...KKOOK.",
      ".KKOORK..",
      "KOOORK...",
      ".KKK.....",
    ] },
    beetle: { name: "BEETLE", weight: 3, sprite: [
      ".K...K.",
      "..KKK..",
      ".KBCBK.",
      "KBBCBBK",
      ".KBCBK.",
      "K.KKK.K",
    ] },
    bone: { name: "BONE", weight: 2, sprite: [
      "KK....KK",
      "KWKKKKWK",
      ".KWWWWK.",
      "KWKKKKWK",
      "KK....KK",
    ] },
    toy: { name: "TOY", weight: 1, sprite: [   // a lost rubber duck
      "..KKK...",
      ".KYYYK..",
      ".KYKYOOK",
      ".KYYYKKK",
      "KYYYYYYK",
      ".KKKKKK.",
    ] },
  };
  /* a flower that springs up where the ground is tapped: b = petals, Y = heart, T/L = stem and leaf */
  const SPROUT = [
    "..T..",
    ".TT..",
    "..T..",
  ];
  const BUD = [
    "..b..",
    "..T..",
    ".LT..",
    "..T..",
  ];
  const BLOOM = [
    "..b..",
    ".bYb.",
    "..b..",
    "..T..",
    ".LT..",
    "..T..",
  ];

  // ordered-dither matrix for the sky band edges and the ground fade
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

  /* ------------------------------------------------------------- MOODS ---
     One row per occasion id (+ "default" for any other id). The code below
     only reads this table. Colours are palette keys; `colors` lists the keys
     this mood adds (values are hex).
       sky      up to 3 wide bands: [start y, key], dithered 3 rows at each edge
       far/near hill colours, nearEdge = the lit rim of the near hills
       ground / ground2 / groundEdge, shadow = the ground shadow under the hero
       cloud    { body, shade, heart }   sun { y }
       roofs / walls / lit      the far village (lit = windows glow)
       pines    count of tiny back-plane pines on the far hills
       deco     { kind: "bunting" | "lights" | "fairy", cord, ... }
       ambient  list of { kind, n, colors } (see AMBIENT)
       stars    { n, hearts }                                              */
  const MOODS = {
    birthday: {
      label: "bunting under a smiling sun",
      colors: { mwBt: "#3893ed", mwBm: "#60ccff", mwBl: "#b6f6ff", mwFb: "#5089c1", mwNb: "#269f86", mwEb: "#77de86", mwGb: "#8ad955", mwG2b: "#56b84f", mwSb: "#226d61" },
      sky: [[0, "mwBt"], [34, "mwBm"], [62, "mwBl"]],
      far: "mwFb", farCap: null, near: "mwNb", nearEdge: "mwEb",
      ground: "mwGb", ground2: "mwG2b", groundEdge: "L", shadow: "mwSb",
      tuft: "L", flowers: ["p", "Y", "W"],
      cloud: { body: "W", shade: "g", heart: false }, sun: { y: 22 },
      roofs: ["m", "B", "R"], walls: ["Y", "p", "C"], lit: false, pines: 0,
      deco: { kind: "bunting", cord: "K", flags: [["p", "m"], ["Y", "O"], ["S", "B"], ["L", "G"], ["g", "D"]] },
      ambient: [{ kind: "butterfly", n: 4, colors: ["p", "Y", "S", "D"] }],
      stars: null, bloom: ["p", "W", "m", "S"],
    },

    /* cozy and festive: dusk-blue sky, snow-capped hills and pines, warm
       windows, a string of coloured lights, a little slow snow */
    christmas: {
      label: "string lights over a snowy meadow",
      colors: {
        mwXt: "#4560b4", mwXm: "#81b9ea", mwXl: "#ffe1b7", mwFx: "#687fbd", mwNx: "#378b85", mwEx: "#beefea",
        mwGx: "#69c494", mwG2x: "#419f81", mwSx: "#276066", mwSnow: "#eef0fb", mwPine: "#174968", mwCordX: "#273c68",
        mwRed: "#ff454c", mwGold: "#ffd66a", mwGreen: "#52ef8f", mwBlue: "#4adeff", mwCx: "#f6f3fb", mwCxs: "#d3d5ec",
      },
      sky: [[0, "mwXt"], [32, "mwXm"], [62, "mwXl"]],
      far: "mwFx", farCap: "mwSnow", near: "mwNx", nearEdge: "mwEx",
      ground: "mwGx", ground2: "mwG2x", groundEdge: "mwEx", shadow: "mwSx",
      tuft: "mwEx", flowers: [],
      cloud: { body: "mwCx", shade: "mwCxs", heart: false }, sun: { y: 24 },
      roofs: ["mwRed", "mwCordX", "mwPine"], walls: ["W", "g", "W"], lit: true, pines: 9, roofSnow: "mwSnow",
      deco: { kind: "lights", cord: "mwCordX", bulbs: ["mwRed", "mwGold", "mwGreen", "mwBlue"] },
      ambient: [{ kind: "snow", n: 14, colors: ["W"] }],
      stars: null, bloom: ["W", "mwBlue", "mwGold"],
    },

    /* soft and romantic: golden-hour sky, heart clouds, fairy lights,
       a few stars, drifting petals and fireflies */
    anniversary: {
      label: "fairy lights under a golden sky",
      colors: {
        mwAt: "#7251b6", mwAm: "#f17e9d", mwAl: "#ffcd82", mwFa: "#9c6096", mwNa: "#457983", mwEa: "#8bce91",
        mwGa: "#74c579", mwG2a: "#43a274", mwSa: "#236160", mwCa: "#fff2c8", mwCas: "#ffae91",
      },
      sky: [[0, "mwAt"], [30, "mwAm"], [58, "mwAl"]],
      far: "mwFa", farCap: null, near: "mwNa", nearEdge: "mwEa",
      ground: "mwGa", ground2: "mwG2a", groundEdge: "mwEa", shadow: "mwSa",
      tuft: "mwEa", flowers: ["p", "Y"],
      cloud: { body: "mwCa", shade: "mwCas", heart: true }, sun: { y: 44 },
      roofs: ["m", "R", "p"], walls: ["W", "mwCa", "g"], lit: true, pines: 0,
      deco: { kind: "fairy", cord: "K", bulbs: ["Y", "W", "O"] },
      ambient: [{ kind: "petal", n: 8, colors: ["p", "m"] }, { kind: "firefly", n: 7, colors: ["Y"] }],
      stars: { n: 9, hearts: 3 }, bloom: ["p", "m", "W", "Y"],
    },
  };
  MOODS.default = Object.assign({}, MOODS.birthday, { label: "a sunny meadow" });

  const moodFor = (id) => MOODS[id] || MOODS.default;
  const currentId = () => (HB.pack && HB.pack.occasion ? HB.pack.occasion.id : undefined);
  // soil, for the specks a dig kicks up (a scenery may add keys, never redefine one)
  const SOIL = { mwDirt: "#b58a74", mwDirtD: "#8f6a62" };
  const PALETTE = Object.assign({}, SOIL, ...Object.values(MOODS).map((m) => m.colors));

  /* The ambient particles, by kind. `pass` says where they draw: "mid" is
     behind the hero, "front" in front. Each keeps its own tiny state. */
  const AMBIENT = {
    butterfly: {
      pass: "front",
      init: (a, i, { rand, LW }) => ({ x: rand(0, LW), y: rand(70, 94), ph: rand(0, 6), vx: rand(6, 12) * (i % 2 ? 1 : -1), c: a.colors[i % a.colors.length] }),
      update(f, dt, { LW, clamp }) {
        f.ph += dt;
        f.x += (f.vx + Math.sin(f.ph * 0.8) * 6) * dt;
        f.y += Math.cos(f.ph * 1.7) * 10 * dt;
        if (f.x < -4) f.x = LW + 2;
        if (f.x > LW + 4) f.x = -2;
        f.y = clamp(f.y, 64, 96);
      },
      draw(f, ctx, t, { draw, REDUCED }) {
        draw(ctx, BUTTERFLY[REDUCED ? 0 : Math.floor(f.ph * 6) % 2], f.x, f.y, { swaps: { b: f.c }, flip: f.vx < 0 });
      },
    },
    snow: {
      pass: "front",
      init: (a, i, { rand, LW, GROUND }) => ({ x: rand(0, LW), y: rand(0, GROUND), ph: rand(0, 6), vy: rand(5, 9), c: a.colors[i % a.colors.length] }),
      update(f, dt, { GROUND }) {
        f.ph += dt;
        f.y += f.vy * dt;
        if (f.y > GROUND + 8) f.y = -2;
      },
      draw(f, ctx, t, { dot, REDUCED }) {
        dot(ctx, f.x + (REDUCED ? 0 : Math.round(Math.sin(f.ph * 0.7) * 3)), f.y, f.c);
      },
    },
    petal: {
      pass: "front",
      init: (a, i, { rand, LW, GROUND }) => ({ x: rand(0, LW), y: rand(0, GROUND), ph: rand(0, 6), vy: rand(6, 10), c: a.colors[i % a.colors.length] }),
      update(f, dt, { GROUND, LW }) {
        f.ph += dt;
        f.y += f.vy * dt;
        f.x += Math.sin(f.ph * 0.9) * 6 * dt + 2 * dt;
        if (f.y > GROUND + 8) f.y = -3;
        if (f.x > LW + 3) f.x = -3;
      },
      draw(f, ctx, t, { draw, REDUCED }) {
        draw(ctx, PETAL[REDUCED ? 0 : Math.floor(f.ph * 2) % 2], f.x, f.y, { swaps: { b: f.c } });
      },
    },
    firefly: {
      pass: "mid",
      init: (a, i, { rand, LW }) => ({ x: rand(0, LW), y: rand(74, 97), ph: rand(0, 6), vx: rand(-3, 3), c: a.colors[i % a.colors.length] }),
      update(f, dt, { LW, clamp }) {
        f.ph += dt;
        f.x += (f.vx + Math.sin(f.ph * 0.5) * 3) * dt;
        f.y += Math.cos(f.ph * 0.7) * 3 * dt;
        if (f.x < -2) f.x = LW + 1;
        if (f.x > LW + 2) f.x = -1;
        f.y = clamp(f.y, 72, 98);
      },
      draw(f, ctx, t, { dot, REDUCED }) {
        const glow = REDUCED ? 1 : Math.sin(f.ph * 1.6);
        if (glow < -0.3) return;
        dot(ctx, f.x, f.y, glow > 0.4 ? "W" : f.c);
      },
    },
  };

  /* The decor hung on the cord across the sky, by kind. */
  const DECOR = {
    bunting: {
      build(d, LW, wireY) {
        const items = [];
        for (let x = 3, i = 0; x < LW - 3; x += 8, i++) {
          const [b, a] = d.flags[i % d.flags.length];
          items.push({ x, y: wireY(x + 2), sw: { b, a }, i });
        }
        return items;
      },
      draw(items, ctx, t, e) {
        const flutter = e.state.partyT > 0 ? 10 : 2;
        for (const f of items) {
          const sway = e.REDUCED ? 0 : Math.round(Math.sin(t * flutter + f.i * 0.9) * 0.6);
          e.draw(ctx, FLAG, f.x + sway, f.y + 1, { swaps: f.sw });
        }
      },
    },
    lights: {
      build(d, LW, wireY) {
        const items = [];
        for (let x = 4, i = 0; x < LW - 3; x += 7, i++) items.push({ x, y: wireY(x), c: d.bulbs[i % d.bulbs.length], i });
        return items;
      },
      draw(items, ctx, t, e, d) {
        const speed = e.state.partyT > 0 ? 4 : 0.9;
        for (const l of items) {
          const on = e.REDUCED || Math.floor(t * speed + l.i) % 3 !== 0; // 1 in 3 dims, stepped
          e.dot(ctx, l.x, l.y + 1, d.cord);
          e.dot(ctx, l.x, l.y + 2, on ? l.c : d.cord);
          e.dot(ctx, l.x, l.y + 3, on ? l.c : d.cord);
          if (on) e.dot(ctx, l.x - 1, l.y + 2, "W");
        }
      },
    },
    fairy: {
      build(d, LW, wireY) {
        const items = [];
        for (let x = 2, i = 0; x < LW - 1; x += 5, i++) items.push({ x, y: wireY(x), i });
        return items;
      },
      draw(items, ctx, t, e, d) {
        const speed = e.state.partyT > 0 ? 3 : 0.8;
        for (const l of items) {
          const c = e.REDUCED ? d.bulbs[0] : d.bulbs[Math.floor(t * speed + l.i * 0.7) % d.bulbs.length];
          e.dot(ctx, l.x, l.y + 1, c);
        }
      },
    },
  };

  HB.packs.sceneries.meadow = {
    id: "meadow",
    sprites: {
      sun: SUN, sunShades: SUN_SHADES, cloud: CLOUD, cloudSmall: CLOUD_SMALL, cloudHeart: CLOUD_HEART,
      flag: FLAG, butterfly: BUTTERFLY, petal: PETAL, heartStar: HEART_STAR, pine: PINE,
    },
    palette: PALETTE,     // extra colours (every mood's), added to the base palette
    moods: MOODS,
    // these follow the occasion, read when the engine needs them (HB.pack is set by then)
    get lockColors() {
      const { sky, ground } = moodFor(currentId());
      return [sky[0][1], sky[1][1], sky[2][1], ground];
    },
    get skyTop() { return moodFor(currentId()).sky[0][1]; }, // colour of the extra sky rows on tall screens
    get label() { return moodFor(currentId()).label; },      // for the stage's screen-reader label
    get shadow() { return moodFor(currentId()).shadow; },    // the ground shadow under the character
    /* THE GROUND: grass over soft soil. No prints, things bounce, sound is a little muffled,
       candle smoke becomes dandelion fluff, and digs turn things up. */
    material: {
      id: "grass",
      prints: "none",
      fall: "bounce",
      sound: { lowpass: 5600, gain: 0.95 },
      smoke: { kind: "fluff", colors: ["W", "g"] },
      colors: ["mwDirt", "mwDirtD", "G", "T"],
      dig(env) {
        let r = env.rand(0, Object.values(LOOT).reduce((a, l) => a + l.weight, 0));
        for (const l of Object.values(LOOT)) {
          if ((r -= l.weight) <= 0) return { sprite: l.sprite, name: l.name, sound: [{ freq: 520, dur: 0.06, slide: 300, vol: 0.14, type: "triangle" }] };
        }
        return { sprite: LOOT.root.sprite, name: LOOT.root.name };
      },
    },
    ground: "grass",      // what a tap on the floor lands on, for hints
    tapSpark: "L",        // the specks a tap on the ground kicks up
    hint: "Psst... the sun is ticklish",

    create(env) {
      const { P, draw, dot, rand, pick, seeded, clamp, REDUCED, state } = env;
      const M = moodFor(env.occasion);
      const E = { P, draw, dot, rand, pick, clamp, REDUCED, state, get LW() { return env.LW; }, get GROUND() { return env.GROUND; } };
      let clouds = [], decor = [], stars = [];
      const ambient = [];
      const sun = { x: 0, y: M.sun.y };
      let sunClicks = 0, sunCool = false;
      const flowers = [];   // sprung up where the ground was tapped: { x, y, age, c }
      let rustleAt = -1;

      /* a tap on the ground sprouts a flower (a few stay, the oldest wilts away) */
      env.on("tap", (e) => {
        if (e.took !== "ground") return;
        const x = Math.round(e.x), y = Math.round(clamp(e.y, env.GROUND + 3, env.LH - 4));
        if (flowers.some((f) => Math.abs(f.x - x) < 4 && Math.abs(f.y - y) < 3)) return;
        flowers.push({ x, y, age: REDUCED ? 9 : 0, c: pick(M.bloom) });
        if (flowers.length > 14) flowers.shift();
        env.sfx.play([{ freq: 900, dur: 0.05, slide: 400, vol: 0.05, type: "triangle", at: 0.25 }]);
      });
      /* every footstep rustles: quiet, and no more than about six a second */
      env.on("step", () => {
        if (state.t - rustleAt < 0.16) return;
        rustleAt = state.t;
        env.sfx.play([{ noise: true, freq: 2400, dur: 0.05, vol: 0.03, q: 0.5 }]);
      });

      function wireY(x) {
        const half = env.LW / 2, u = (x - half) / half;
        return Math.round(3 + 13 * (1 - u * u));
      }

      /* Called on every resize, after the engine has laid out its own parts.
         Keeps the clouds' x so nothing jumps when the window changes. */
      function layout() {
        const LW = env.LW, SKY = env.SKY;
        sun.x = Math.round(LW * 0.12); sun.y = M.sun.y;

        const r = seeded(7);
        const prevX = clouds.map((c) => c.x);
        clouds = Array.from({ length: Math.max(3, Math.round(LW / 55)) + Math.round(SKY / 30) }, (_, i) => ({
          x: r() * LW, y: 6 + Math.floor(r() * 34) - Math.floor(r() * SKY * 0.85), small: i % 2 === 1, speed: 1.5 + r() * 2.5,
        }));
        clouds.forEach((c, i) => { if (prevX[i] != null) c.x = prevX[i]; }); // no jump on resize

        decor = DECOR[M.deco.kind].build(M.deco, LW, wireY);

        stars = [];
        if (M.stars) {
          const rs = seeded(31);
          for (let i = 0; i < M.stars.n; i++) stars.push({ x: 4 + Math.floor(rs() * (LW - 8)), y: 3 + Math.floor(rs() * 24) - Math.floor(rs() * SKY * 0.8), ph: rs() * 6, heart: i < M.stars.hearts });
        }

        if (!ambient.length)
          for (const a of M.ambient)
            for (let i = 0; i < a.n; i++) ambient.push({ kind: AMBIENT[a.kind], ...AMBIENT[a.kind].init(a, i, E) });
      }

      /* Paints the static background into `b`, an LW x LH 2d context. */
      function bake(b) {
        const { LW, LH, GROUND } = env;
        const r = seeded(42);

        // sky: wide calm bands, a 3-row ordered dither only at each band edge
        const bands = M.sky;
        for (let y = 0; y < GROUND; y++) {
          for (let x = 0; x < LW; x++) {
            let col = bands[0][1];
            for (let i = 1; i < bands.length; i++) {
              const [by, c] = bands[i];
              if (y >= by + 2) col = c;
              else if (y >= by - 1) { if (BAYER[y & 3][x & 3] < ((y - (by - 1) + 1) / 4) * 16) col = c; break; }
              else break;
            }
            dot(b, x, y, col);
          }
        }

        // secret rainbow, drawn into the sky before the hills cover its feet
        if (sunCool) {
          const cx = LW * 0.55, cy = GROUND + 6, cols = ["m", "R", "O", "Y", "L", "S", "D"];
          for (let y = 0; y < GROUND; y++) for (let x = 0; x < LW; x++) {
            const k = Math.floor((Math.hypot(x - cx, (y - cy) * 1.15) - 48) / 2);
            if (k >= 0 && k < cols.length) dot(b, x, y, cols[k]);
          }
        }

        // The long cloud bank sits lower than the small drifting clouds.
        for (let x = 0; x < LW; x++) {
          const y = Math.round(67 + 4 * Math.sin(x * 0.067) - 6 * Math.abs(Math.sin(x * 0.14)) - 2 * Math.abs(Math.sin(x * 0.32)));
          for (let k = y; k < 76; k++) dot(b, x, k, k < y + 2 ? M.cloud.body : M.sky[2][1]);
        }
        // far hills + tiny village of cottages
        const farY = (x) => Math.round(72 + 4 * Math.sin(x * 0.045 + 0.5) + 2 * Math.sin(x * 0.11));
        for (let x = 0; x < LW; x++) for (let y = farY(x); y < GROUND; y++) dot(b, x, y, M.far);
        if (M.farCap) for (let x = 0; x < LW; x++) { // snow on the far ridge
          const y0 = farY(x);
          dot(b, x, y0, M.farCap);
          if (y0 < 71) dot(b, x, y0 + 1, M.farCap);
        }
        // tiny pines along the far hills (back plane only)
        if (M.pines) {
          const rp = seeded(77);
          for (let i = 0; i < M.pines; i++) {
            const px = Math.floor(4 + rp() * (LW - 8)), py = farY(px) - 5;
            draw(b, PINE, px - 2, py, { swaps: { p: "mwPine", s: "mwSnow" } });
          }
        }
        // Space the houses along the ridge. Paint them after the pines so
        // branches cannot cut through a roof or cover a window.
        // Leave the cake and the Christmas tree silhouetted against open sky.
        const left = M.pines ? 48 : 12;
        const span = LW - left - 50;
        const count = Math.max(2, Math.ceil(span / 56));
        for (let i = 0; i < count; i++) {
          const x = Math.floor(left + (i + 0.2 + r() * 0.6) * span / count);
          const roof = M.roofs[i % M.roofs.length];
          const wall = M.walls[i % M.walls.length];
          draw(b, COTTAGE, x - 5, farY(x) - 9, { swaps: {
            r: roof, s: M.roofSnow || roof, w: wall, l: M.lit ? "Y" : "B", D: r() < 0.5 ? "P" : "O",
          } });
        }
        // near hills
        const nearY = (x) => Math.round(84 + 3 * Math.sin(x * 0.06 + 2) + 1.5 * Math.sin(x * 0.17));
        for (let x = 0; x < LW; x++) {
          const ny = nearY(x);
          for (let y = ny; y < GROUND; y++) dot(b, x, y, y === ny ? M.nearEdge : M.near);
        }
        // A hedge at the foot of the hill, with a few sunlit leaf clusters.
        for (let x = 0; x < LW; x++) {
          const h = Math.round(4 + 2 * Math.sin(x * 0.27) + 1.5 * Math.sin(x * 0.58));
          for (let k = 1; k <= h; k++) dot(b, x, GROUND - k, k === h ? M.nearEdge : M.shadow);
          if (h > 3 && x % 5 === 0) dot(b, x, GROUND - h + 2, M.near);
        }
        // ground: lit top edge, a mid-value field, a slightly deeper lower band
        for (let y = GROUND; y < LH; y++) {
          for (let x = 0; x < LW; x++) {
            let col = y === GROUND ? M.groundEdge : M.ground;
            const d = y - (GROUND + 8);
            if (d >= 0) col = BAYER[y & 3][x & 3] < Math.min(16, d * 4) ? M.ground2 : M.ground;
            dot(b, x, y, col);
          }
        }
        // grass tufts + a few flowers (texture only, kept sparse and low in contrast)
        for (let i = 0; i < LW / 4; i++) {
          const x = Math.floor(r() * LW), y = GROUND + Math.floor(r() * 14);
          if (y === GROUND) { dot(b, x, y - 1, M.tuft); dot(b, x + 2, y - 1, M.tuft); }
          else if (r() < 0.25 && M.flowers.length) { dot(b, x, y, pick(M.flowers)); dot(b, x, y + 1, M.ground2); }
          else dot(b, x, y, M.tuft);
        }
        // Clumps of grass break up the front edge, clear of the walking path.
        for (let x = 3; x < LW; x += 7 + Math.floor(r() * 11)) {
          const y = LH - 2 - Math.floor(r() * 4);
          dot(b, x, y, M.shadow); dot(b, x + 1, y + 1, M.shadow); dot(b, x + 2, y, M.shadow);
          dot(b, x + 1, y - 1, M.tuft);
          if (M.flowers.length && r() < 0.4) {
            const c = M.flowers[Math.floor(r() * M.flowers.length)];
            dot(b, x, y - 2, c); dot(b, x + 2, y - 2, c); dot(b, x + 1, y - 3, c);
            dot(b, x + 1, y - 2, "Y");
          }
        }
        // the cord the decor hangs from
        for (let x = 0; x < LW; x++) dot(b, x, wireY(x), M.deco.cord);
      }

      /* Drift. Only called when the player has not asked for reduced motion. */
      function update(dt) {
        const LW = env.LW;
        for (const f of flowers) f.age += dt;   // REDUCED flowers start in bloom
        for (const f of ambient) f.kind.update(f, dt, E);
        for (const c of clouds) {
          c.x += c.speed * dt;
          if (c.x > LW + 2) c.x = -18;
        }
      }


      const cloudSwaps = { W: M.cloud.body, g: M.cloud.shade };

      // behind everything: stars, clouds drift, then the sun with slowly turning rays
      function drawBack(ctx, t) {
        for (const s of stars) {
          if (s.heart) { draw(ctx, HEART_STAR, s.x, s.y, { swaps: { b: s.x % 2 ? "p" : "W" } }); continue; }
          dot(ctx, s.x, s.y, "W");
          if (!REDUCED && Math.floor(t * 1.2 + s.ph) % 4 === 0) { dot(ctx, s.x - 1, s.y, "W"); dot(ctx, s.x + 1, s.y, "W"); dot(ctx, s.x, s.y - 1, "W"); dot(ctx, s.x, s.y + 1, "W"); }
        }
        for (const c of clouds) draw(ctx, c.small ? CLOUD_SMALL : (M.cloud.heart ? CLOUD_HEART : CLOUD), c.x, c.y, { swaps: cloudSwaps });
        const sx = sun.x + 6, sy = sun.y + 6;
        const spin = REDUCED ? 0 : t * 0.4;
        for (let k = 0; k < 8; k++) {
          const a = spin + (k * Math.PI) / 4;
          for (let r = 8; r < 11; r++) dot(ctx, sx - 0.5 + Math.cos(a) * r, sy - 0.5 + Math.sin(a) * r, r === 8 ? "Y" : "O");
        }
        draw(ctx, SUN, sun.x, sun.y);
        if (sunCool) draw(ctx, SUN_SHADES, sun.x, sun.y);
      }

      // decor on the cord (party mode makes it flutter / blink faster), then back-plane ambience
      function drawMid(ctx, t) {
        DECOR[M.deco.kind].draw(decor, ctx, t, E, M.deco);
        for (const f of ambient) if (f.kind.pass === "mid") f.kind.draw(f, ctx, t, E);
        for (const f of flowers) {
          const grid = f.age < 0.3 ? SPROUT : f.age < 0.7 ? BUD : BLOOM;
          draw(ctx, grid, f.x - 2, f.y - grid.length, { swaps: { b: f.c, Y: f.c === "Y" ? "O" : "Y" } });
        }
      }

      // in front of the party
      function drawFront(ctx, t) {
        for (const f of ambient) if (f.kind.pass === "front") f.kind.draw(f, ctx, t, E);
      }

      function clickSun() {
        sunClicks++;
        env.sfx.twinkle();
        for (let k = 0; k < 6; k++) env.particles.push({ kind: "pix", layer: "sky", x: sun.x + 6, y: sun.y + 6, vx: rand(-30, 30), vy: rand(-30, 30), g: 0, drag: 2, life: 0.6, max: 0.6, color: pick(["W", "Y", "O"]) });
        if (sunClicks < 3) { env.floatText(sunClicks === 1 ? "HEHE" : "THAT TICKLES", sun.x + 6, sun.y + 14, "O"); return; }
        if (!sunCool) {
          sunCool = true;
          env.rebake(); // paints the rainbow in
          env.floatText("STAY SUNNY!", sun.x + 6, sun.y + 14, "O");
          env.burst(sun.x + 6, sun.y + 6, 30, { colors: ["Y", "O", "W", "p"] });
        }
      }

      /* A tap at world (x, y). Returns true when the scenery used it. */
      function click(x, y) {
        if (!env.inBox(x, y, sun.x - 3, sun.y - 3, 18, 18)) return false;
        clickSun();
        return true;
      }

      return { layout, bake, update, drawBack, drawMid, drawFront, click };
    },
  };
})(window.HB);
