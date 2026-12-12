/* ==========================================================================
   SCENERY PACK: beach-sunset
   A calm sunset beach: four wide sky bands, a shy sun on the horizon, a sea
   in three flat tones, a sailboat, far-off palms on little islets, two big
   palms framing the edges, and a mid-value sand that lets the characters
   pop. Gulls drift across the sky and waves lap the shore. The sun has a
   click gag: three taps and it sets in a green flash while a dolphin leaps;
   tap it again and it comes back.
   The `moods` table dresses the beach for each occasion (birthday bunting
   and confetti, a tropical Christmas with string lights and a sand snowman,
   an anniversary of heart clouds, petals and fireflies); the code reads it.
   A scenery may ADD palette keys, never redefine a base one (see packs.js).
   `create(env)` returns this scenery's runtime for one card; `env` is the
   engine's view of the world (sizes, helpers, and the effects it can fire).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* the sun, 12x12: eyes shut, blushing; the sea hides its lower rows */
  const SUN = [
    "....KKKK....",
    "..KKYYYYKK..",
    ".KYWWYYYYYK.",
    ".KYWYYYYYYK.",
    "KYYYYYYYYYOK",
    "KYKKYYYYKKOK",
    "KYYYYYYYYYOK",
    "KYpYYYYYYpOK",
    ".KYYYKKYYOK.",
    ".KYYYYYYOOK.",
    "..KKOOOOKK..",
    "....KKKK....",
  ];
  /* gull silhouette, 5x3: wings up, wings down */
  const GULL = [
    ["K...K", ".K.K.", "..K.."],
    ["..K..", ".KKK.", "K...K"],
  ];
  const BOAT = [
    "...K.....",
    "..KWK....",
    ".KWWWK...",
    "KWWWWWK..",
    "KKKKKKKKK",
    ".KRRRRRK.",
    "..KKKKK..",
  ];
  /* a far-off sand snowman in a Santa hat, 7x11 (hat R/W, sand H, coal K) */
  const SANDMAN = [
    "..RRR..",
    ".RRRRR.",
    ".WWWWW.",
    ".KHHHK.",
    ".HHHHH.",
    "..KHH..",
    ".KHHHK.",
    "HHHHHHH",
    "HHHHHHH",
    "HHHHHHH",
    ".HHHHH.",
  ];

  /* things the sand gives up when dug: a scallop shell, a starfish, a bottle cap, a crab (two frames) */
  const SHELL = [
    "..KKK..",
    ".KpWpK.",
    "KpWmWpK",
    "KmpWpmK",
    ".KKKKK.",
  ];
  const STARFISH = [
    "...K...",
    "..KOK..",
    "KKKOKKK",
    "KOOYOOK",
    ".KOOOK.",
    ".KOKOK.",
    ".KK.KK.",
  ];
  const CAP = [
    ".KKKK.",
    "KCWCBK",
    ".KKKK.",
  ];
  const CRAB = [
    [
      "KK.....KK",
      "KRKKKKKRK",
      ".KRYRYRK.",
      "..KRRRK..",
      ".K.K.K.K.",
    ],
    [
      "KK.....KK",
      "KRKKKKKRK",
      ".KRYRYRK.",
      "..KRRRK..",
      "K.K...K.K",
    ],
  ];

  /* the module's handle on the running card: material.dig(env, x) is called by the engine with no
     scenery context, so the runtime parks its seeded stream and crab list here */
  let LIVE = null;

  /* Palm tree. k = 1 is the 36x46 near palm (a leaning trunk and seven
     drooping fronds, plum outline, light from the top-left); k = 0.5 is the
     far-off one, outline-free, painted in a single haze colour. */
  function buildPalm(k, outline) {
    const W = Math.round(36 * k), H = Math.round(46 * k);
    const px = Array.from({ length: H }, () => Array(W).fill("."));
    const put = (x, y, ch) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < W && y >= 0 && y < H) px[y][x] = ch; };
    const TX = Math.round(21 * k), TY = Math.round(14 * k);
    for (let y = H - 1; y >= TY; y--) { // trunk, leaning right, ringed every third row
      const t = (H - 1 - y) / (H - 1 - TY);
      const cx = 12 * k + 9 * k * (t * 0.5 + t * t * 0.5), half = Math.max(0.5, (2 - t * 0.6) * k);
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) put(x, y, outline ? (y % 3 === 0 || x > cx + 0.4 ? "M" : "Z") : "Q");
    }
    // fronds: [angle in degrees (0 = right, -90 = up), length, droop]
    const fronds = [[-172, 15, 9], [-135, 13, 5], [-100, 11, 3], [-66, 13, 5], [-28, 15, 9], [12, 11, 10], [168, 11, 10]];
    const rk = Math.max(k, 0.7);
    for (const [deg, len, droop] of fronds) {
      const a = (deg * Math.PI) / 180;
      for (let t = 0; t <= 1; t += 0.02) {
        const x = TX + Math.cos(a) * len * k * t, y = TY + Math.sin(a) * len * k * t + droop * k * t * t, r = (1.5 * (1 - t) + 0.7) * rk;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= r * r) put(x + dx, y + dy, "Q");
      }
      if (!outline) continue;
      for (let t = 0; t <= 1; t += 0.02) {
        const x = TX + Math.cos(a) * len * t, y = TY + Math.sin(a) * len * t + droop * t * t, r = 1.5 * (1 - t) + 0.7;
        put(x, y - r, "J");
        put(x, y + r, "X");
        if (t > 0.3 && Math.round(t * 50) % 2 === 0) put(x, y + r + 1, "X"); // drooping leaflets
      }
    }
    if (outline) { put(TX - 1, TY + 2, "Z"); put(TX + 1, TY + 3, "Z"); put(TX, TY + 2, "M"); } // coconuts
    if (!outline) return { grid: px.map((r) => r.join("")), crown: [TX, TY] };
    const out = px.map((r) => r.slice());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (px[y][x] !== ".") continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (px[y + dy] || [])[x + dx] && px[y + dy][x + dx] !== ".")) out[y][x] = "K";
    }
    return { grid: out.map((r) => r.join("")), crown: [TX, TY] };
  }
  const NEAR = buildPalm(1, true), FAR = buildPalm(0.5, false);
  const PALM = NEAR.grid;

  /* Dolphin, rasterised at three angles (nose up, level, nose down) from a few
     ellipses, so each frame is shaded the same way. 22x22 with the body centred. */
  function buildDolphin(theta) {
    const S = 22, c = S / 2, cos = Math.cos(theta), sin = Math.sin(theta);
    const px = Array.from({ length: S }, () => Array(S).fill("."));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x + 0.5 - c, v = y + 0.5 - c;
      const lx = u * cos + v * sin, ly = -u * sin + v * cos; // the sprite's own frame: nose to the right
      const body = (lx / 7.2) ** 2 + (ly / 3.1) ** 2 <= 1;
      const beak = ((lx - 8.4) / 2.7) ** 2 + ((ly - 0.8) / 1.0) ** 2 <= 1;
      const tail = lx > -10.5 && lx < -5 && Math.abs(ly) <= 0.9 + (lx + 10.5) * 0.25;
      const fluke = ((lx + 10.8) / 1.9) ** 2 + ((Math.abs(ly) - 2.1) / 1.1) ** 2 <= 1;
      const dorsal = ly >= -5.6 && ly <= -2.2 && lx >= -2.6 - (ly + 2.2) * 0.9 && lx <= 0.6 - (ly + 2.2) * 0.2;
      const flipper = ((lx - 1.6) / 1.7) ** 2 + ((ly - 3.2) / 0.9) ** 2 <= 1;
      if (!(body || beak || tail || fluke || dorsal || flipper)) continue;
      let ch = ly < -1.4 ? "B" : ly > 1.3 ? "C" : "S";
      if (dorsal || fluke || flipper) ch = "B";
      if (Math.abs(lx - 4.6) < 0.7 && Math.abs(ly + 0.6) < 0.7) ch = "K"; // the eye
      px[y][x] = ch;
    }
    const out = px.map((r) => r.slice());
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (px[y][x] !== ".") continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (px[y + dy] || [])[x + dx] && px[y + dy][x + dx] !== ".")) out[y][x] = "K";
    }
    return out.map((r) => r.join(""));
  }
  const DOLPHIN = [buildDolphin(-0.75), buildDolphin(0), buildDolphin(0.75)];

  // ordered-dither matrix, used only to blend two tones across a 2 px seam
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

  const HORIZON = 62;                               // world y of the sea's far edge
  const shoreY = (x) => 89 + Math.round(1.5 * Math.sin(x * 0.05 + 1) + Math.sin(x * 0.13)); // where the sea meets the sand
  const LEAP_T = 1.6;                               // seconds a dolphin is in the air
  const NIGHT = "#262650";

  /* ---- colour helpers: every sky, sea and sand tone is a hex in the moods table ---- */
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => {
    const A = hex(a), B = hex(b);
    return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
  };

  /* Ambient motes by kind: slow, sparse, stepped. `n` is motes per 200 px of width.
     init(r) gives a mote its fixed look; step(m, dt) moves it; draw(dot, m, x, t) paints it. */
  const AMBIENT = {
    confetti: { // slow tumbling paper bits
      init: (r, m, cols) => ({ u: r(), y: r() * 90, vy: 5 + r() * 4, ph: r() * 6, c: cols[Math.floor(r() * cols.length)] }),
      step: (m, dt) => { m.y += m.vy * dt; m.ph += dt; if (m.y > 92) m.y = -3; },
      draw: (dot, m, x, t, still) => { const f = still ? 0 : Math.floor(m.ph * 2) % 2; dot(x + Math.round(Math.sin(m.ph) * 3), m.y, m.c); dot(x + Math.round(Math.sin(m.ph) * 3) + f, m.y + 1 - f, m.c); },
    },
    twinkle: { // stars that blink in turn
      init: (r, m, cols) => ({ u: r(), y: 4 + r() * 38, ph: r() * 6, c: cols[Math.floor(r() * cols.length)] }),
      step: (m, dt) => { m.ph += dt; },
      draw: (dot, m, x, t, still) => { if (!still && Math.floor(m.ph * 1.2) % 3 === 0) return; dot(x, m.y, m.c); if (m.ph % 2 < 1 || still) { dot(x - 1, m.y, m.c + "88" ); dot(x + 1, m.y, m.c + "88"); } },
    },
    petals: { // rose petals drifting down and sideways
      init: (r, m, cols) => ({ u: r(), y: r() * 90, vy: 4 + r() * 3, vx: -3 - r() * 3, ph: r() * 6, c: cols[Math.floor(r() * cols.length)] }),
      step: (m, dt, LW) => { m.y += m.vy * dt; m.u += (m.vx * dt) / LW; m.ph += dt; if (m.y > 94) m.y = -3; if (m.u < -0.02) m.u = 1.02; },
      draw: (dot, m, x, t, still) => { const w = still ? 0 : Math.round(Math.sin(m.ph * 1.5) * 2); dot(x + w, m.y, m.c); dot(x + w + 1, m.y, m.c); },
    },
    fireflies: { // a few warm blinks over the sea and the shore
      init: (r, m, cols) => ({ u: r(), y: 66 + r() * 28, ph: r() * 6, c: cols[0] }),
      step: (m, dt) => { m.ph += dt * 0.6; },
      draw: (dot, m, x, t, still) => { const lit = still || Math.floor(m.ph * 2) % 3 !== 0; if (!lit) return; const w = still ? 0 : Math.round(Math.sin(m.ph * 1.3) * 3), h = still ? 0 : Math.round(Math.cos(m.ph) * 2); dot(x + w, m.y + h, m.c); dot(x + w + 1, m.y + h, m.c + "66"); dot(x + w - 1, m.y + h, m.c + "66"); },
    },
  };

  /* One row of data per occasion; the code below only reads it.
       sky   four wide bands, top to bottom (sunrise-side band last, at the horizon)
       sea   three flat bands from the horizon to the shore
       sand  back = dune behind the party, dry = the play ground, wet = shoreline, front = shaded strip
       halo  [inner, outer] of the sun's ring; path = the shimmer on the water
       far   haze colour of the far-off islet palms
       decor "bunting" | "lights" | "fairy" strung between the palms (colours in `bulbs`)
       ambient [kind, colours, motes per 200 px]
       gulls, stars, hearts: counts; hat, sandman: Christmas extras */
  const MOODS = {
    birthday: {
      sky: ["#8fb2e6", "#b9c4ea", "#f0c4c0", "#f6c3a0"], sea: ["#8fc3d0", "#74aec4", "#5f9ab5"], horizon: "#fde2b8",
      sand: { back: "#e2bc90", dry: "#d0a574", wet: "#ac7f5c", front: "#c49a6c", speck: ["#bb8e60", "#dcb386"] },
      halo: ["#ffeaa0", "#ffc09a"], path: ["#ffeaa0", "#ffc09a"], far: "#5d6f9e",
      decor: "bunting", bulbs: ["#f4978e", "#ffeaa0", "#a5e3a9", "#8fa8f5", "#ffc4dd"],
      ambient: [["confetti", ["#f4978e", "#ffeaa0", "#a5e3a9", "#8fa8f5", "#ffc4dd"], 9]],
      gulls: 3, stars: 0, hearts: 0, hat: false, sandman: false,
    },
    christmas: {
      sky: ["#3b4783", "#66589b", "#b06592", "#e8957f"], sea: ["#a1799f", "#6b6aa0", "#4a5688"], horizon: "#ffc9a0",
      sand: { back: "#b38f74", dry: "#a07b66", wet: "#765850", front: "#906d58", speck: ["#8c6a58", "#b38f74"] },
      halo: ["#ffd89a", "#e8957f"], path: ["#ffd89a", "#f0a47f"], far: "#2f3766",
      decor: "lights", bulbs: ["#ff6b6b", "#7ae08f", "#ffe27a", "#8fd0ff"],
      ambient: [["twinkle", ["#fffaf2", "#dcfbff", "#ffe9a8"], 10]],
      gulls: 0, stars: 14, hearts: 0, hat: true, sandman: true,
    },
    anniversary: {
      sky: ["#6f5f9f", "#ad7ba4", "#e39a9c", "#f7c392"], sea: ["#cf93a2", "#9a7ba6", "#745f98"], horizon: "#ffd9a8",
      sand: { back: "#c9a088", dry: "#b3836a", wet: "#8a6355", front: "#a2745c", speck: ["#9a6c58", "#c79c82"] },
      halo: ["#ffe2a8", "#f3a897"], path: ["#ffe2a8", "#f3a897"], far: "#4b4378",
      decor: "fairy", bulbs: ["#fff2c0", "#ffd6e2"],
      ambient: [["petals", ["#ffb3cb", "#ff8fb1", "#ffd6e2"], 7], ["fireflies", ["#fff0a0"], 5]],
      gulls: 2, stars: 12, hearts: 3, hat: false, sandman: false,
    },
  };
  MOODS.default = { ...MOODS.birthday, decor: null, ambient: [] };

  HB.packs.sceneries["beach-sunset"] = {
    id: "beach-sunset",
    sprites: { sun: SUN, gull: GULL, boat: BOAT, palm: PALM, dolphin: DOLPHIN, sandman: SANDMAN },
    // additions only: V is the sky-top colour (set per mood), then palm wood/leaf, shadow and sand tones
    palette: { V: "#8fb2e6", J: "#8fcf9a", Q: "#4f9a80", X: "#2f6360", Z: "#a06c52", M: "#74493f", I: "#8c6048", H: "#e3bf92" },
    skyTop: "V",          // colour of the extra sky rows on tall screens (set from the mood in bake)
    label: "palm trees by a sunset sea", // for the stage's screen-reader label
    ground: "sand",       // what a tap on the floor lands on, for hints
    shadow: "I",          // the ground shadow under the character
    tapSpark: "W",        // the specks a tap on the ground kicks up
    hint: "Psst... the sun is about to set",
    moods: MOODS,

    /* MATERIAL: sand and a waterline. Prints stay until a wave washes them (the runtime calls
       env.ground.clearPrints); things that fall roll a little and settle; sound is a soft hiss; candle
       smoke drifts out to sea; a dig turns up a shell, a starfish, a bottle cap or a crab. */
    material: {
      id: "sand",
      prints: "wash",
      printColor: "I",
      printFadeS: 120,                 // backstop only: a wave normally gets there first
      fall: "roll",
      sound: { lowpass: 4200, gain: 0.9 },
      smoke: { kind: "drift", colors: ["g", "W"] },
      colors: ["H", "W", "Y"],
      dig(env, x) {
        const r = LIVE ? LIVE.rs() : 0.5;
        if (r < 0.3) return { sprite: SHELL, name: "SHELL", sound: [{ freq: 1250, dur: 0.05, type: "triangle", vol: 0.08 }, { freq: 1670, dur: 0.07, type: "triangle", vol: 0.07, at: 0.05 }] };
        if (r < 0.52) return { sprite: STARFISH, name: "STARFISH", sound: [{ freq: 880, dur: 0.06, type: "triangle", vol: 0.07, slide: 300 }] };
        if (r < 0.78) return { sprite: CRAB[0], name: "CRAB", sound: [{ freq: 1500, dur: 0.04, type: "square", vol: 0.04 }, { freq: 1500, dur: 0.04, type: "square", vol: 0.04, at: 0.07 }] };
        return { sprite: CAP, name: "BOTTLE CAP", sound: [{ freq: 2100, dur: 0.04, type: "square", vol: 0.04, slide: -900 }] };
      },
    },

    create(env) {
      const { draw, dot, rand, pick, seeded, REDUCED } = env;
      const mood = MOODS[env.occasion] || MOODS.default;
      let gulls = [], motes = [];
      const sun = { x: 0, y: HORIZON - 9 };
      let sunClicks = 0, sunSet = false, leapT0 = -Infinity, landed = true;

      /* ---- the waves: about every 8 s one runs up the play strip over a span of the beach, foam at its
         edge, and washes the footprints it covers (env.ground.clearPrints). Driven by the clock the draw
         calls pass in, so it also runs under REDUCED, where it shows as a still sheet for a couple of seconds. ---- */
      const rw = seeded(133);
      const crabs = [];
      LIVE = { rs: seeded(61), crabs };
      const WAVE_UP = 1.8, WAVE_HOLD = 0.7, WAVE_BACK = 2.2, WAVE_LEN = WAVE_UP + WAVE_HOLD + WAVE_BACK, WAVE_EVERY = 8;
      const wave = { t0: -1, next: 5, x0: 0, x1: 0, e: 0, washed: false };
      const waveEdge = (x) => { // how far into the span x sits, 0 at its ends to 1 across the middle half
        const a = (x - wave.x0) / (wave.x1 - wave.x0);
        return a < 0 || a > 1 ? 0 : Math.min(1, Math.min(a, 1 - a) * 4);
      };
      const waveY = (x, t) => { // the water's front edge at x
        const peak = env.FEET + 5, s = shoreY(x);
        return Math.round(s + (peak - s) * wave.e * waveEdge(x) + (REDUCED ? 0 : Math.sin(x * 0.35 + t * 3) * 0.8));
      };
      const inReach = (x) => wave.t0 >= 0 && wave.e > 0.8 && waveEdge(x) > 0.5 && waveY(x, env.state.t) >= env.FEET;
      function waveStep(t) {
        if (wave.t0 < 0) {
          if (t < wave.next) return;
          const room = env.table.x - 30, w = Math.round(room * (0.5 + rw() * 0.25)); // the water stops short of the table and the presents
          wave.x0 = Math.round(rw() * (room - w)); wave.x1 = wave.x0 + w;
          wave.t0 = t; wave.washed = false;
          env.sfx.play([{ noise: true, freq: 1300, dur: 1.5, vol: 0.035, q: 0.5 }]); // a soft hiss
        }
        const u = t - wave.t0;
        if (u >= WAVE_LEN) { wave.next = wave.t0 + WAVE_EVERY + (rw() - 0.5) * 2; wave.t0 = -1; wave.e = 0; return; }
        if (REDUCED) wave.e = u > 1.2 && u < 3.2 ? 1 : 0;
        else if (u < WAVE_UP) { const a = u / WAVE_UP; wave.e = 1 - (1 - a) * (1 - a); }
        else if (u < WAVE_UP + WAVE_HOLD) wave.e = 1;
        else { const b = (u - WAVE_UP - WAVE_HOLD) / WAVE_BACK; wave.e = Math.max(0, 1 - b * b); }
        if (!wave.washed && wave.e >= 0.9) { // the front has reached the footprints
          wave.washed = true;
          const w = wave.x1 - wave.x0;
          env.ground.clearPrints(wave.x0 + w * 0.25, wave.x1 - w * 0.25);
        }
      }
      function drawWave(ctx, t) {
        if (wave.t0 < 0 || wave.e < 0.04) return;
        const sea = mood.sea[1];
        ctx.save();
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = sunSet ? mix(sea, NIGHT, 0.4) : mix(sea, "#ffffff", 0.22);
        for (let x = Math.max(0, wave.x0); x <= Math.min(env.LW - 1, wave.x1); x++) {
          const top = shoreY(x) + 2, fy = waveY(x, t);
          if (fy > top) ctx.fillRect(x, top, 1, fy - top + 1);
        }
        ctx.restore();
        const roll = REDUCED ? 0 : Math.floor(t * 3);
        for (let x = Math.max(0, wave.x0); x <= Math.min(env.LW - 1, wave.x1); x++) {
          if (waveEdge(x) * wave.e < 0.05) continue;
          const fy = waveY(x, t);
          if ((x + roll) % 4 !== 0) dot(ctx, x, fy, "W");
          if ((x + roll) % 3 === 0) dot(ctx, x, fy - 1, "C");
        }
      }
      let splashT = -1;
      function footSplash(x, t) {
        if (t - splashT < 0.2) return;
        splashT = t;
        for (let k = 0; k < 6; k++) env.particles.push({ kind: "pix", x: x + rand(-3, 3), y: env.FEET + 1, vx: rand(-20, 20), vy: rand(-38, -14), g: 110, drag: 0.6, life: 0.45, max: 0.45, color: pick(["W", "C", "S"]) });
        env.sfx.play([{ noise: true, freq: 900, dur: 0.12, vol: 0.05, q: 0.6 }]);
      }
      // sandy footsteps, and splashes when a foot lands where the water reaches
      env.on("step", (e) => {
        env.sfx.play([{ noise: true, freq: 1900, dur: 0.035, vol: e.who === "partner" ? 0.015 : 0.025, q: 0.7 }]);
        if (inReach(e.x)) footSplash(e.x + e.facing * 3, env.state.t);
      });
      env.on("land", (e) => { if (inReach(e.x)) footSplash(e.x, env.state.t); });
      // a crab dug up scuttles off instead of lying there
      env.on("drop", (e) => {
        const it = e.item;
        if (!it || it.sprite !== CRAB[0] || typeof it.remove !== "function") return;
        it.remove();
        const toward = it.x < env.LW / 2 ? -1 : 1;
        crabs.push({ x: it.x, y: env.FEET + 1 - CRAB[0].length, dir: toward, t0: env.state.t });
      });
      function drawCrabs(ctx, t) {
        for (let i = crabs.length - 1; i >= 0; i--) {
          const c = crabs[i], u = t - c.t0;
          if (REDUCED ? u > 1.6 : (c.x + c.dir * 26 * Math.max(0, u - 0.7) < -10 || c.x + c.dir * 26 * Math.max(0, u - 0.7) > env.LW + 10)) { crabs.splice(i, 1); continue; }
          const run = !REDUCED && u > 0.7, x = c.x + (run ? c.dir * 26 * (u - 0.7) : 0);
          draw(ctx, CRAB[run ? Math.floor(t * 10) % 2 : 0], Math.round(x) - 4, c.y);
        }
      }

      /* The edge palms (base off-screen) and the far islet palms, with their crowns:
         the string of bunting or lights hangs between the crowns. */
      function palms() {
        const LW = env.LW;
        const far = [Math.round(LW * 0.2), Math.round(LW * 0.6)].map((x) => ({ x, y: HORIZON - FAR.grid.length + 1 }));
        const chain = [{ x: 5, y: 34 + NEAR.crown[1] }, ...far.map((p) => ({ x: p.x + FAR.crown[0], y: p.y + FAR.crown[1] })), { x: LW - 6, y: 34 + NEAR.crown[1] }];
        return { far, chain };
      }

      /* Called on every resize, after the engine has laid out its own parts.
         Keeps the gulls' places so nothing jumps when the window changes. */
      function layout() {
        const LW = env.LW, SKY = env.SKY;
        sun.x = Math.round(LW * 0.4);
        const r = seeded(9);
        const prev = gulls.map((g) => g.x);
        gulls = Array.from({ length: mood.gulls ? mood.gulls + Math.round(SKY / 60) : 0 }, (_, i) => ({
          x: r() * LW, y: 12 + Math.floor(r() * 30) - Math.floor(r() * SKY * 0.8), vx: (6 + r() * 4) * (i % 2 ? 1 : -1), ph: r() * 6,
        }));
        gulls.forEach((g, i) => { if (prev[i] != null) g.x = prev[i]; }); // no jump on resize
        const rm = seeded(21);
        motes = [];
        for (const [kind, cols, per] of mood.ambient) {
          const n = Math.max(2, Math.round((LW / 200) * per));
          for (let i = 0; i < n; i++) motes.push({ kind, ...AMBIENT[kind].init(rm, null, cols), cols });
        }
      }

      /* Paints the static background into `b`, an LW x LH 2d context. */
      function bake(b) {
        const { LW, LH, GROUND } = env;
        const r = seeded(42);
        const dim = (c) => (sunSet ? mix(c, NIGHT, 0.45) : c);
        const sky = mood.sky.map(dim), starts = [0, 18, 34, 48];
        env.P.V = sky[0]; // the extra rows on tall screens continue the top band
        // pick the tone for row y: wide flat bands, blended by a 2 px ordered seam at each edge
        const tone = (y, x, list, at) => {
          let i = at.length - 1;
          while (i > 0 && y < at[i]) i--;
          if (i > 0 && y - at[i] < 2) return BAYER[y & 3][x & 3] < (y - at[i] + 1) * 5.4 ? list[i] : list[i - 1];
          return list[i];
        };

        // sky
        for (let y = 0; y < HORIZON; y++) for (let x = 0; x < LW; x++) dot(b, x, y, tone(y, x, sky, starts));
        // a few long, low-contrast cloud streaks
        for (let i = 0; i < Math.max(3, Math.round(LW / 60)); i++) {
          const y = 14 + Math.floor(r() * 32), len = 14 + Math.floor(r() * 18), x0 = Math.floor(r() * LW) - 6;
          const base = tone(y, 0, sky, starts);
          const top = mix(base, "#ffffff", 0.22), under = mix(base, "#3a2a5a", 0.12);
          for (let k = 0; k < len; k++) dot(b, x0 + k, y, top);
          for (let k = 3; k < len - 4; k++) dot(b, x0 + k, y + 1, under);
        }
        // heart-shaped clouds (anniversary)
        const HEART = [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."];
        for (let i = 0; i < mood.hearts; i++) {
          const hx = Math.round(((i + 0.55) / mood.hearts) * LW + (i % 2 ? 10 : -6)), hy = 12 + ((i * 17) % 26);
          HEART.forEach((row, yy) => [...row].forEach((ch, xx) => {
            if (ch === "X") dot(b, hx + xx, hy + yy, yy === 0 || (yy === 1 && xx < 3) ? "#ffe2ea" : yy > 3 ? "#e9a0b8" : "#f7bccc");
          }));
        }
        // stars: a few for the mood, plenty once the sun has set
        const nStars = sunSet ? Math.round(LW / 8) : mood.stars;
        for (let i = 0; i < nStars; i++) dot(b, Math.floor(r() * LW), Math.floor(r() * 30), r() < 0.5 ? "W" : "C");

        // sea: three flat bands, peach-lit at the horizon
        const sea = mood.sea.map(dim), seaAt = [HORIZON, 69, 78];
        for (let x = 0; x < LW; x++) for (let y = HORIZON; y < shoreY(x); y++) dot(b, x, y, tone(y, x, sea, seaAt));
        for (let i = 0; i < LW / 5; i++) { // still ripples, barely lighter than the water
          const x = Math.floor(r() * LW), y = HORIZON + 3 + Math.floor(r() * 20);
          if (y < shoreY(x) - 2) { const c = mix(tone(y, x, sea, seaAt), "#ffffff", 0.16); dot(b, x, y, c); dot(b, x + 1, y, c); }
        }
        // the far islets with their small palms, then the sailboat
        const { far } = palms();
        const farC = dim(mood.far);
        for (const p of far) {
          for (let k = -5; k <= 8; k++) dot(b, p.x + 4 + k, HORIZON, farC);
          for (let k = -3; k <= 6; k++) dot(b, p.x + 4 + k, HORIZON - 1, farC);
          FAR.grid.forEach((row, yy) => [...row].forEach((ch, xx) => { if (ch !== ".") dot(b, p.x + xx, p.y + yy, farC); }));
        }
        const bx = Math.round(LW * 0.72), by = HORIZON - 6;
        draw(b, BOAT, bx, by);
        if (mood.hat) { // a Santa hat on the mast
          dot(b, bx + 2, by - 1, "#e04848"); dot(b, bx + 3, by - 1, "#e04848"); dot(b, bx + 3, by - 2, "#e04848"); dot(b, bx + 4, by - 3, "W");
        }
        for (let x = 0; x < LW; x++) if (!far.some((p) => x >= p.x - 1 && x <= p.x + 12)) dot(b, x, HORIZON, dim(mood.horizon)); // the horizon line

        // sand: wet near the water, a lighter dune behind, the mid-value play ground, a shaded strip in front
        const S = mood.sand;
        for (let x = 0; x < LW; x++) {
          const sy = shoreY(x);
          for (let y = sy; y < LH; y++) {
            let col;
            if (y < sy + 3) col = S.wet;
            else col = tone(y, x, [S.back, S.dry, S.front], [0, GROUND - 4, GROUND + 12]);
            dot(b, x, y, col);
          }
        }
        // sparse, low-contrast speckle, a few shells in the dune
        for (let i = 0; i < LW / 5; i++) {
          const x = Math.floor(r() * LW), y = shoreY(x) + 4 + Math.floor(r() * 26);
          if (y >= LH - 1) continue;
          const k = r();
          if (k < 0.45) { dot(b, x, y, S.speck[0]); dot(b, x + 1, y, S.speck[0]); }
          else if (k < 0.85) dot(b, x, y, S.speck[1]);
          else if (y < GROUND - 3) { dot(b, x, y, "p"); dot(b, x + 1, y, "m"); } // a shell, in the dune only
        }
        // a sand snowman far back on the dune, between the tree and the table
        if (mood.sandman) draw(b, SANDMAN, Math.round(LW * 0.56), shoreY(Math.round(LW * 0.56)) + 3);
        // the two big palms frame the edges; their bases are off-screen, their crowns above the party
        draw(b, PALM, -16, 34);
        draw(b, PALM, LW - 20, 34, { flip: true });
      }

      /* Drift. Only called when the player has not asked for reduced motion. */
      function update(dt) {
        const LW = env.LW;
        for (const g of gulls) {
          g.ph += dt;
          g.x += g.vx * dt;
          if (g.x < -6) g.x = LW + 4;
          if (g.x > LW + 6) g.x = -4;
        }
        for (const m of motes) AMBIENT[m.kind].step(m, dt, LW);
      }

      // bunting, string lights or fairy lights, strung between the palm crowns
      function drawDecor(ctx, t) {
        if (!mood.decor) return;
        const { chain } = palms();
        const beat = REDUCED ? 0 : Math.floor(t * 1.5);
        const wire = mood.decor === "fairy" ? "#8a6a7a" : "#3b2f55";
        chain.slice(1).forEach((b2, s) => {
          const a = chain[s], len = b2.x - a.x, sag = Math.round(len * 0.06) + 2;
          for (let x = 0; x <= len; x++) {
            const u = x / len, y = Math.round(a.y + (b2.y - a.y) * u + sag * 4 * u * (1 - u));
            dot(ctx, a.x + x, y, wire);
            const i = Math.floor(x / 7);
            if (x % 7 !== 3) continue;
            const col = mood.bulbs[(i + s) % mood.bulbs.length];
            if (mood.decor === "bunting") { dot(ctx, a.x + x - 1, y + 1, col); dot(ctx, a.x + x, y + 1, col); dot(ctx, a.x + x + 1, y + 1, col); dot(ctx, a.x + x - 1, y + 2, col); dot(ctx, a.x + x, y + 2, col); dot(ctx, a.x + x + 1, y + 2, col); dot(ctx, a.x + x, y + 3, col); }
            else {
              const on = REDUCED || (beat + i + s) % 3 !== 0;
              const c = on ? col : mix(col, "#3b2f55", 0.6);
              const big = mood.decor === "lights"; // string lights are 2x2 with a soft glow, fairy lights are single dots
              if (on) for (const [gx, gy] of big ? [[-1, 1], [-1, 2], [2, 1], [2, 2], [0, 3], [1, 3], [0, 0], [1, 0]] : [[-1, 1], [1, 1]]) dot(ctx, a.x + x + gx, y + gy, col + "44");
              for (const [gx, gy] of big ? [[0, 1], [1, 1], [0, 2], [1, 2]] : [[0, 1]]) dot(ctx, a.x + x + gx, y + gy, c);
            }
          }
        });
      }

      // behind everything: the lights, the sun on the horizon, its halo and its path on the water, ambient motes, the gulls, the leaping dolphin
      function drawBack(ctx, t) {
        drawDecor(ctx, t);
        const sx = sun.x + 6, sy = sun.y + 6;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, -env.SKY, env.LW, HORIZON + env.SKY);
        ctx.clip(); // the sea hides everything below the horizon
        for (let y = -14; y <= 14; y++) for (let x = -14; x <= 14; x++) {
          const d = Math.hypot(x + 0.5, y + 0.5);
          if (d > 7 && d < 13 && (x + y) % 2 === 0) dot(ctx, sx + x - 0.5, sy + y - 0.5, sunSet ? mix(mood.halo[1], NIGHT, 0.4) : d < 10 ? mood.halo[0] : mood.halo[1]);
        }
        if (!sunSet) {
          const spin = REDUCED ? 0 : t * 0.2;
          for (let k = 0; k < 8; k++) {
            const a = spin + (k * Math.PI) / 4;
            for (let r = 8; r < 11; r++) dot(ctx, sx - 0.5 + Math.cos(a) * r, sy - 0.5 + Math.sin(a) * r, r === 8 ? mood.halo[0] : mood.halo[1]);
          }
          draw(ctx, SUN, sun.x, sun.y);
        }
        ctx.restore();

        // its path on the water: short dashes that widen toward you and shimmer slowly
        const beat = REDUCED ? 0 : Math.floor(t * 1.5);
        for (let y = HORIZON + 2; y < 86; y += 2) {
          const half = 2 + Math.round((y - HORIZON) * 0.4);
          for (let k = -half; k <= half; k++) {
            if ((k * 7 + y * 13 + beat * (y % 3 + 1)) % 6 !== 0) continue;
            dot(ctx, sx + k, y, sunSet ? mix(mood.path[1], NIGHT, 0.35) : Math.abs(k) < half / 2 ? mood.path[0] : mood.path[1]);
          }
        }

        // ambient motes: a few, slow, with every mote in front of the sky but behind the party
        for (const m of motes) AMBIENT[m.kind].draw((x, y, c) => dot(ctx, x, y, c), m, Math.round(m.u * env.LW), t, REDUCED);

        for (const g of gulls) {
          const frame = REDUCED ? 0 : Math.floor(g.ph * 2.5) % 2;
          draw(ctx, GULL[frame], g.x, g.y + (REDUCED ? 0 : Math.round(Math.sin(g.ph * 1.1) * 2)), { flip: g.vx < 0 });
        }

        // the dolphin: an arc out of the sea and back in, hidden below the water line
        const u = (t - leapT0) / LEAP_T;
        if (u >= 1 && !landed) { landed = true; splash(sun.x + 60, 76); env.floatText("SPLASH!", sun.x + 52, 66, "C"); }
        if (u >= 0 && u <= 1) {
          const lx = sun.x + 22 + u * 38, ly = 76 - 26 * 4 * u * (1 - u);
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, -env.SKY, env.LW, 78 + env.SKY);
          ctx.clip();
          draw(ctx, DOLPHIN[u < 0.34 ? 0 : u < 0.66 ? 1 : 2], lx - 11, ly - 11);
          ctx.restore();
        }
      }
      // the waves: foam creeps up the sand and slips back, a little differently every second
      function drawMid(ctx, t) {
        waveStep(t);
        const tt = REDUCED ? 0 : t;
        for (let x = 0; x < env.LW; x++) {
          const w = Math.sin(x * 0.09 + tt * 1.2), y = shoreY(x) + Math.round(w * 1.3);
          if ((x + Math.floor(tt * 3)) % 7 < 5) dot(ctx, x, y, "W");
          if (w > 0.4) dot(ctx, x, y - 1, "C");
        }
        drawCrabs(ctx, t);
      }

      function splash(x, y) {
        for (let k = 0; k < 10; k++) env.particles.push({ kind: "pix", layer: "sky", x, y, vx: rand(-22, 22), vy: rand(-40, -10), g: 90, drag: 0.5, life: 0.6, max: 0.6, color: pick(["W", "C", "S"]) });
      }

      function clickSun() {
        sunClicks++;
        env.sfx.twinkle();
        for (let k = 0; k < 6; k++) env.particles.push({ kind: "pix", layer: "sky", x: sun.x + 6, y: sun.y + 6, vx: rand(-30, 30), vy: rand(-30, 30), g: 0, drag: 2, life: 0.6, max: 0.6, color: pick(["W", "Y", "O"]) });
        if (sunSet) { // an encore: the sun comes back up
          sunSet = false; sunClicks = 0;
          env.rebake();
          env.floatText("ENCORE!", sun.x + 6, sun.y - 6, "Y");
          return;
        }
        if (sunClicks < 3) { env.floatText(sunClicks === 1 ? "AHH, SUNSET" : "STAY A BIT!", sun.x + 6, sun.y - 6, "Y"); return; }
        sunSet = true;
        env.rebake(); // dims the sky, brings out the stars
        leapT0 = env.state.t; landed = false;
        env.floatText("GREEN FLASH!", sun.x + 6, sun.y - 6, "L");
        env.burst(sun.x + 6, HORIZON - 2, 28, { colors: ["L", "G", "W", "Y"] });
        splash(sun.x + 22, 76);
      }

      /* A tap at world (x, y). Returns true when the scenery used it. */
      function click(x, y) {
        if (!env.inBox(x, y, sun.x - 3, sun.y - 3, 18, 18)) return false;
        clickSun();
        return true;
      }

      return { layout, bake, update, drawBack, drawMid, drawFront: drawWave, click };
    },
  };
})(window.HB);
