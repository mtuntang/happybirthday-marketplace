/* ==========================================================================
   SCENERY PACK: snowy-night
   A crescent above a snowbound village. Each occasion has its own night
   colours and decorations. Three taps give the moon a nightcap and aurora.
   A scenery may ADD palette keys, never redefine a base one (see packs.js).

   MATERIAL: snow. Every step leaves a blue print that fades over ~20 s; whatever drops
   sinks a couple of px and gets a little snow rim; sound is muffled (low-pass 1800 Hz,
   quieter); candle smoke turns into slow flakes; a dig turns up a buried mitten, an
   acorn or a frozen berry; footsteps crunch softly; and the hero (and the partner)
   puff a breath of cold air every few seconds. Shape of `material`: see meadow.js.

   `create(env)` returns this scenery's runtime for one card; `env` is the
   engine's view of the world (sizes, helpers, and the effects it can fire).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  // Keep the inside of the crescent transparent against the stars and aurora.
  const MOON = [
    "......CCCC........",
    "....CCWWC.........",
    "...CWWWC..........",
    "..CWWWC...........",
    ".CWWWWC...........",
    ".CWWWC............",
    "CWWWWC........C...",
    "CWWWWC.......CWC..",
    "CWWWWWC.......C...",
    "CWWWWWWC..........",
    "CWWWWWWWC.........",
    "SCWWWWWWWCC......C",
    ".CWWWWWWWWWCCCCCCS",
    ".SCWWWWWWWWWWWWCS.",
    "..SCWWWWWWWWWWCS..",
    "...SSCCWWWWWCCS...",
    ".....SSCCCCSS.....",
    ".......SSSS.......",
  ];
  /* secret: the moon puts on a nightcap (drawn over its top) */
  const NIGHTCAP = [
    "......KWK.",
    "....KKRRK.",
    "..KKRRRRK.",
    ".KRRRRRmK.",
    "KWWWWWWWWK",
  ];
  /* u = dim moonlit snow (not the cream W, which belongs to the characters) */
  const COTTAGE = [
    "...KK....",
    "..KuuK.K.",
    ".KuuuuKDK",
    "KuuvuuvKK",
    "KKKKKKKKK",
    ".KPPPPPK.",
    ".KPYYPPK.",
    ".KPYYPmK.",
    ".KKKKKKK.",
  ];
  const PINE = [
    "...K...",
    "..KuK..",
    "..KeK..",
    ".KeueK.",
    ".KeeeK.",
    "KeueeeK",
    "KeeeeeK",
    "KKKeKKK",
    "...K...",
  ];
  /* the star field: [x as a fraction of the width, y, size (1 | 3 plus | 5 four-point), twinkles].
     Fixed on purpose (no dice): thick high where the sky is deepest, thinning toward the horizon,
     and it leaves the sagging wire, the moon and the cottage line alone (layout() filters). */
  const STARS = [
    [0.50, 4, 1], [0.40, 7, 1, 1], [0.58, 9, 3], [0.33, 3, 1], [0.66, 5, 1, 1], [0.45, 11, 1], [0.74, 8, 1],
    [0.62, 10, 5], [0.05, 17, 1], [0.10, 22, 3], [0.03, 28, 1, 1], [0.16, 19, 1], [0.20, 31, 1], [0.08, 36, 1],
    [0.26, 25, 1, 1], [0.31, 35, 1], [0.38, 26, 5], [0.64, 25, 1], [0.70, 21, 1, 1], [0.91, 17, 1], [0.95, 27, 3],
    [0.88, 36, 1], [0.60, 33, 1], [0.52, 29, 1], [0.47, 40, 1], [0.56, 46, 1], [0.12, 45, 1], [0.22, 42, 1],
    [0.68, 41, 1], [0.94, 45, 1, 1], [0.34, 48, 1], [0.78, 47, 1], [0.84, 11, 1],
  ];
  const HEART = ["..#.#..", ".#####.", ".#####.", "..###..", "...#..."]; // sky heart, 7x5, '#' = filled

  /* things buried in the snow (a dig turns one up) */
  const MITTEN = [
    "..KKK..",
    ".KRRRK.",
    "KKRRRK.",
    "KRRRRK.",
    ".KKRRK.",
    "..KmmK.",
    "..KWWK.",
    "..KKKK.",
  ];
  const ACORN = [
    "..K..",
    ".KPK.",
    "KPPPK",
    "KYOOK",
    ".KOK.",
    "..K..",
  ];
  const BERRY = [
    ".KGK.",
    "KmCmK",
    "KmmmK",
    ".KmK.",
  ];
  const LOOT = [
    { sprite: MITTEN, name: "MITTEN" },
    { sprite: ACORN, name: "ACORN" },
    { sprite: BERRY, name: "FROZEN BERRY" },
  ];
  const FOUND = [{ freq: 784, dur: 0.07, type: "triangle", vol: 0.1 }, { freq: 1175, dur: 0.1, type: "triangle", vol: 0.1, at: 0.07 }];

  /* Per-occasion dressing. Pure data: the code below reads it, never branches on ids.
     colours: sky[4] dark->light, far/near hills (+ rim = lit top edge), gnd/gnd2 play ground
     (+ gndRim), shadow under the character, glint (specks), wire, star (cream) / starDim (butter),
     halo (moon ring), starLine (constellation thread).
     decor: "bunting" | "lights" | "fairy"; bulbs colour the lights; glow = warm window spill;
     pineStar = a gold star on some pines; hearts = pink hearts among the stars;
     wonder = one brighter gold star of wonder; constellation = a tiny heart drawn in stars.
     ambient: list of { kind: snow|confetti, per: LW/per far, nearPer: LW/nearPer in front }. */
  const winter = {
    sky0: "#151d49", sky1: "#222e66", sky2: "#384884", sky3: "#576da9",
    far: "#2b3970", farRim: "#91bced", near: "#4665a1", nearRim: "#b5dfff",
    gnd: "#9ccff6", gnd2: "#80b1ea", gndRim: "#e3f9ff", shadow: "#435c9a",
    glint: "#e3f9ff", wire: "#756dae", star: "#fff4cb", starDim: "#88a3db", halo: "#6082c3", snow: "#d6edff",
  };
  const MOODS = {
    default: {
      colors: winter,
      decor: "lights", bulbs: ["R", "Y", "G", "S", "p"], glow: false, pineStar: false, hearts: 0,
      ambient: [{ kind: "snow", colors: ["snow", "W"], per: 15, nearPer: 55 }],
    },
    birthday: { // a bright little party under the moon: bunting, confetti
      colors: { ...winter, sky0: "#142354", sky1: "#273e82", sky2: "#3260a9", sky3: "#5395cb", far: "#335197", near: "#567fc1" },
      decor: "bunting", bulbs: ["p", "Y", "S", "G", "O", "R"], glow: false, pineStar: false, hearts: 0,
      ambient: [{ kind: "snow", colors: ["snow"], per: 17 }, { kind: "confetti", colors: ["Y", "p", "S", "G", "O", "R"], per: 15, nearPer: 70 }],
    },
    christmas: { // cozy: string lights, warm windows, gold-starred pines, quiet snow
      colors: { ...winter, sky0: "#101b40", sky1: "#182e5c", sky2: "#20547c", sky3: "#397f9c", far: "#26436b", near: "#446c95" },
      decor: "lights", bulbs: ["R", "Y", "G", "R", "Y", "G"], glow: true, pineStar: true, hearts: 0, wonder: true,
      ambient: [{ kind: "snow", colors: ["snow", "snow", "W"], per: 16, nearPer: 60 }],
    },
    anniversary: { // violet night with fairy lights and hearts
      colors: { ...winter, sky0: "#241745", sky1: "#392569", sky2: "#59418b", sky3: "#9961a7", far: "#493570", near: "#7262a2", gnd: "#b1b5f3", gnd2: "#959bde", starLine: "#ab96db", heart: "#ff86ad" },
      decor: "fairy", bulbs: ["Y", "W", "p", "Y"], glow: true, pineStar: false, hearts: 2, constellation: true,
      ambient: [
        { kind: "snow", colors: ["snow", "W"], per: 16, nearPer: 66 },
      ],
    },
  };

  const key = (mood, name) => `sn-${mood}-${name}`;
  const PALETTE = { u: "#dfe2f6", v: "#aab0e0", e: "#21627a", "sn-print": "#4a68ad", "sn-wonder": "#ffe590" }; // sprite keys; the ramps below are per mood
  for (const [id, m] of Object.entries(MOODS)) for (const [name, hex] of Object.entries(m.colors)) PALETTE[key(id, name)] = hex;

  HB.packs.sceneries["snowy-night"] = {
    id: "snowy-night",
    sprites: { moon: MOON, nightcap: NIGHTCAP, cottage: COTTAGE, pine: PINE },
    moods: MOODS,
    palette: PALETTE,
    get lockColors() {
      const c = (MOODS[HB.spec.occasion] || MOODS.default).colors;
      return [c.sky0, c.sky1, c.sky2, c.gnd];
    },
    skyTop: key("default", "sky0"),   // create() re-points these at the card's mood
    label: "snowy cottages under a crescent moon", // for the stage's screen-reader label
    ground: "snow",       // what a tap on the floor lands on, for hints
    shadow: key("default", "shadow"),
    tapSpark: key("default", "glint"),
    hint: "Psst... the moon is sleepy",

    // the ground is snow: it keeps every print for a while, swallows what falls, muffles sound, turns candle smoke into flakes
    material: {
      id: "snow",
      prints: "keep",
      printColor: "sn-print", // a mid-value blue, darker than every mood's snow so a print reads
      printFadeS: 20,
      fall: "sink",
      sound: { lowpass: 1800, gain: 0.6 },
      smoke: { kind: "flake", colors: ["W", "W", "g", "S"] },
      colors: ["W", "g", "B"], // the spray of a dig
      dig(env) {
        const loot = env.pick(LOOT);
        return { sprite: loot.sprite, name: loot.name, sound: FOUND };
      },
    },

    create(env) {
      const self = HB.packs.sceneries["snowy-night"];
      const { draw, dot, rand, seeded, REDUCED, state } = env;
      const moodId = MOODS[env.occasion] ? env.occasion : "default";
      const M = MOODS[moodId];
      const C = (name) => key(moodId, name);
      self.skyTop = C("sky0"); self.shadow = C("shadow"); self.tapSpark = C("glint");
      const col = (c) => (M.colors[c] ? C(c) : c); // a mood colour name or a base palette key

      let parts = [], stars = [], extras = [], bulbs = [];
      const moon = { x: 0, y: 20 };
      let moonClicks = 0, moonCool = false;
      let breathT = 2 + rand(0, 2), breathP = 3.5 + rand(0, 2), lastCrunch = -1;
      const rims = []; // snow settling round what dropped: { x, w, t }

      /* soft crunch under every foot (and a squashier one when a hopper lands) */
      env.on("step", (e) => {
        const t = state.t;
        if (t - lastCrunch < 0.09) return;
        lastCrunch = t;
        const q = e.who === "partner" ? 0.7 : 1;
        env.sfx.play([
          { noise: true, freq: (e.hop ? 700 : 1100) + (e.foot ? 250 : 0), dur: e.hop ? 0.07 : 0.05, vol: (e.hop ? 0.08 : 0.05) * q, q: 1.4 },
          { noise: true, freq: 1700 - (e.foot ? 300 : 0), dur: 0.03, vol: 0.03 * q, q: 2, at: 0.025 },
        ]);
      });

      /* what drops gets a little snow rim once it has sunk in (the engine sinks it; this is the snow on top) */
      env.on("drop", (e) => {
        const it = e.item;
        if (!it || !it.sprite) return; // confetti has no sprite: it just goes into the snow
        rims.push({ x: it.x, w: it.sprite[0].length, t: state.t });
        if (rims.length > 12) rims.shift();
      });

      /* a breath of cold air from an animal's mouth, drifting the way it faces */
      function breath(a) {
        const CH = HB.pack.character, A = CH.anchors, f = a.facing;
        const mx = a.x + (f > 0 ? A.mouth.right : A.mouth.left) + f, my = a.y + CH.face.mouth.y + 1;
        for (let k = 0; k < 2; k++) {
          env.particles.push({ kind: "puff", x: mx + f * k * 2, y: my - k, vx: f * (7 + k * 3), vy: -3 - k, g: 0, drag: 1.4, life: 0.9 + k * 0.25, max: 1.15, color: k ? "C" : "W" });
        }
      }

      /* One star: size 1 (a pixel), 3 (plus), 5 (four-point sparkle), 7 (the star of wonder).
         `lit` false is the dim step of a twinkle: the arms are gone, the heart stays. */
      function drawStar(ctx, s, lit) {
        const { x, y, size } = s, A = C("star"), B = C("starDim");
        const gold = size === 7;
        dot(ctx, x, y, lit ? (gold ? "sn-wonder" : A) : B);
        if (size < 3 || !lit) return;
        const arm = gold ? "sn-wonder" : A;
        dot(ctx, x - 1, y, arm); dot(ctx, x + 1, y, arm); dot(ctx, x, y - 1, arm); dot(ctx, x, y + 1, arm);
        if (size >= 5) { dot(ctx, x - 2, y, B); dot(ctx, x + 2, y, B); dot(ctx, x, y - 2, B); dot(ctx, x, y + 2, B); }
        if (gold) { dot(ctx, x, y - 3, B); dot(ctx, x, y + 3, B); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) dot(ctx, x + a, y + b, B); }
      }
      /* a tiny heart drawn in stars: six nodes joined by a faint thread */
      function drawHeart(ctx, ox, oy) {
        const N = [[0, 2], [2, 0], [4, 2], [6, 0], [8, 2], [4, 7]];
        for (let k = 0; k < N.length; k++) {
          const a = N[k], b = N[(k + 1) % N.length], n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
          for (let i = 1; i < n; i++) dot(ctx, ox + Math.round(a[0] + ((b[0] - a[0]) * i) / n), oy + Math.round(a[1] + ((b[1] - a[1]) * i) / n), C("starLine"));
        }
        for (const [nx, ny] of N) dot(ctx, ox + nx, oy + ny, C("star"));
        for (const [nx, ny] of [[2, 0], [6, 0]]) { dot(ctx, ox + nx - 1, oy + ny, C("starDim")); dot(ctx, ox + nx + 1, oy + ny, C("starDim")); }
      }

      function wireY(x) {
        const half = env.LW / 2, u = (x - half) / half;
        return Math.round(3 + 13 * (1 - u * u));
      }

      /* Called on every resize, after the engine has laid out its own parts.
         Keeps the particles' places so nothing jumps when the window changes. */
      function layout() {
        const LW = env.LW, SKY = env.SKY, GROUND = env.GROUND;
        moon.x = Math.round(LW * 0.8); moon.y = 24;

        const r = seeded(11);
        const prev = parts.map((p) => [p.x, p.y]);
        parts = [];
        for (const a of M.ambient) {
          const n = Math.round(LW / a.per) + (a.nearPer ? Math.round(LW / a.nearPer) : 0);
          for (let i = 0; i < n; i++) {
            const near = !!a.nearPer && i >= Math.round(LW / a.per);
            const p = { kind: a.kind, near, ph: r() * 6, col: col(a.colors[Math.floor(r() * a.colors.length)]),
              x: r() * LW, y: -SKY + r() * (GROUND + SKY), vy: (near ? 9 : 4) + r() * 4, sway: 2 + r() * 3, rest: GROUND - 4 + r() * 10 };
            parts.push(p);
          }
        }
        parts.forEach((p, i) => { if (prev[i]) { p.x = prev[i][0]; p.y = prev[i][1]; } });

        // the star field: a fixed table, thinned where it would touch the wire, the moon or a set piece
        const reach = (z) => (z === 5 ? 2 : z === 3 ? 1 : 0);
        extras = [];
        if (M.wonder) extras.push({ x: Math.round(LW * 0.5), y: 31, size: 7, tw: 1, ph: 1.3 });
        if (M.constellation) extras.push({ x: Math.round(LW * 0.5) - 4, y: 4, size: 0, ph: 0 }); // heart, 9x8, above the sagging wire
        const keepOut = extras.map((e) => [e.x - 5, e.y - 5, e.x + (e.size ? 5 : 13), e.y + (e.size ? 6 : 12)]);
        stars = [];
        STARS.forEach(([fx, y, size, tw], i) => {
          if (LW < 150 && i % 3 === 2) return; // a narrow frame gets a lighter field
          const x = Math.round(fx * LW), e = reach(size);
          const wy = wireY(x);
          if (!(y + e < wy - 1 || y - e > wy + 6)) return; // above the wire or well below its bulbs
          if (Math.hypot(x - moon.x - 6, y - moon.y - 6) < 17) return;
          if (keepOut.some((k) => x >= k[0] && x <= k[2] && y >= k[1] && y <= k[3])) return;
          stars.push({ x, y, size, tw: !!tw, ph: (i * 1.7) % 6 });
        });
        // Portrait canvases extend above the world. Give that sky its own stars.
        for (let i = 0; i < Math.floor(SKY * LW / 240); i++) {
          stars.push({ x: Math.floor(r() * LW), y: -1 - Math.floor(r() * SKY), size: i % 9 ? 1 : 3, tw: true, ph: r() * 6 });
        }
        for (const e of extras) if (e.size) stars.push(e);

        makeBulbs();
      }
      function makeBulbs() {
        bulbs = [];
        const step = M.decor === "fairy" ? 11 : M.decor === "lights" ? 8 : 6;
        for (let x = 4, i = 0; x < env.LW - 3; x += step, i++) bulbs.push({ x, y: wireY(x), col: M.bulbs[i % M.bulbs.length], i });
      }

      /* Paints the static background into `b`, an LW x LH 2d context. */
      function bake(b) {
        const { LW, LH, GROUND } = env;
        const r = seeded(42);

        // sky: four wide bands; the only dither is a 2 px checker at each seam
        const edges = [0, 24, 42, 58];
        for (let y = 0; y < GROUND; y++) {
          for (let x = 0; x < LW; x++) {
            let i = 0;
            for (let k = 1; k < edges.length; k++) if (y >= edges[k]) i = k;
            let c = i;
            const nxt = edges[i + 1];
            if (nxt !== undefined && y === nxt - 1 && ((x + y) & 1) === 0) c = i + 1;
            dot(b, x, y, C("sky" + c));
          }
        }

        // stars: the steady ones are baked; the few that twinkle are drawn live (drawBack)
        for (const s of stars) if (!s.tw) drawStar(b, s, true);
        for (const e of extras) if (!e.size) drawHeart(b, e.x, e.y);
        // hearts among the stars (anniversary)
        for (let i = 0; i < M.hearts; i++) {
          const hx = Math.round(LW * (0.12 + 0.2 * i + (i % 2) * 0.04)), hy = 22 + (i % 2) * 9 + Math.round(r() * 4);
          if (Math.hypot(hx - moon.x - 6, hy - moon.y - 6) < 16) continue;
          HEART.forEach((row, yy) => { for (let xx = 0; xx < row.length; xx++) if (row[xx] === "#") dot(b, hx + xx, hy + yy, C("heart")); });
        }

        // secret aurora, drawn into the sky before the hills cover its feet
        if (moonCool) {
          const ribbons = [
            { y0: 10, amp: 7, k: 0.045, ph: 1, cols: ["L", "G", "T"] },
            { y0: 26, amp: 5, k: 0.06, ph: 3.5, cols: ["S", "B", "D"] },
          ];
          for (const rb of ribbons) {
            for (let x = 0; x < LW; x++) {
              const base = rb.y0 + rb.amp * Math.sin(x * rb.k + rb.ph) + 3 * Math.sin(x * 0.11 + rb.ph);
              for (let k = 0; k < 9; k++) {
                if ((((Math.round(base) + k) & 1) === (x & 1)) && k < 8) dot(b, x, Math.round(base) + k, rb.cols[Math.min(2, Math.floor(k / 3))]);
              }
            }
          }
        }

        // Snowfields split along the ridge. The leeward slopes stay in shadow.
        for (let x = 0; x < LW; x++) {
          const offset = (x + 12) % 79 - 39;
          const top = Math.round(49 + Math.abs(offset) * 0.64 + 5 * Math.sin(x * 0.042) + 2 * Math.sin(x * 0.31));
          const cap = Math.max(0, 7 - Math.floor(Math.abs(offset) / 2) + Math.round(2 * Math.cos(x)));
          for (let y = top; y < 78; y++) {
            const lit = offset < (y - top) * 0.25;
            dot(b, x, y, C(y < top + cap ? (lit ? "nearRim" : "farRim") : (lit ? "sky2" : "sky1")));
          }
        }

        // far hills: a dark silhouette with a thin moonlit rim. Cottages and pines sit on it, behind the
        // horizon, clear of the tree (left) and the table (right).
        const farY = (x) => Math.round(72 + 4 * Math.sin(x * 0.045 + 0.5) + 2 * Math.sin(x * 0.11));
        for (let x = 0; x < LW; x++) for (let y = farY(x); y < GROUND; y++) dot(b, x, y, y === farY(x) ? C("farRim") : C("far"));
        // The taller cakes reach the ridge. Leave their candles a clear sky.
        const tableEdge = env.table ? env.table.x - 4 : LW;
        const cottages = [0.4, 0.62, 0.87];
        cottages.forEach((f, i) => {
          const hx = Math.round(LW * f + (i - 1) * 3);
          if (hx + 4 >= tableEdge) return;
          draw(b, COTTAGE, hx - 4, farY(hx + 4) - 7);
          if (M.glow) { // warm light spilling onto the snow below the door
            const cy = farY(hx + 4) - 7;
            for (let x = hx - 3; x <= hx + 3; x++) { dot(b, x, cy + 9, ((x + cy) & 1) ? "#f0b98a" : C("far")); }
            for (let x = hx - 1; x <= hx + 1; x += 2) dot(b, x, cy + 10, "#b07a6a");
          }
        });
        const pines = [0.3, 0.46, 0.52, 0.7, 0.76, 0.94];
        pines.forEach((f, i) => {
          if (LW < 150 && i % 2) return;
          const px = Math.round(LW * f);
          if (px + 6 >= tableEdge) return;
          draw(b, PINE, px, farY(px + 3) - 7);
          if (M.pineStar && i % 2 === 0) dot(b, px + 3, farY(px + 3) - 8, "Y");
        });
        // near hills, a step lighter
        const nearY = (x) => Math.round(84 + 3 * Math.sin(x * 0.06 + 2) + 1.5 * Math.sin(x * 0.17));
        for (let x = 0; x < LW; x++) {
          const ny = nearY(x);
          for (let y = ny; y < GROUND; y++) dot(b, x, y, y === ny ? C("nearRim") : C("near"));
        }
        // play ground: mid-value moonlit shadow snow, lit top edge, one soft seam lower down
        for (let y = GROUND; y < LH; y++) {
          for (let x = 0; x < LW; x++) {
            let c = "gnd";
            if (y === GROUND) c = "gndRim";
            else if (y >= GROUND + 12) c = "gnd2";
            else if (y === GROUND + 11 && ((x + y) & 1) === 0) c = "gnd2";
            dot(b, x, y, C(c));
          }
        }
        // a few glints and little drifts, sparse
        for (let i = 0; i < LW / 14; i++) {
          const x = Math.floor(r() * LW), y = GROUND + 2 + Math.floor(r() * 16);
          if (r() < 0.5) dot(b, x, y, C("glint"));
          else { dot(b, x, y, C("gnd2")); dot(b, x + 1, y, C("gnd2")); dot(b, x + 2, y, C("gnd2")); }
        }
        // the wire (lights or bunting hang from it)
        for (let x = 0; x < LW; x++) dot(b, x, wireY(x), C("wire"));
        if (M.decor === "bunting") {
          makeBulbs();
          bulbs.forEach((l) => {
            const c = l.col;
            for (let dx = -1; dx <= 1; dx++) { dot(b, l.x + dx, l.y + 1, c); dot(b, l.x + dx, l.y + 2, c); }
            dot(b, l.x, l.y + 3, c);
          });
        }
      }

      /* Drift. Only called when the player has not asked for reduced motion. */
      function update(dt) {
        const { LW, SKY, GROUND } = env;
        breathT -= dt;
        if (breathT <= 0) { breathT = 3 + rand(0, 2.5); if (env.hero.state !== "sleep") breath(env.hero); }
        const pn = env.partner;
        if (pn && pn.present) { breathP -= dt; if (breathP <= 0) { breathP = 3.5 + rand(0, 2.5); if (pn.state !== "sleep") breath(pn); } }
        for (const p of parts) {
          p.ph += dt;
          p.y += p.vy * dt;
          p.x += Math.cos(p.ph) * p.sway * dt;
          if (p.y > (p.near ? GROUND + 14 : p.rest)) { p.y = -SKY - 2; p.x = rand(0, LW); }
          if (p.x < -2) p.x = LW + 1;
          if (p.x > LW + 2) p.x = -1;
        }
      }

      function particle(ctx, p, t) {
        const x = Math.round(p.x), y = Math.round(p.y);
        if (p.kind === "confetti") {
          if (Math.sin(p.ph * 3) > 0) { dot(ctx, x, y, p.col); dot(ctx, x + 1, y, p.col); }
          else { dot(ctx, x, y, p.col); dot(ctx, x, y + 1, p.col); }
        } else dot(ctx, x, y, p.col);
      }

      // behind everything: the few twinkling stars, the moon in its ring, far ambient
      function drawBack(ctx, t) {
        // a slow, stepped twinkle on the few that have one: dim for a beat out of every four
        for (const s of stars) if (s.tw) drawStar(ctx, s, REDUCED || Math.floor(t * 0.8 + s.ph) % 4 !== 0);
        const mx = moon.x + 6, my = moon.y + 6;
        for (let y = -13; y <= 13; y++) for (let x = -13; x <= 13; x++) {
          const d = Math.hypot(x + 0.5, y + 0.5);
          if (d > 10 && d < 12 && x < 3 && (x + y) % 2 === 0) dot(ctx, mx + x, my + y, C("halo"));
        }
        draw(ctx, MOON, mx - 9, my - 9);
        if (moonCool) draw(ctx, NIGHTCAP, mx - 7, my - 12);
        for (const p of parts) if (!p.near) particle(ctx, p, t);
      }

      // the lights: bulbs hang from the wire and twinkle gently (a bit faster at a party)
      function drawMid(ctx, t) {
        if (M.decor === "bunting") return; // flags are baked
        const rate = state.partyT > 0 ? 4 : 1.2;
        for (const l of bulbs) {
          const on = REDUCED ? l.i % 2 === 0 : Math.floor(t * rate + l.i * 0.7) % 3 !== 0;
          dot(ctx, l.x, l.y + 1, on ? l.col : C("wire"));
          dot(ctx, l.x, l.y + 2, on ? l.col : C("wire"));
          if (on) dot(ctx, l.x - 1, l.y + 2, "W");
        }
      }

      // in front of the party: the few specks nearest to you
      function drawFront(ctx, t) {
        for (const p of parts) if (p.near) particle(ctx, p, t);
        // snow drifting over the foot of what dropped: grows in as the thing sinks, melts away after a while
        for (let i = rims.length - 1; i >= 0; i--) {
          const r = rims[i], age = state.t - r.t;
          if (age > 12) { rims.splice(i, 1); continue; }
          if (age < 0.3 || (age > 10 && Math.floor(age * 6) % 2)) continue;
          const y = env.FEET, lit = C("snow");
          for (let x = 0; x < r.w; x++) dot(ctx, r.x + x, y - 1, x < r.w / 2 ? "W" : lit);
          if (age >= 0.8) {
            for (let x = -1; x <= r.w; x++) dot(ctx, r.x + x, y, x < r.w / 2 ? lit : C("glint"));
            for (let x = 1; x < r.w - 1; x += 2) dot(ctx, r.x + x, y - 2, "W");
          } else {
            for (let x = 0; x < r.w; x++) dot(ctx, r.x + x, y, lit);
          }
        }
      }

      function clickMoon() {
        moonClicks++;
        env.sfx.twinkle();
        for (let k = 0; k < 6; k++) env.particles.push({ kind: "pix", layer: "sky", x: moon.x + 6, y: moon.y + 6, vx: rand(-30, 30), vy: rand(-30, 30), g: 0, drag: 2, life: 0.6, max: 0.6, color: env.pick(["W", "C", "S"]) });
        if (moonClicks < 3) { env.floatText(moonClicks === 1 ? "SHHH..." : "5 MORE MINUTES", moon.x + 6, moon.y + 14, "C"); return; }
        if (!moonCool) {
          moonCool = true;
          env.rebake(); // paints the aurora in
          env.floatText("SWEET DREAMS!", moon.x + 6, moon.y + 14, "C");
          env.burst(moon.x + 6, moon.y + 6, 30, { colors: ["W", "C", "S", "L"] });
        }
      }

      /* A tap at world (x, y). Returns true when the scenery used it. */
      function click(x, y) {
        if (!env.inBox(x, y, moon.x - 5, moon.y - 5, 22, 22)) return false;
        clickMoon();
        return true;
      }

      return { layout, bake, update, drawBack, drawMid, drawFront, click };
    },
  };
})(window.HB);
