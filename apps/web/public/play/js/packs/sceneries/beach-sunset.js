/* ==========================================================================
   SCENERY PACK: beach-sunset
   A calm sunset beach: four wide sky bands, a gold sun on the horizon, a sea
   in three flat tones, a sailboat, far-off palms on little islets, two big
   palms framing the edges, and a mid-value sand that lets the characters
   pop. Gulls drift across the sky and waves lap the shore. The sun has a
   click gag: three taps and it sets in a green flash while a dolphin leaps;
   tap it again and it comes back.
   The `moods` table dresses the beach for each occasion (birthday bunting
   and confetti, a tropical Christmas with string lights and a decorated sailboat,
   an anniversary of heart clouds, petals and fireflies); the code reads it.
   Above the party the sky is never empty: twinkling stars, drifting cloud bands, a pair of
   white gulls and a kite tied to the right palm, with cloud colours and a kite per occasion.
   A scenery may ADD palette keys, never redefine a base one (see packs.js).
   `create(env)` returns this scenery's runtime for one card; `env` is the
   engine's view of the world (sizes, helpers, and the effects it can fire).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  // a starfish for the reward print
  const SAND_STAR = [
    "....KKK....",
    "....KOK....",
    "...KOYOK...",
    "KKKKOYOKKKK",
    "KOYYYOYYYOK",
    ".KOOYYYOOK.",
    "..KOYOYOK..",
    ".KOYOKOYOK.",
    ".KOOKKKOOK.",
    ".KKK...KKK.",
  ];
  // and a shell
  const SCALLOP = [
    "...KKKKK...",
    ".KKpWpWpKK.",
    "KpWpWpWpWpK",
    "KpWpWpWpWpK",
    "KppWpWpWppK",
    ".KpWpWpWpK.",
    "..KpWpWpK..",
    "...KpppK...",
    "..KmmKmmK..",
    "..KKKKKKK..",
  ];

  // Flat bands of light break into the first ripples at the waterline.
  const SUN = [
    "........WWWWWWWW........",
    "......WWWWWWWWWWWW......",
    ".....WWWWWWWWWWWWWW.....",
    "....WWWWWWWWWWWWWWWW....",
    "...WYYYYYYYYYYYYYYYYW...",
    "..YYYYYYYYYYYYYYYYYYYY..",
    "..YYYYYYYYYYYYYYYYYYYY..",
    ".YYYYYYYYYYYYYYYYYYYYYY.",
    ".YYYYYYYYYYYYYYYYYYYYYY.",
    ".OOOOOOOOOOOOOOOOOOOOOO.",
    "YYYYYYYYYYYYYYYYYYYYYYYY",
    "YYYYYYYYYYYYYYYYYYYYYYYY",
    "..OOOOOOOOOOOOOOOOOOOO..",
    "YYYYYYYYYYYYYYYYYYYYYYYY",
    "...YYYYYY.YYYYYYYYYYY...",
  ];
  /* gull silhouette, 5x3: wings up, wings down */
  const GULL = [
    ["K...K", ".K.K.", "..K.."],
    ["..K..", ".KKK.", "K...K"],
  ];
  /* the sky pair, 5x3: two white gulls that fly together (the lone K gulls above stay silhouettes) */
  const GULL_PAIR = [["W...W", ".W.W.", "..W.."], ["..W..", ".WWW.", "W...W"]];
  /* kites, tied to the right palm. Each is drawn from its top-left; the string leaves the bottom
     point and the tail hangs from it. */
  const KITES = {
    heart: [ // gold, for the anniversary
      ".KKK.KKK.",
      "KYWYKYYYK",
      "KYWYYYYOK",
      "KYYYYYOOK",
      ".KYYYOOK.",
      "..KYOOK..",
      "...KOK...",
      "....K....",
    ],
    diamond: [ // a party kite in four party colours, crossed by white spars
      "....K....",
      "...KWK...",
      "..KRWYK..",
      ".KRRWYYK.",
      "KRRRWYYYK",
      "KWWWWWWWK",
      "KSSSWGGGK",
      ".KSSWGGK.",
      "..KSWGK..",
      "...KWK...",
      "....K....",
    ],
    star: [ // a gold star for Christmas
      ".....K.....",
      "....KYK....",
      "....KYK....",
      "KKKKKWYKKKK",
      ".KYYYYYYOK.",
      "..KYYYYOK..",
      "...KYYOK...",
      "..KYYOOYK..",
      "..KYOK.OK..",
      "..KK...KK..",
    ],
  };
  const BOAT = [
    "...K.....",
    "..KWK....",
    ".KWWWK...",
    "KWWWWWK..",
    "KKKKKKKKK",
    ".KRRRRRK.",
    "..KKKKK..",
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
    const W = Math.round(36 * k), H = outline ? 94 : Math.round(46 * k);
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
  const TAU = Math.PI * 2;
  const AMBIENT = {
    confetti: { falls: true, // slow tumbling paper bits
      init: (r, m, cols) => ({ u: r(), y: r() * 90, vy: 5 + r() * 4, ph: r() * 6, c: cols[Math.floor(r() * cols.length)] }),
      step: (m, dt) => { m.y += m.vy * dt; m.ph += dt; if (m.y > 92) m.y = -3; },
      draw: (dot, m, x, t, still, beat) => { const f = still ? 0 : Math.floor(beat(2, 2, m.ph)) % 2, w = Math.round(Math.sin(beat(1, TAU, m.ph)) * 3); dot(x + w, m.y, m.c); dot(x + w + f, m.y + 1 - f, m.c); },
    },
    twinkle: { // stars that blink in turn
      init: (r, m, cols) => ({ u: r(), y: 4 + r() * 38, ph: r() * 6, c: cols[Math.floor(r() * cols.length)] }),
      step: (m, dt) => { m.ph += dt; },
      draw: (dot, m, x, t, still, beat) => { if (!still && Math.floor(beat(1.2, 3, m.ph)) % 3 === 0) return; dot(x, m.y, m.c); if (beat(1, 2, m.ph) % 2 < 1 || still) { dot(x - 1, m.y, m.c + "88" ); dot(x + 1, m.y, m.c + "88"); } },
    },
    petals: { falls: true, // rose petals drifting down and sideways
      init: (r, m, cols) => ({ u: r(), y: r() * 90, vy: 4 + r() * 3, vx: -3 - r() * 3, ph: r() * 6, c: cols[Math.floor(r() * cols.length)] }),
      step: (m, dt, LW) => { m.y += m.vy * dt; m.u += (m.vx * dt) / LW; m.ph += dt; if (m.y > 94) m.y = -3; if (m.u < -0.02) m.u = 1.02; },
      draw: (dot, m, x, t, still, beat) => { const w = still ? 0 : Math.round(Math.sin(beat(1.5, TAU, m.ph)) * 2); dot(x + w, m.y, m.c); dot(x + w + 1, m.y, m.c); },
    },
    fireflies: { // a few warm blinks over the sea and the shore
      init: (r, m, cols) => ({ u: r(), y: 66 + r() * 28, ph: r() * 6, c: cols[0] }),
      step: (m, dt) => { m.ph += dt * 0.6; },
      draw: (dot, m, x, t, still, beat) => { const lit = still || Math.floor(beat(2, 3, m.ph)) % 3 !== 0; if (!lit) return; const w = still ? 0 : Math.round(Math.sin(beat(1.3, TAU, m.ph)) * 3), h = still ? 0 : Math.round(Math.cos(beat(1, TAU, m.ph)) * 2); dot(x + w, m.y + h, m.c); dot(x + w + 1, m.y + h, m.c + "66"); dot(x + w - 1, m.y + h, m.c + "66"); },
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
       gulls, stars, hearts: counts; hat: Christmas sailboat
       life  the sky above the party, drawn live for every occasion (see skyLife): `stars` scales the
             twinkling field, `clouds` is [dusky top, body, lit underside, glint] and `kite` the sprite
             and tail colours of the kite tied to the right palm. Colours are palette keys. */
  const MOODS = {
    birthday: {
      sky: ["#4958c8", "#ad65ce", "#ff776f", "#ffad55"], sea: ["#4259aa", "#286fba", "#22acc1"], horizon: "#ffdc72",
      sand: { back: "#ffdc87", dry: "#ffba68", wet: "#cf7165", front: "#f39556", speck: ["#cd7055", "#ffe9a4"] },
      halo: ["#ffeaa0", "#ffc09a"], path: ["#fff0b8", "#ffcfa8"], far: "#473571",
      decor: "bunting", bulbs: ["#ff5259", "#ffeaa0", "#52f493", "#47d2ff", "#ff9cc9"],
      ambient: [["confetti", ["#ff5259", "#ffeaa0", "#52f493", "#47d2ff", "#ff9cc9"], 9]],
      gulls: 1, stars: 0, hearts: 0, hat: false,
      life: { stars: 1, clouds: ["R", "Y", "O", "W"], kite: { sprite: KITES.diamond, tail: ["R", "Y", "S", "G", "p", "Y"] } },
    },
    christmas: {
      sky: ["#263779", "#7346a8", "#ed586c", "#ff9655"], sea: ["#4a4197", "#2468a0", "#1a9d9e"], horizon: "#ffe2c2",
      sand: { back: "#ffdd91", dry: "#ffc577", wet: "#c76e56", front: "#eb9866", speck: ["#cc7e47", "#ffdd91"] },
      halo: ["#ffe2a8", "#f0a48a"], path: ["#ffe2a8", "#f5b293"], far: "#402d67",
      decor: "lights", bulbs: ["#ff6b6b", "#7ae08f", "#ffe27a", "#8fd0ff"],
      ambient: [["twinkle", ["#fffaf2", "#fff0c4"], 8]],
      gulls: 0, stars: 0, hearts: 0, hat: true,
      life: { stars: 1, clouds: ["g", "W", "Y", "C"], kite: { sprite: KITES.star, tail: ["R", "W", "G", "R", "W", "G"] } },
    },
    anniversary: {
      sky: ["#472775", "#a14395", "#f76988", "#ffa06f"], sea: ["#74449b", "#5350a2", "#4c87bf"], horizon: "#ffe6c6",
      sand: { back: "#ffcf91", dry: "#ffb97f", wet: "#ba6073", front: "#e98768", speck: ["#cd755e", "#ffcf91"] },
      halo: ["#ffe6b0", "#f6b0a0"], path: ["#ffe6b0", "#f6b0a0"], far: "#512657",
      decor: "fairy", bulbs: ["#fff2c0", "#ffd6e2"],
      ambient: [["petals", ["#f6b4ca", "#f29ab8", "#ffd6e2"], 7], ["fireflies", ["#fff0a0"], 5]],
      gulls: 2, stars: 12, hearts: 3, hat: false,
      life: { stars: 1, clouds: ["m", "p", "Y", "W"], kite: { sprite: KITES.heart, tail: ["p", "W", "Y", "p", "W", "Y"] } },
    },
    valentines: {
      sky: ["#1c2a78","#6048b0","#ff7468","#ffc862"], sea: ["#26449c","#1f74b4","#1caab0"], horizon: "#ffe690",
      sand: { back: "#ffe2a0", dry: "#ffcf88", wet: "#c78a68", front: "#eda768", speck: ["#d08a5a", "#fff0c4"] },
      halo: ["#ffe9a0", "#ffc48a"], path: ["#fff0b8", "#ffd09a"], far: "#2c2f74",
      decor: "fairy", bulbs: ["#ff4b5c", "#fff6ea", "#ff9cc9", "#fff6ea"],
      ambient: [["petals", ["#ff4b5c", "#ffd6e2", "#ff9cc9"], 9]],
      gulls: 2, stars: 4, hearts: 4, hat: false,
      life: { stars: 1, clouds: ["m", "p", "Y", "W"], kite: { sprite: KITES.heart, tail: ["R", "W", "p", "R", "W", "p"] } },
    },
  };
  MOODS.default = { ...MOODS.birthday, decor: null, ambient: [] };

  /* ---- THE SKY ABOVE THE PARTY: the dark upper band is never left empty. A field of twinkling stars,
     drifting cloud bands, a pair of white gulls and a kite tied to the right palm, all drawn live,
     well clear of the sun and over the strip the biplane and the lanterns use. What changes per
     occasion is data (mood.life); the counts scale with how much sky there is, so a phone's tall sky
     gets a field and a desktop's short one a few. Decoration only: it never takes a tap. ---- */
  function skyLife(env, life) {
    const { REDUCED, draw, dot } = env;
    const rnd = env.seeded(1407);
    // a fixed pool of stars, shown by how much sky there is: [across 0-1, down 0-1, twinkle phase]
    const stars = Array.from({ length: 64 }, () => [rnd(), rnd(), rnd() * 6]);
    // cloud bands: [start across, row 0-1 of the sky above the sunset, length, drift per second]
    const bands = [[0.12, 0.2, 30, 1.6], [0.62, 0.45, 38, 1.1], [0.38, 0.72, 26, 1.9], [0.86, 0.1, 22, 1.3], [0.05, 0.9, 34, 0.9]];
    const [cTop, cBody, cUnder, cGlint] = life.clouds;
    const { sprite: kite, tail } = life.kite;
    const kiteW = kite[0].length, kiteH = kite.length;
    const top = () => -env.SKY + 2, span = () => env.SKY + 18; // the dark upper band: from the first row to the sunset

    // `dimmed` once the sun has set: the clouds have no light left to catch
    return function draw_(ctx, t, dimmed) {
      const LW = env.LW, SKY = env.SKY, clock = REDUCED ? 0 : t;
      // stars: a few on a desktop card, a field on a phone's tall sky
      const n = Math.min(stars.length, Math.round(((LW * span()) / 420) * life.stars));
      for (let i = 0; i < n; i++) {
        const [u, v, ph] = stars[i], x = Math.round(u * (LW - 2)) + 1, y = Math.round(top() + v * span());
        const beat = REDUCED ? 0 : (env.beat(0.8, 6, clock) + ph) % 6;
        dot(ctx, x, y, i % 5 === 0 ? "Y" : i % 3 === 0 ? "C" : "W");
        if (beat < 0.5 && i % 2 === 0) { dot(ctx, x - 1, y, "W"); dot(ctx, x + 1, y, "W"); dot(ctx, x, y - 1, "W"); dot(ctx, x, y + 1, "W"); }
      }
      // cloud bands: a dusky top, a body and an underside lit from the sunset
      const count = Math.min(bands.length, 2 + Math.round(SKY / 28));
      ctx.save();
      if (dimmed) ctx.globalAlpha = 0.4;
      for (let i = 0; i < count; i++) {
        const [u, v, len, speed] = bands[i], y = Math.round(top() + 6 + v * (span() - 14));
        const x = Math.round((((u * LW + clock * speed) % (LW + len * 2)) + (LW + len * 2)) % (LW + len * 2)) - len;
        for (let k = 3; k < len - 3; k++) dot(ctx, x + k, y - 1, cTop);
        for (let k = 0; k < len; k++) dot(ctx, x + k, y, cBody);
        for (let k = 2; k < len - 5; k++) dot(ctx, x + k, y + 1, k % 7 === 0 ? cGlint : cUnder);
      }
      ctx.restore();
      // two gulls, flying as a pair, one a little behind and below the other
      const pairX = (((clock * 7) % (LW + 60)) + (LW + 60)) % (LW + 60) - 30, bob = REDUCED ? 0 : Math.round(Math.sin(env.beat(0.9, env.TAU, clock)) * 2);
      const gy = Math.round(top() + 12 + span() * 0.28) + bob;
      const flap = (k) => (REDUCED ? 0 : Math.floor(clock * 2.6 + k * 0.5) % 2);
      draw(ctx, GULL_PAIR[flap(0)], Math.round(pairX), gy);
      draw(ctx, GULL_PAIR[flap(1)], Math.round(pairX) - 7, gy + 3);
      // the kite, tied to the right palm and swaying on its string
      const sway = REDUCED ? 0 : Math.round(Math.sin(env.beat(0.7, env.TAU, clock)) * 2);
      const kx = Math.round(LW * 0.78) + sway, ky = Math.round(top() + 4 + span() * 0.1);
      const px = LW - 13, py = 22, kbx = kx + (kiteW >> 1), kby = ky + kiteH;
      const steps = Math.max(Math.abs(px - kbx), Math.abs(py - kby));
      for (let i = 2; i <= steps; i++) if (i % 2 === 0) dot(ctx, kbx + ((px - kbx) * i) / steps, kby + ((py - kby) * i) / steps, "W");
      draw(ctx, kite, kx, ky);
      for (let i = 0; i < tail.length; i++) {
        const wob = REDUCED ? 0 : Math.round(Math.sin(env.beat(3, env.TAU, clock) - i * 0.9) * 1.3);
        dot(ctx, kbx - 1 - Math.floor(i / 2) + wob, kby + i * 2, "K");
        dot(ctx, kbx - 1 - Math.floor(i / 2) + wob, kby + 1 + i * 2, tail[i]);
      }
    };
  }

  HB.packs.sceneries["beach-sunset"] = {
    id: "beach-sunset",
    sprites: { sun: SUN, gull: GULL, boat: BOAT, palm: PALM, dolphin: DOLPHIN },
    // stickers on the corners of the reward print (js/print.js)
    print: { stickers: [{ sprite: SAND_STAR }, { sprite: SCALLOP }] },
    // additions only: V is the sky-top colour (set per mood), then palm wood/leaf, shadow and sand tones
    palette: { V: "#4958c8", J: "#6dda79", Q: "#218775", X: "#15465a", Z: "#a06c52", M: "#74493f", I: "#9d5152", H: "#e3bf92" },
    get lockColors() {
      const { sky, sand } = MOODS[HB.spec.occasion] || MOODS.default;
      return [sky[0], sky[1], sky[2], sand.dry];
    },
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
      const drawSky = skyLife(env, mood.life);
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
        return Math.round(s + (peak - s) * wave.e * waveEdge(x) + (REDUCED ? 0 : Math.sin(x * 0.35 + env.beat(3, env.TAU, t)) * 0.8));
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
        const roll = REDUCED ? 0 : Math.floor(env.beat(3, 12, t));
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
          draw(ctx, CRAB[run ? Math.floor(env.beat(10, 2, t)) % 2 : 0], Math.round(x) - 4, c.y);
        }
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
        // Long bands of backlit clouds above the islands.
        for (const [u, y, width] of [[0.15, 41, 34], [0.79, 44, 45], [0.57, 23, 18], [0.29, 21, 16]]) {
          const cx = Math.round(u * LW);
          for (let x = -width; x <= width; x++) {
            const h = Math.round((1 - Math.abs(x / width)) * (4 + 2 * Math.sin(0.32 * x) + Math.cos(x * 0.75)));
            for (let k = 0; k < h; k++) dot(b, cx + x, y - k, sky[k === 0 ? (y > 30 ? 3 : 2) : (y > 30 ? 1 : 0)]);
          }
        }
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
        const far = [0.2, 0.66].map((u) => ({ x: Math.round(LW * u), y: HORIZON - FAR.grid.length + 1 }));
        const farC = dim(mood.far);
        for (const p of far) {
          for (let k = -5; k <= 8; k++) dot(b, p.x + 4 + k, HORIZON, farC);
          for (let k = -3; k <= 6; k++) dot(b, p.x + 4 + k, HORIZON - 1, farC);
          FAR.grid.forEach((row, yy) => [...row].forEach((ch, xx) => { if (ch !== ".") dot(b, p.x + xx, p.y + yy, farC); }));
        }
        const bx = Math.round(LW * 0.8), by = HORIZON - 6;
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
        // the two big palms frame the edges; their bases are off-screen, their crowns above the party
        draw(b, PALM, -16, 9);
        draw(b, PALM, LW - 20, 9, { flip: true });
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
        if (!mood.decor || HB.pack.moment?.ownsLights) return;
        const len = env.LW - 11, sag = Math.round(len * 0.06) + 2;
        const beat = REDUCED ? 0 : Math.floor(env.beat(1.5, 3, t));
        const wire = mood.decor === "fairy" ? "#8a6a7a" : "#3b2f55";
        for (let x = 0; x <= len; x++) {
          const u = x / len, y = Math.round(23 + sag * 4 * u * (1 - u));
          dot(ctx, 5 + x, y, wire);
          const i = Math.floor(x / 7);
          if (x % 7 !== 3) continue;
          const col = mood.bulbs[i % mood.bulbs.length];
          if (mood.decor === "bunting") { dot(ctx, 5 + x - 1, y + 1, col); dot(ctx, 5 + x, y + 1, col); dot(ctx, 5 + x + 1, y + 1, col); dot(ctx, 5 + x - 1, y + 2, col); dot(ctx, 5 + x, y + 2, col); dot(ctx, 5 + x + 1, y + 2, col); dot(ctx, 5 + x, y + 3, col); }
          else {
            const on = REDUCED || (beat + i) % 3 !== 0;
            const c = on ? col : mix(col, "#3b2f55", 0.6);
            const big = mood.decor === "lights"; // string lights are 2x2 with a soft glow, fairy lights are single dots
            if (on) for (const [gx, gy] of big ? [[-1, 1], [-1, 2], [2, 1], [2, 2], [0, 3], [1, 3], [0, 0], [1, 0]] : [[-1, 1], [1, 1]]) dot(ctx, 5 + x + gx, y + gy, col + "44");
            for (const [gx, gy] of big ? [[0, 1], [1, 1], [0, 2], [1, 2]] : [[0, 1]]) dot(ctx, 5 + x + gx, y + gy, c);
          }
        }
      }

      // behind everything: the lights, the sun on the horizon, its halo and its path on the water, ambient motes, the gulls, the leaping dolphin
      function drawBack(ctx, t) {
        drawDecor(ctx, t);
        const sx = sun.x + 6, sy = sun.y + 6;
        if (!sunSet) {
          for (let y = -17; y < 3; y++) for (let x = -17; x < 17; x++) {
            const d = Math.hypot(x + 0.5, y + 0.5);
            if (d < 16 && (x + y) % 2 === 0) dot(ctx, sx + x, sy + y, mood.halo[d < 14 ? 0 : 1]);
          }
          draw(ctx, SUN, sx - 12, HORIZON - SUN.length);
        }

        // its path on the water: short dashes that widen toward you and shimmer slowly
        const beat = REDUCED ? 0 : Math.floor(env.beat(1.5, 9, t));
        for (let y = HORIZON + 1; y < 86; y += 2) {
          const half = 7 + Math.round((y - HORIZON) * 0.42);
          for (let k = -half; k <= half; k++) {
            if (Math.abs((k + y * 13 + beat * (y % 3 + 1)) % 9) > (y < 73 ? 4 : 2)) continue;
            dot(ctx, sx + k, y, sunSet ? mix(mood.path[1], NIGHT, 0.35) : Math.abs(k) < half / 2 ? mood.path[0] : mood.path[1]);
          }
        }

        // ambient motes: a few, slow, with every mote in front of the sky but behind the party
        for (const m of motes) AMBIENT[m.kind].draw((x, y, c) => dot(ctx, x, y, c), m, Math.round(m.u * env.LW), t, REDUCED, env.beat);

        for (const g of gulls) {
          const frame = REDUCED ? 0 : Math.floor(env.beat(2.5, 2, g.ph)) % 2;
          draw(ctx, GULL[frame], g.x, g.y + (REDUCED ? 0 : Math.round(Math.sin(env.beat(1.1, env.TAU, g.ph)) * 2)), { flip: g.vx < 0 });
        }

        drawSky(ctx, t, sunSet); // stars, clouds, the gull pair and the kite

        // the dolphin: an arc out of the sea and back in, hidden below the water line
        const u = (t - leapT0) / LEAP_T;
        if (u >= 1 && !landed && !env.film) { landed = true; splash(sun.x + 60, 76); env.floatText("SPLASH!", sun.x + 52, 66, "C"); }
        if (u >= 0 && u <= 1 && !env.film) {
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
        if (!env.film) waveStep(t); // a film lays the wave out itself
        const tt = REDUCED ? 0 : t;
        for (let x = 0; x < env.LW; x++) {
          const w = Math.sin(x * 0.09 + env.beat(1.2, env.TAU, tt)), y = shoreY(x) + Math.round(w * 1.3);
          if ((x + Math.floor(env.beat(3, 7, tt))) % 7 < 5) dot(ctx, x, y, "W");
          if (w > 0.4) dot(ctx, x, y - 1, "C");
        }
        drawWave(ctx, t);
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
        if (!env.inBox(x, y, sun.x - 6, HORIZON - SUN.length, 24, SUN.length + 3)) return false;
        clickSun();
        return true;
      }

      /* In a film (see party.js, section 9): the waves run up the strip once if the loop is long enough, the motes that fall do so
         in whole stretches, the gulls flap where they are, and the pair of gulls and the clouds, too slow to come round, stay put. */
      const fall = HB.filmKit.faller(env, () => motes, (m) => (AMBIENT[m.kind].falls ? m.kind : null));
      let was = null;
      function film(on) {
        if (!on) {
          fall.end();
          if (was) Object.assign(wave, was.wave);
          was = null;
          return;
        }
        if (REDUCED) return;
        if (!was) was = { wave: { ...wave } };
        fall.place((m, proto, x, y) => { m.c = proto.c; m.ph = proto.ph; m.y = y; m.u = x / env.LW; });
        // one wave a loop (the live ones come every 8 s), running up and back inside it
        const f = env.film, room = env.table.x - 30, u = f.phase * f.span - 0.6;
        Object.assign(wave, { t0: 0, x0: Math.round(room * 0.15), x1: Math.round(room * 0.15 + room * 0.6), washed: true, e: 0 });
        if (f.span >= 5.4 && u >= 0 && u < WAVE_LEN) {
          if (u < WAVE_UP) { const a = u / WAVE_UP; wave.e = 1 - (1 - a) * (1 - a); }
          else if (u < WAVE_UP + WAVE_HOLD) wave.e = 1;
          else { const b = (u - WAVE_UP - WAVE_HOLD) / WAVE_BACK; wave.e = Math.max(0, 1 - b * b); }
        }
      }

      return { layout, bake, update, drawBack, drawMid, drawFront() {}, click, film };
    },
  };
})(window.HB);
