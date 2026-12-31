/* ==========================================================================
   SCENERY PACK: moon
   The Moon at night: a big turning Earth, a gold lander, a waving flag, aliens
   that peek out of craters and a little rover on the horizon. The pets wear
   space suits here, and a rocket flies past where the occasion would use a plane.

   Everything still (sky bands, ridges, craters, ground) is painted once per
   layout into `still`, which covers the extra sky of a tall screen too. What
   moves is drawn over it from the clock and seeded pools, so goldens stay
   deterministic. REDUCED gives a still frame.

   MOODS holds what an occasion changes: colours, the flag, the lander's bulbs,
   what the aliens wear, and where the aliens live when a prop or the partner stands in front of them (`home`, `home2`).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const pad = (sprite) => { const w = Math.max(...sprite.map((r) => r.length)); return sprite.map((r) => r.padEnd(w, ".")); };

  /* a = skin, b = blush; swapped per alien */
  const ALIEN = [
    "..K.....K..",
    ".KYK...KYK.",
    "..K.KKK.K..",
    "..KKaaaKK..",
    ".KaaaaaaaK.",
    "KaaKKaKKaaK",
    "KaaKWaKWaaK",
    "KabaaaaabaK",
    ".KaaKKKaaK.",
    ".KaaaaaaaK.",
    ".KaaaaaaaK.",
  ];
  /* worn on an alien's head, centred on its antennae */
  const ALIEN_HATS = {
    cone: ["..Y..", "..K..", ".KpK.", ".KSK.", "KpppK"],
    santa: [".KKK...", "KRRRKW.", "KRRRRK.", "KWWWWWK"],
    bow: ["KK.KK", "KpKpK", "KK.KK"],
    heart: [".R.R.", "RRRRR", ".RRR.", "..R.."],
  };
  const ROVER = pad([
    "....KK",
    "...KCWK....K",
    "...KCCK...KRK",
    "....KK.....K",
    "..KKKKKKKKKKK",
    ".KWWWWggYgRgK",
    ".KggggggggggK",
    "..KKKKKKKKKKK",
    ".KDK..KDK.KDK",
    "..K....K...K",
  ]);
  const SATELLITE = ["SCSC..gWg..SCSC", "CSCSggWYWggCSCS", "BSBS..gWg..BSBS", ".......g......."]; // no outline: ink would vanish on the night sky
  const FLAG_ICONS = {
    heart: [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."],
    star: ["...#...", "...#...", "#######", ".#####.", ".##.##.", ".#...#."],
    tree: ["...#...", "..###..", ".#####.", "..###..", "#######", "...#..."],
  };
  const EARTH_STICKER = ["..KKKK..", ".KSSGSK.", "KSGGGSSK", "KSGGSSGK", "KSSGSGGK", "KSSSSGSK", ".KSWWSK.", "..KKKK.."];
  const ROCKET_STICKER = ["...K...", "..KRK..", ".KRRRK.", ".KWWWK.", ".KWSWK.", ".KWWWK.", "KRWWWRK", "KRKKKRK", "K.KYK.K"];

  /* what a dig turns up */
  const CHEESE = pad(["....KKK", "..KKYYYK", "KKYYYOYYK", "KOOOOOOOK", "KYYOYYYYK", "KYYYYYOYK", "KKKKKKKKK"]);
  const STAR = pad(["...K", "..KYK", "KKKYKKK", "KYYWYYK", ".KYYYK", ".KYKYK", ".KK.KK"]);
  const BOLT = pad([".KKKKK", "KWgggDK", ".KKKKK", "..KgK", "..KDK", "..KgK", "...K"]);
  const LOOT = [
    { sprite: CHEESE, name: "MOON CHEESE", sound: [{ freq: 330, dur: 0.07, type: "triangle", vol: 0.08, slide: 160 }, { freq: 494, dur: 0.1, type: "triangle", vol: 0.08, at: 0.08 }] },
    { sprite: STAR, name: "FALLEN STAR", sound: [1319, 1760, 2093].map((freq, i) => ({ freq, dur: 0.12, type: "triangle", vol: 0.06, at: i * 0.07 })) },
    { sprite: BOLT, name: "LOST BOLT", sound: [{ freq: 1900, dur: 0.05, type: "square", vol: 0.03, slide: -700 }, { freq: 2300, dur: 0.05, type: "square", vol: 0.03, slide: -900, at: 0.08 }] },
  ];

  const night = {
    sky0: "#070b2c", sky1: "#111a56", sky2: "#2a2f8a", sky3: "#5a4fb5", haze: "#6a5fd8", haze2: "#a08cf0",
    far: "#4a4392", farLit: "#8d84d8", farDark: "#3a3478", near: "#6a62ad", nearLit: "#b3abe6", nearDark: "#5a529a", plain: "#8a82bd", plainLit: "#cfc8ef",
    lit: "#d9d3f2", dust: "#9c94c9", dust2: "#8780b6", dust3: "#6a639c", hole: "#4b4580", print: "#5f5892",
  };
  const MOODS = {
    default: { colors: night, stars: ["W", "W", "C", "Y"], flag: "m", icon: "heart", bulbs: null, hat: null, shower: ["W", "C", "Y"] },
    birthday: { colors: night, stars: ["W", "W", "C", "Y"], flag: "m", icon: "star", bulbs: null, hat: "cone", shower: ["W", "p", "Y", "S"] },
    christmas: {
      colors: { sky0: "#04142e", sky1: "#0a2c52", sky2: "#14506e", sky3: "#2b8288", haze: "#2f9a98", haze2: "#8fe0d0",
        far: "#2c5a80", farLit: "#8cc4dc", farDark: "#21486a", near: "#5285a8", nearLit: "#c4e6f0", nearDark: "#437394", plain: "#84aac8", plainLit: "#eaf7fb",
        lit: "#f4fbff", dust: "#a3bfd8", dust2: "#8caac8", dust3: "#6b8bb0", hole: "#3d5880", print: "#5d7ca4" },
      stars: ["W", "W", "C"], flag: "T", icon: "tree", bulbs: ["R", "Y", "G", "S"], hat: "santa", shower: ["W", "C", "Y"], home: 0.46,
    },
    anniversary: {
      colors: { sky0: "#160a35", sky1: "#33165c", sky2: "#6a2d84", sky3: "#b8609c", haze: "#c868b8", haze2: "#ffb0c8",
        far: "#5c3580", farLit: "#b884cc", farDark: "#4a2a6c", near: "#825299", nearLit: "#dcb0dc", nearDark: "#704688", plain: "#a37fb4", plainLit: "#f3d8e6",
        lit: "#ffe6dc", dust: "#b698c4", dust2: "#a184b2", dust3: "#7f6396", hole: "#55406f", print: "#755a8c" },
      stars: ["W", "Y", "Y", "p"], flag: "Y", icon: "heart", iconColor: "m", bulbs: ["Y", "W"], hat: "bow", shower: ["Y", "W", "p"], home2: 0.565,
    },
    valentines: {
      colors: { ...night, sky0: "#0b0a33", sky1: "#1f1759", sky2: "#4a2f8f", sky3: "#c9668f", haze: "#8a55c8", haze2: "#e88ac0" },
      stars: ["W", "W", "p"], flag: "W", icon: "heart", iconColor: "m", bulbs: null, hat: "heart", shower: ["W", "p", "m"], home2: 0.565,
    },
  };
  const key = (mood, name) => `mn-${mood}-${name}`;
  const PALETTE = {};
  for (const [id, m] of Object.entries(MOODS)) for (const [name, hex] of Object.entries(m.colors)) PALETTE[key(id, name)] = hex;

  /* ------------------------------------------------------------ THE ROCKET --
     40 x 15, facing right like every flyer. `main` paints the nose and fins; `badge` goes on the hull instead of the windows. */
  const ENVELOPE = ["KKKKKKKKKKKKK", "KpWWWWWWWWWpK", "KWpWWEWEWWpWK", "KWWpWEEEWpWWK", "KWWWWWEWWWWWK", "KWWWWWWWWWWgK", "KKKKKKKKKKKKK"];
  function buildRocket(main, badge) {
    const W = 40, H = 15, g = Array.from({ length: H }, () => Array(W).fill(".")), put = (x, y, ch) => { if (g[y] && x >= 0 && x < W) g[y][x] = ch; };
    for (let x = 6; x < W; x++) {
      const half = x < 27 ? 4 : Math.round(4 * Math.sqrt(Math.max(0, 1 - ((x - 27) / 12) ** 2)));
      for (let d = -half; d <= half; d++) {
        const rim = Math.abs(d) === half || x === 6;
        put(x, 7 + d, rim ? "K" : x > 27 || x === 10 || x === 11 ? main : d < -1 ? "W" : d < 2 ? "W" : "g");
      }
    }
    for (let i = 0; i < 9; i++) for (let d = 0; d <= 3 - (i >> 1) + 1; d++) for (const s of [-1, 1]) { // the fins
      const edge = d === 3 - (i >> 1) + 1 || i === 0;
      put(7 + i - Math.min(3, 0), 7 + s * (4 + d), edge || i === 8 ? "K" : main);
    }
    for (let y = 5; y <= 9; y++) { put(3, y, "K"); put(4, y, y === 5 || y === 9 ? "K" : "D"); put(5, y, y === 5 || y === 9 ? "K" : "D"); } // the nozzle
    if (badge) badge.forEach((row, y) => [...row].forEach((ch, x) => put(13 + x, 4 + y, ch)));
    else for (const cx of [16, 23]) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) + Math.abs(y) < 4) put(cx + x, 7 + y, Math.max(Math.abs(x), Math.abs(y)) === 2 ? "K" : x < 0 && y < 0 ? "W" : "S");
    return g.map((r) => r.join(""));
  }
  const rocket = (main, trail, words, { badge, banner } = {}) => ({
    sprite: buildRocket(main, badge), w: 40, h: 15,
    tow: { y: 7, bannerY: 2, rope: "g" },
    nozzle: { y: 7 },
    trail,
    flame: ["W", "Y", "O", "O", "R"],
    banner: banner || { edge: "K", fill: "W", trim: "p", ink: "m" },
    // a low rumble that fades, and one rising note (see sfx.flyer)
    sound: { noise: { from: 900, to: 220, q: 0.6, peak: 0.5 }, tone: { freq: 260, type: "triangle", vol: 0.04, slide: 520 } },
    words,
  });

  /* ------------------------------------------------------- THE SPACE SUITS --
     costume(ctx, a) runs right after an actor is drawn into its buffer. Outside the helmet its fur becomes cloth in three
     tones, with boots, a stripe and buttons; a glass bowl goes round the head. It returns how far a hat moves up to sit on
     the glass. HEADS is in body pixels. `neck` is the first row of cloth: a pose with its head elsewhere has none and gives
     the test for its cloth instead. */
  const HEADS = {
    pup: { cx: 14, cy: 4.5, rx: 10.4, ry: 8.4, pow: 2, neck: 9, stripe: 4, from: 0, lift: 3 },
    cat: { cx: 14.5, cy: 5, rx: 10.4, ry: 8.4, pow: 2, neck: 10, stripe: 4, from: 0, lift: 6 },
    bunny: { cx: 13.5, cy: 9.5, rx: 11.4, ry: 11.4, pow: 2.5, neck: 18, stripe: -9, from: 7, lift: 0, clip: true }, // a tall dome with room for the ears
  };
  /** The pup's poses that move its head, by the grid they draw. */
  function headFor(actor) {
    const base = HEADS[actor.id], poses = actor.poses, body = actor.body;
    if (!base || !poses || !body) return base;
    const f = (list) => (list || []).indexOf(body);
    if (f(poses.back) >= 0) return { ...base, cx: 19, cy: 12.5, neck: null, cloth: (x) => x < 11 };
    if (f(poses.sniff) >= 0) return { ...base, cx: 17 + f(poses.sniff), cy: 12.5, neck: null, cloth: (x, y) => x < 9 && y >= 9 };
    if (f(poses.turned) >= 0) return { ...base, cx: 9, stripe: 21 };
    return base;
  }
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [INK, LIGHT, GLASS, RED, BLUE, YELLOW, GREEN] = ["#241c3a", "#fff9eb", "#8fd8ff", "#fa5954", "#3fa4f5", "#ffda52", "#53d886"].map(rgb);
  const [CLOTH, SHADE] = ["#e2daf3", "#aa9cd4"].map(rgb);

  function costume(ctx, actor) {
    const head = headFor(actor);
    if (!head) return 0;
    const { cx, cy, rx, ry, pow, neck, stripe, from, lift, cloth, clip } = head, { ox, dy } = actor, { width: w, height: h } = ctx.canvas;
    const oy = actor.oy + dy, accent = actor.partner ? BLUE : RED, bootRow = actor.oy + actor.legY + 1;
    const img = ctx.getImageData(0, 0, w, h), D = img.data, at = (x, y) => (y * w + x) * 4;
    const put = (x, y, c, a = 255) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = at(x, y); D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = a; };
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && D[at(x, y) + 3] > 0;
    const ink = (x, y) => { const i = at(x, y); return D[i] === INK[0] && D[i + 1] === INK[1] && D[i + 2] === INK[2]; };
    const fur = (x, y) => solid(x, y) && !ink(x, y);
    const inBowl = (x, y, k) => Math.abs((x - cx) / (rx - k)) ** pow + Math.abs((y - cy) / (ry - k)) ** pow <= 1;

    if (clip) for (let y = 0; y < oy + neck; y++) for (let x = 0; x < w; x++) if (solid(x, y) && !inBowl(x - ox, y - oy, 1)) put(x, y, INK, 0);
    const painted = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const bx = x - ox, by = y - oy;
      if (!fur(x, y) || !(neck === null ? cloth(bx, by) : by >= neck && bx >= from)) continue;
      let a = x, b = x;
      while (fur(a - 1, y)) a--;
      while (fur(b + 1, y)) b++;
      const i = at(x, y), luma = D[i] * 0.3 + D[i + 1] * 0.59 + D[i + 2] * 0.11, boot = y >= bootRow;
      const color = bx === stripe || bx === stripe + 1 || (boot && b - a < 4) ? accent : luma < 145 || boot ? SHADE : by === neck + 1 || !fur(x, y - 1) ? LIGHT : CLOTH;
      painted.push([x, y, color]);
    }
    for (const p of painted) put(...p);

    // a body sunk into the ground shows less of the helmet, and no collar
    const shown = actor.body ? actor.body.length : h, last = Math.min(neck === null ? h : neck, shown);
    if (neck !== null && shown > neck) for (const [x, c] of [[9, YELLOW], [11, GREEN], [13, accent]]) if (fur(ox + x, oy + neck + 3)) put(ox + x, oy + neck + 3, c);
    for (let y = Math.floor(cy - ry); y < Math.min(last, Math.ceil(cy + ry) + 1); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (!inBowl(x, y, 0) || solid(ox + x, oy + y)) continue;
      put(ox + x, oy + y, !inBowl(x, y, 1) ? INK : GLASS, inBowl(x, y, 2) ? 70 : 255);
    }
    const glint = pow > 2 ? [[-9, 0], [-9, 1], [-9, 2], [-9, 3], [-9, 5], [0, -9], [1, -9]] : [[-6, -5], [-5, -6], [-7, -4], [-7, -3], [-4, -6]];
    for (const [x, y] of glint) { const gx = Math.round(cx + x), gy = Math.round(cy + y); if (gy < last && inBowl(gx, gy, 1)) put(ox + gx, oy + gy, LIGHT); }
    if (neck !== null && shown > neck) for (let x = Math.round(cx - 7), x1 = Math.round(cx + 7), x0 = x; x <= x1; x++) {
      const end = x === x0 || x === x1;
      put(ox + x, oy + neck - 1, end ? INK : accent); put(ox + x, oy + neck, end ? INK : SHADE);
      if (!end) put(ox + x, oy + neck + 1, INK);
    }
    ctx.putImageData(img, 0, 0);
    return lift;
  }

  /* -------------------------------------------------------------- THE EARTH --
     Land as ellipses on the globe: [longitude in turns, latitude, half width, half height], latitude -1 (north) to 1. */
  const LAND = [
    [-0.1, -0.44, 0.09, 0.27], [-0.05, -0.18, 0.045, 0.14], [-0.02, 0.36, 0.045, 0.34], [0.13, -0.42, 0.06, 0.2], [0.14, 0.08, 0.055, 0.34],
    [0.27, -0.42, 0.13, 0.26], [0.3, -0.06, 0.035, 0.18], [0.44, 0.42, 0.055, 0.16], [-0.17, -0.74, 0.05, 0.1],
  ];
  const CLOUDS = [[-0.13, 0.04, 0.09], [0.06, -0.56, 0.1], [0.05, 0.6, 0.11], [0.24, 0.2, 0.08], [0.42, -0.2, 0.1], [0.4, 0.66, 0.08]];
  const OCEAN = ["#2c4fc0", "#3fa4f5", "#8fe6ff"].map(rgb), LANDS = ["#1f8a78", "#53d886", "#a6ee72"].map(rgb), WHITES = ["#9fb4ea", "#fff9eb", "#fff9eb"].map(rgb);
  const wrap = (v) => v - Math.round(v); // a longitude difference, the short way round

  function paintEarth(canvas, r, turn) {
    const size = r * 2 + 3, c = r + 1;
    if (canvas.width !== size) { canvas.width = size; canvas.height = size; }
    const g = canvas.getContext("2d"), img = g.createImageData(size, size);
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r + r * 0.6) continue;
      const u = x / r, v = y / r, lon = Math.asin(Math.max(-1, Math.min(1, u / Math.sqrt(Math.max(0.02, 1 - v * v))))) / (Math.PI * 2) + turn;
      const wobble = 1 + (Math.sin(lon * 82) + Math.cos(v * 17)) * 0.2 + Math.sin(lon * 145 + v * 9) * 0.22;
      const land = LAND.some(([a, b, lw, lh]) => (wrap(lon - a) / lw) ** 2 + ((v - b) / lh) ** 2 < wobble);
      const white = Math.abs(v) > 0.88 || CLOUDS.some(([a, b, half]) => Math.abs(v - b) < 0.055 && Math.abs(wrap(lon - a) + (y & 1) * 0.016) < half);
      const far = Math.hypot(u - 0.42, v + 0.42), tone = far > 1.16 || (far > 1.08 && (x + y) % 2 === 0) ? 0 : far < 0.26 || (far < 0.36 && (x + y) % 2 === 0) ? 2 : 1; // the night side is round
      const color = (white ? WHITES : land ? LANDS : OCEAN)[tone], i = ((y + c) * size + x + c) * 4;
      img.data[i] = color[0]; img.data[i + 1] = color[1]; img.data[i + 2] = color[2]; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }

  const SAUCER = [
    "...........KKKKKKK...........",
    ".........KKCCCCCCCKK.........",
    "........KCCKGGGKCCCCK........",
    "........KCWKGGGGGKCCK........",
    "........KCGKGKGKGKGCK........",
    ".....KKKKKKKKKKKKKKKKKKK.....",
    "..KKKgggWWWWWWWWWWWWWgggKKK..",
    ".KggggggggggggggggggggggggK..",
    "KgRggggYggggGggggRggggYgggGK.",
    ".KKKKPPPPPPPPPPPPPPPPPPPKKK..",
    ".....KKKKKKKKKKKKKKKKKKK.....",
  ];
  /* ------------------------------------------------------------ THE MOON'S OWN GAMES --
     Two occasion games need air or belong on Earth, so the Moon brings its own (scenery.games). Each keeps the goal id
     of the game it replaces and carries the words the occasion's copy reads: `prop` and `hints`. */
  const HEART_SAT = [
    "....K.....K....",
    "...KRKK.KKRK...",
    "KKKKpWpKpppKKKK",
    "KSCKpWppppmKSCK",
    "KCSKpppppmmKCSK",
    "KKKKKpppmmKKKKK",
    ".....KpmmK.....",
    "......KmK......",
    ".......K.......",
  ];
  const PAD = ["..KKKKKKKKKKK..", ".KYKYKYKYKYKYK.", "KgggggRgRgggggK", "KKKKKKKKKKKKKKK", ".KDK.......KDK."];
  const ORBITERS = 5;

  /** LOVE ORBIT: each tap on the pad launches a heart satellite. The fifth closes the ring round the Earth. */
  function loveOrbit(env) {
    const { REDUCED, draw, dot, inBox, burst, sfx, hearts, say, unlock, hero, state, FEET } = env;
    const { earth } = HB.packs.sceneries.moon.stage;
    const NOTES = [587, 740, 880, 988, 1175], FLY = 2.2, ROUND = 16; // seconds up, seconds for one trip round
    const plink = (freq, at = 0, vol = 0.12) => sfx.play([{ freq, dur: 0.5, type: "sine", vol, at }, { freq: freq * 2.01, dur: 0.2, type: "triangle", vol: vol * 0.3, at }]);
    const pad = () => ({ x: 4, y: FEET - 4 });
    const sats = [];
    let arrived = 0, ring = 0, cheerT = -1;
    // a tilted ring; `back` is the half behind the Earth
    const spot = (a) => ({ x: earth.x + Math.cos(a) * (earth.r + 13), y: earth.y + Math.sin(a) * 10 - Math.cos(a) * 7, back: Math.sin(a) < 0 });
    const hidden = (p) => p.back && Math.hypot(p.x - earth.x, p.y - earth.y) < earth.r + 1;
    const angle = (i) => (i / ORBITERS) * Math.PI * 2 + (REDUCED ? 0.4 : (env.film ? env.beat(1 / ROUND, 1) : state.t / ROUND) * Math.PI * 2);

    return {
      click(x, y) {
        const b = pad();
        if (sats.length >= ORBITERS || !inBox(x, y, b.x - 2, b.y - 13, 19, 20)) return false;
        sats.push({ t: 0, up: false });
        sfx.play([{ noise: true, freq: 500, dur: 0.7, vol: 0.09, q: 0.5 }, { freq: 260, dur: 0.8, type: "sine", vol: 0.06, slide: 500 }]);
        plink(NOTES[sats.length - 1]);
        burst(b.x + 7, b.y, 10, { colors: ["W", "g", "Y"], min: 8, max: 26, up: 10 });
        return true;
      },
      update(dt) {
        for (const s of sats) {
          s.t += dt;
          if (s.up || s.t < (REDUCED ? 0.1 : FLY)) continue;
          s.up = true; arrived++;
          plink(NOTES[(arrived + 1) % 5] * 2, 0, 0.06);
          if (arrived < ORBITERS) continue;
          [0, 2, 3, 4].forEach((n, i) => plink(NOTES[n], i * 0.12));
          sfx.twinkle();
          earth.smile = 6;
          burst(earth.x, earth.y, 34, { colors: ["p", "W", "Y", "m"], min: 24, max: 58, up: 4 });
          cheerT = 0.5;
          unlock("lanterns");
        }
        if (arrived >= ORBITERS) ring = REDUCED ? 1 : Math.min(1, ring + dt * 0.7);
        if (cheerT >= 0 && (cheerT -= dt) < 0) { hero.jump(); say("\u2665 \u2665 \u2665", 1.6); hearts(hero.headX, hero.y - 4, 5); }
      },
      drawBack(ctx) {
        if (arrived) for (let i = 0; i < 96; i++) { // the path: faint dots, then a bright ring that closes
          const p = spot((i / 96) * Math.PI * 2), bright = i / 96 < ring;
          if (hidden(p) || (!bright && i % 4)) continue;
          dot(ctx, p.x, p.y, bright ? (REDUCED || (i + Math.floor(state.t * 6)) % 8 ? "p" : "W") : "D");
        }
        sats.forEach((s, i) => {
          const goal = spot(angle(i)), b = pad();
          if (s.up) { if (!hidden(goal)) draw(ctx, HEART_SAT, goal.x - 7, goal.y - 4); return; }
          const u = Math.min(1, s.t / FLY), k = u * u * (3 - 2 * u), x0 = b.x + 7, y0 = b.y - 6;
          const x = x0 + (goal.x - x0) * k * k, y = y0 + (goal.y - y0) * k; // straight up first, then over
          if (hidden({ x, y, back: goal.back && u > 0.8 })) return;
          for (let n = 5; n < 16; n++) if ((n + Math.floor(state.t * 20)) % 3) dot(ctx, x - (n * k) / 2 + (n % 2), y + n, n < 8 ? "W" : n < 12 ? "Y" : "O");
          draw(ctx, HEART_SAT, x - 7, y - 4);
        });
      },
      drawMid(ctx) {
        const b = pad();
        draw(ctx, PAD, b.x, b.y);
        if (sats.length >= ORBITERS) return;
        draw(ctx, HEART_SAT, b.x, b.y - 9 - (REDUCED ? 0 : Math.floor(env.beat(2, 2)) & 1));
        if (REDUCED || Math.floor(env.beat(2, 2)) % 2) { dot(ctx, b.x + 1, b.y - 11, "Y"); dot(ctx, b.x + 14, b.y - 12, "W"); }
      },
      progress: () => [sats.length, ORBITERS],
      next() { return sats.length < ORBITERS ? [pad().x + 7, pad().y - 4] : null; },
    };
  }

  const RAY = [
    "......KKKKK......",
    ".....KpWppmK.....",
    ".....KppppmK.....",
    "......KpmmK......",
    ".......KpK.......",
    "....KKKKKKKKK....",
    "....KpWppppmK....",
    ".....KKKKKKK.....",
    "...KKKKKKKKKKK...",
    "...KEWEEEEEAAK...",
    "...KEEWEWEEAAK...",
    "...KEWWWWWEAAK...",
    "...KEEWWWEEAAK...",
    "...KEEEWEEEAAK...",
    "....KKKKKKKKK....",
    ".....KgK.KgK.....",
    "....KgK...KgK....",
    "...KKK.....KKK...",
  ];
  const ASTEROID = ["...KKKKK...", "..KgggggK..", ".KgWggDggK.", "KggggggDggK", "KgDDgggggDK", "KgDDggggDDK", "KgggggDgDDK", ".KgDgggDDK.", "..KDDDDDK..", "...KKKKK..."];
  const LOVED = [".KKKK.KKKK.", "KEpppKEEEEK", "KEpEEEEEEEK", "KEEKEEEKEAK", "KEEKEEEKEAK", ".KEEKKKEAK.", "..KEEEEAK..", "...KEEAK...", "....KAK....", ".....K....."];
  const ROCKS = 3;

  /** HEART RAY: each tap fires at the next asteroid and turns it into a heart that stays in the sky. */
  function heartRay(env) {
    const { REDUCED, draw, dot, inBox, sfx, hearts, burst, unlock, state, hero, FEET } = env;
    const { earth, aliens } = HB.packs.sceneries.moon.stage;
    const gx = () => Math.round(env.LW / 2) - 8, gy = () => FEET - RAY.length + 1;
    const PLACES = [[0.42, 30], [0.76, 22], [0.5, 56]], NOTES = [523, 659, 784, 1047, 1319], ZAP = 0.7;
    const rock = (k) => { const [f, y] = PLACES[k]; return { x: Math.round(env.LW * f + (REDUCED ? 0 : Math.sin(env.beat(0.9, env.TAU) + k) * 5)), y: Math.round(y + (REDUCED ? 0 : Math.sin(env.beat(1.4, env.TAU) + k) * 2)) }; };
    let hits = 0, zap = -1;
    return {
      click(x, y) {
        if (zap >= 0 || hits >= ROCKS || !inBox(x, y, gx() - 1, gy() - 5, 19, 24)) return false;
        zap = 0;
        sfx.play([{ freq: 300, dur: 0.6, type: "sawtooth", vol: 0.045, slide: 1300 }, { freq: 900, dur: 0.6, type: "sine", vol: 0.07, slide: 700 }]);
        return true;
      },
      update(dt) {
        if (zap < 0 || (zap += dt) < ZAP) return;
        const g = rock(hits);
        zap = -1; hits++;
        burst(g.x + 5, g.y + 5, 24, { colors: ["E", "p", "W", "g"], min: 14, max: 44, up: 8 });
        hearts(g.x + 5, g.y, 3);
        sfx.play([0, 1, 2].map((n) => ({ freq: NOTES[hits - 1 + n], dur: 0.28, type: "triangle", vol: 0.12, at: n * 0.08 })));
        if (hits < ROCKS) return;
        earth.smile = 5; aliens.forEach((a) => { a.hi = 3; });
        hero.jump();
        unlock("cupid");
      },
      drawBack(ctx) {
        for (let k = 0; k < ROCKS; k++) {
          const g = rock(k), hot = k === hits && zap >= 0, shake = hot && !REDUCED ? Math.round(Math.sin(zap * 70)) : 0;
          if (k < hits) { draw(ctx, LOVED, g.x, g.y); if (REDUCED || Math.floor(env.beat(2, 3) + k) % 3 === 0) { dot(ctx, g.x - 2, g.y + 1, "W"); dot(ctx, g.x + 12, g.y - 1, "p"); } }
          else draw(ctx, ASTEROID, g.x + shake, g.y, hot && zap > ZAP * 0.35 ? { swaps: { g: "p", W: "W", D: "m" } } : undefined);
        }
        if (zap < 0) return;
        const g = rock(hits), x0 = gx() + 8, y0 = gy(), x1 = g.x + 5, y1 = g.y + 9, n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), reach = Math.min(1, zap / 0.15);
        for (let i = 0; i < n * reach; i++) {
          const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n, wave = REDUCED ? 0 : Math.round(Math.sin(i * 0.5 - env.beat(30, env.TAU)) * 2);
          for (const q of [-1, 0, 1]) dot(ctx, x + q, y, q ? "p" : "W");
          if (i % 2) dot(ctx, x + wave * 2, y, "m");
        }
      },
      drawMid(ctx) {
        draw(ctx, RAY, gx(), gy());
        if (zap < 0 && hits < ROCKS && (REDUCED || Math.floor(env.beat(1.6, 2)) & 1)) for (const [i, j] of [[0, -3], [-4, -2], [4, -2], [-5, 2], [5, 2]]) dot(ctx, gx() + 8 + i, gy() + j, "p");
      },
      progress: () => [hits, ROCKS],
      next() { return zap >= 0 || hits >= ROCKS ? null : [gx() + 8, gy() + 11]; },
    };
  }

  /* ---------------------------------------------------- WHAT THE SURPRISES SHARE --
     js/packs/moments/<occasion>-moon-<pet>.js. One act at a time: `begin` sends the pets to their spots and calls
     `then` once they stand there; `after` and `play` run on game time from the moment's own `tick(dt)`; `end` puts
     everything back. While `out(true)` the pets are off the stage and the moment draws them itself, in their suits,
     with `drawPet`. If the reward brings them back in the middle of an act, the act ends. */
  const QUARTERS = [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]];
  HB.moonKit = (env, reset) => {
    const { hero, clamp, REDUCED, state, draw, dot, FEET, sfx } = env, CH = HB.pack.character, OCC = HB.pack.occasion;
    const { sprites, anchors } = CH, coat = { ...HB.DEFAULT_PARTNER_COAT, ...CH.partnerCoat }, images = [];
    let timers = [], tweens = [], spots = null, arrive = null, run = false, nudge = 0, away = false, acting = false;
    const pn = () => (env.partner && env.partner.present ? env.partner : null);
    const cast = () => (pn() ? [hero, pn()] : [hero]);
    const there = (pet, x) => pet.state === "idle" && Math.abs(pet.x - x) < 3;

    /* one pet in its suit and hat, on its own canvas whose middle is the middle of the body */
    function image(who) {
      if (images[who]) return images[who];
      const c = document.createElement("canvas"), ox = 12, oy = 18;
      c.width = hero.width + ox * 2; c.height = CH.height + (CH.height % 2) + oy * 2;
      const g = c.getContext("2d", { willReadFrequently: true }), swaps = who ? coat : undefined, hat = who ? OCC.partnerHat : OCC.hat;
      for (const [sprite, x, y] of [[sprites.tail[0], anchors.tail.x, anchors.tail.y], [sprites.legs.stand, 0, anchors.legs.y], [sprites.body, 0, 0]]) draw(g, sprite, ox + x, oy + y, { swaps });
      const lift = costume(g, { id: CH.id, poses: sprites.poses, body: sprites.body, partner: !!who, ox, oy, dy: 0, legY: anchors.legs.y });
      if (hat) draw(g, hat.sprite, ox + anchors[hat.anchor].x + (hat.dx || 0), oy + anchors[hat.anchor].y - lift);
      return (images[who] = c);
    }

    const kit = {
      pn, cast,
      get acting() { return acting; },
      /** Where a pet's middle is when it stands on the ground. */
      home: (who = 0) => [Math.round(cast()[who].x + hero.width / 2), FEET - CH.height / 2],
      drawPet(ctx, who, x, y, { turn = 0, flip = false } = {}) {
        const c = image(who), [a, b, d, e] = QUARTERS[((Math.round(turn) % 4) + 4) % 4], f = flip ? -1 : 1;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.transform(a * f, b * f, d, e, Math.round(x), Math.round(y));
        ctx.drawImage(c, -c.width / 2, -c.height / 2);
        ctx.restore();
      },
      glint(ctx, x, y) { if (!REDUCED && Math.floor(env.beat(1.5, 3)) % 3) return; for (const [i, j] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) dot(ctx, x + i, y + j, i || j ? "W" : "Y"); },
      tune: (notes, { gap = 0.12, type = "triangle", vol = 0.08, dur = 0.2 } = {}) => sfx.play(notes.map((freq, i) => ({ freq, dur, type, vol, at: i * gap })).filter((n) => n.freq)),
      thud: (vol = 0.16) => sfx.play([{ noise: true, freq: 300, dur: 0.25, vol, q: 0.5 }, { freq: 110, dur: 0.22, type: "triangle", vol, slide: -50 }]),
      after: (s, fn) => timers.push({ s, fn }),
      /** Calls step(0..1) for `dur` seconds, then `then`. With reduced motion it goes straight to the last frame. */
      play: (dur, step, then) => tweens.push({ t: 0, dur: REDUCED ? Math.min(dur, 0.5) : dur, step, then }),
      begin(xs, then, fast = false) { acting = true; env.momentFound(); kit.go(xs, then, fast); },
      go(xs, then, fast = false) { spots = xs.map((x) => clamp(x, 2, env.LW - hero.width - 2)); arrive = then; run = fast; nudge = 0; },
      out(on) { away = on; cast().forEach((pet) => pet.hide(on)); },
      end() {
        timers = []; tweens = []; spots = null; arrive = null; acting = false;
        if (away) kit.out(false);
        cast().forEach((pet) => pet.busy(0));
        reset();
      },
      tick(dt) {
        if (!acting) return;
        if (away && !hero.away) { away = false; kit.end(); return; }
        for (const w of [...tweens]) {
          w.t += dt / w.dur;
          w.step(REDUCED ? 1 : Math.min(1, w.t));
          if (w.t >= 1) { tweens.splice(tweens.indexOf(w), 1); w.then?.(); }
        }
        for (const q of timers.filter((k) => (k.s -= dt) <= 0)) { if (!timers.includes(q)) continue; timers.splice(timers.indexOf(q), 1); q.fn(); }
        if (!acting) return;
        const pets = cast();
        pets.forEach((pet) => pet.busy(2));
        if (!spots || away) return;
        const send = (nudge -= dt) <= 0;
        if (send) nudge = 0.3;
        pets.forEach((pet, i) => {
          if (there(pet, spots[i])) pet.face(i ? -1 : 1);
          else if (send && pet.state === "sleep") pet.jump();
          else if (send && pet.state !== "jump") pet.walkTo(spots[i] + 1.3 * Math.sign(spots[i] - pet.x), run);
        });
        if (arrive && pets.every((pet, i) => there(pet, spots[i]))) { const fn = arrive; arrive = null; fn(); }
      },
    };
    return kit;
  };

  HB.packs.sceneries.moon = {
    id: "moon",
    sprites: { alien: ALIEN, rover: ROVER, satellite: SATELLITE, saucer: SAUCER },
    print: { stickers: [{ sprite: EARTH_STICKER }, { sprite: ROCKET_STICKER }] },
    moods: MOODS,
    palette: PALETTE,
    get lockColors() { const c = (MOODS[HB.spec.occasion] || MOODS.default).colors; return [c.sky0, c.sky1, c.sky2, c.dust]; },
    skyTop: key("default", "sky0"),
    label: "the Moon under a turning Earth, with a gold lander, a waving flag, a little rover and friendly aliens peeking out of craters. Everyone wears a space suit",
    ground: "moondust",
    shadow: key("default", "hole"),
    tapSpark: key("default", "lit"),
    hint: "Psst... say hi to everyone who lives on the Moon",
    material: {
      id: "moondust", prints: "keep", get printColor() { return key(MOODS[HB.spec.occasion] ? HB.spec.occasion : "default", "print"); }, printFadeS: 40, fall: "bounce", sound: { lowpass: 6000, gain: 0.95 },
      smoke: { kind: "smoke", colors: ["g", "W"] }, colors: ["W", "g", "D"],
      dig(env) { const { sprite, name, sound } = env.pick(LOOT); return { sprite, name, sound }; },
    },
    costume,

    // what tows the banner here instead of the occasion's own flyer, with the words that name it
    flyers: {
      birthday: rocket("R", ["W", "g", "Y", "O", "p"], {
        goal: { name: "BLAST OFF", desc: "Make the rocket do a barrel roll" }, label: "A rocket flies by", button: "Rocket flyby",
        hint: "Tap the rocket for a barrel roll!", call: "J calls the rocket",
      }),
      anniversary: rocket("m", ["W", "p", "g", "Y", "p"], {
        goal: { name: "LOVE LOOP", desc: "Make the rocket do a loop-de-loop" }, label: "A rocket flies by", button: "Rocket flyby",
        hint: "Tap the rocket for a loop-de-loop!", call: "J calls the rocket",
      }),
      valentines: rocket("E", ["W", "p", "E", "g", "p"], {
        goal: { name: "ROCKET MAIL", desc: "Tap the mail rocket to make it loop" }, label: "A mail rocket flies by", button: "Mail rocket flyby",
        hint: "Tap the mail rocket for a loop!", call: "J calls the mail rocket",
      }, { badge: ENVELOPE, banner: { edge: "K", fill: "E", trim: "p", ink: "W" } }),
    },

    games: {
      anniversary: {
        lanterns: {
          goal: () => ({ name: "LOVE ORBIT", desc: `Launch ${ORBITERS} heart satellites into orbit round the Earth` }), create: loveOrbit,
          prop: "a launch pad with heart satellites", hints: ["Tap the launch pad to send up a heart satellite", "Five satellites close the ring round the Earth"],
        },
      },
      valentines: {
        cupid: {
          goal: () => ({ name: "HEART RAY", desc: `Zap ${ROCKS} asteroids and turn them into hearts` }), create: heartRay,
          prop: "a ray gun that turns asteroids into hearts", hints: ["Tap the ray gun to turn an asteroid into a heart"],
        },
      },
    },

    create(env) {
      const self = HB.packs.sceneries.moon;
      const { draw, dot, seeded, REDUCED, state, sfx, inBox, hearts, burst, floatText, GROUND, LH } = env;
      const mood = MOODS[env.occasion] ? env.occasion : "default", M = MOODS[mood], C = (name) => key(mood, name);
      self.skyTop = C("sky0"); self.shadow = C("hole"); self.tapSpark = C("lit");

      const still = document.createElement("canvas"), globe = document.createElement("canvas"), craft = document.createElement("canvas");
      const earth = { x: 0, y: 0, r: 27, turn: 0, spin: 0, smile: 0, taps: 0, drawn: "" };
      const lander = { x: 0, y: 94, hop: -1, taps: 0 }, flag = { x: 0, y: 91 }, rover = { x: 0, a: 0, b: 1, hop: 0 };
      const aliens = [{ x: 0, y: 94, skin: "G", blush: "p", off: 0, hi: 0, line: "GREETINGS!" }, { x: 0, y: 93, skin: "p", blush: "m", off: 4.6, hi: 0, line: "BLEEP BLOOP" }];
      const met = new Set();
      let stars = [], showerT = -1;
      const tones = (list, vol = 0.07, type = "triangle") => sfx.play(list.map(([freq, at, dur = 0.12]) => ({ freq, at, dur, type, vol })));

      self.stage = { earth, lander, rover, aliens, met, showering: () => showerT >= 0 };

      function layout() {
        const { LW, SKY } = env, phone = LW < 200, X = (f) => Math.round(LW * f);
        earth.x = X(phone ? 0.7 : 0.6); earth.r = phone ? 25 : 27; earth.y = phone ? Math.round(26 - SKY * 0.38) : 28; earth.drawn = "";
        lander.x = X(phone ? 0.31 : 0.26); flag.x = X(phone ? 0.5 : 0.4);
        aliens[0].x = X(M.home || 0.1); aliens[1].x = X(phone ? 0.645 : M.home2 || 0.68);
        rover.a = X(phone ? 0.52 : 0.46); rover.b = X(phone ? 0.78 : 0.76) - 13;
        const r = seeded(41);
        stars = Array.from({ length: Math.round((LW * (SKY + 62)) / 150) }, () => ({ x: Math.floor(r() * LW), y: Math.floor(r() * (SKY + 62)) - SKY, color: M.stars[Math.floor(r() * M.stars.length)], big: r() < 0.12, ph: r() * 9 }))
          .filter((s) => Math.hypot(s.x - earth.x, s.y - earth.y) > earth.r + 3);
        buildCraft();
      }

      /* the lander on its own small canvas, so it can hop: its feet are at row 40, its middle at column 16 */
      function buildCraft() {
        craft.width = 33; craft.height = 42;
        const g = craft.getContext("2d"), box = (x, y, w, h, c) => { g.fillStyle = env.P[c] || c; g.fillRect(16 + x, 40 + y, w, h); };
        for (const s of [-1, 1]) { for (let i = 0; i <= 11; i++) { box(s * (7 + Math.round(i * 0.55)), -12 + i, 1, 1, "K"); box(s * (8 + Math.round(i * 0.55)), -12 + i, 1, 1, "Y"); } box(s * 13 - 2, -1, 5, 2, "K"); }
        box(-9, -17, 19, 11, "K"); box(-8, -16, 17, 9, "#ffb03a"); box(-8, -16, 17, 2, "#ffe58a"); for (let i = -6; i < 8; i += 4) box(i, -13, 1, 6, "#d07a28");
        box(-3, -6, 7, 3, "K"); box(-7, -29, 15, 13, "K"); box(-6, -28, 13, 11, "g"); box(-6, -28, 13, 2, "W"); box(5, -26, 2, 9, "#a99cd0");
        for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const d = x * x + y * y; if (d <= 11) box(-1 + x, -22 + y, 1, 1, d > 5 ? "K" : "S"); }
        box(-2, -23, 1, 1, "W"); for (let y = -36; y <= -30; y++) box(4, y, 1, 1, "K"); box(3, -38, 3, 2, "R");
      }

      function bake() {
        const { LW, SKY } = env;
        still.width = LW; still.height = SKY + LH;
        const g = still.getContext("2d"), box = (x, y, w, h, c) => { g.fillStyle = env.P[c] || c; g.fillRect(Math.round(x), Math.round(y) + SKY, w, h); }, px = (x, y, c) => box(x, y, 1, 1, c);
        const faint = (a, fn) => { g.save(); g.globalAlpha = a; fn(); g.restore(); };
        const disc = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) { const half = Math.floor(Math.sqrt(r * r + r * 0.6 - y * y)); box(cx - half, cy + y, half * 2 + 1, 1, c); } };

        // the sky in flat bands, dithered only where two meet
        const edge = [0.36, 0.62, 0.82].map((f) => Math.round(-SKY + (SKY + 88) * f));
        for (let y = -SKY; y < GROUND; y++) for (let x = 0; x < LW; x++) {
          let i = edge.filter((e) => y >= e).length;
          if (i < 3 && ((edge[i] - y === 1 && (x + y) % 2 === 0) || (edge[i] - y === 3 && x % 4 === 0))) i++;
          px(x, y, C("sky" + i));
        }
        // the milky way: two flat streaks, each pixel painted once
        const streak = (y0, color, alpha, size, seed) => {
          const r = seeded(seed), seen = new Set();
          for (let cx = -10; cx < LW + 10; cx += 9) {
            const cy = y0 - cx * 0.1 + Math.sin(cx * 0.05) * 5 + r() * 5, h = size + Math.floor(r() * 3);
            for (let y = -h; y <= h; y++) for (let x = -h * 2; x <= h * 2; x++) if ((x * x) / 4 + y * y <= h * h) seen.add(Math.round(cy + y) * 1000 + Math.round(cx + x) + 500);
          }
          faint(alpha, () => seen.forEach((k) => { const y = Math.floor(k / 1000), x = k - y * 1000 - 500; if (x >= 0 && x < LW && y < GROUND) px(x, y, color); }));
        };
        streak(20 - SKY * 0.75, C("haze"), 0.2, 6, 3); streak(18 - SKY * 0.75, C("haze2"), 0.16, 3, 4);
        faint(0.12, () => disc(earth.x, earth.y, earth.r + 9, "#8fd8ff")); faint(0.18, () => disc(earth.x, earth.y, earth.r + 4, "#8fd8ff"));

        const ridge = (top, amp, step, seed, name) => {
          const r = seeded(seed), pts = [];
          for (let x = -step; x < LW + step * 2; x += step) pts.push([x + r() * step * 0.4, top - r() * amp]);
          for (let x = 0; x < LW; x++) {
            const i = pts.findIndex((q) => q[0] > x), [x0, y0] = pts[i - 1], [x1, y1] = pts[i], u = (x - x0) / (x1 - x0), y = Math.round(y0 + (y1 - y0) * (u * u * (3 - 2 * u))), rise = y1 < y0;
            box(x, y, 1, GROUND - y, C(name)); box(x, y, 1, rise ? 1 : 2, C(name + "Lit"));
            if (rise) for (let k = 3; k < 12 && y + k < GROUND; k++) if ((x + k) % 2 === 0) px(x, y + k, C(name + "Dark"));
          }
        };
        ridge(74, 17, 21, 6, "far"); ridge(84, 12, 27, 14, "near");
        for (let x = 0; x < LW; x++) { const y = Math.round(87 + Math.sin(x * 0.045 + 1) * 1.6); box(x, y, 1, GROUND - y, C("plain")); px(x, y, C("plainLit")); }

        const crater = (cx, cy, rx, ry, dark) => {
          for (let y = -ry - 1; y <= ry + 1; y++) for (let x = -rx - 2; x <= rx + 2; x++) {
            if ((x / rx) ** 2 + (y / ry) ** 2 <= 1) px(cx + x, cy + y, dark);
            else if ((x / (rx + 2)) ** 2 + (y / (ry + 1)) ** 2 <= 1.02) px(cx + x, cy + y, C("lit"));
          }
        };
        for (const a of aliens) crater(a.x, a.y, 11, 3, C("hole"));
        if (!M.home && !M.home2) crater(Math.round(LW * 0.47), 93, 8, 2, C("hole"));

        const r = seeded(9);
        for (let y = GROUND; y < LH; y++) for (let x = 0; x < LW; x++) {
          const d = y - GROUND;
          px(x, y, d === 0 ? C("lit") : d < 8 || (d === 8 && x % 2) ? C("dust") : d < 15 || (d === 15 && x % 2) || (x + y) % 9 ? C("dust2") : C("dust3"));
        }
        for (let i = 0; i < LW / 5; i++) { const x = Math.floor(r() * LW), y = GROUND + 3 + Math.floor(r() * 15); box(x, y, 2, 1, C("dust3")); px(x, y - 1, C("lit")); }
        for (const [f, y, rx, ry] of [[0.16, 111, 9, 2], [0.62, 114, 12, 2], [0.86, 107, 6, 1]]) crater(Math.round(LW * f), y, rx, ry, C("dust3"));
      }

      /** How far an alien is out of its crater, 0 to 1: up for a while, down for a while, and up at once when greeted. */
      function peek(a, t) {
        if (REDUCED || a.hi > 0) return 1;
        const at = (env.beat(1, 9, t) + a.off + 1) % 9;
        return Math.max(0, Math.min(1, Math.min(at, 6.6 - at) * 5));
      }
      const roverX = () => { if (REDUCED) return rover.a + 8; const span = rover.b - rover.a, u = env.beat(5, span * 2) % (span * 2); return Math.round(rover.a + (u < span ? u : span * 2 - u)); };
      const roverBack = () => !REDUCED && env.beat(5, (rover.b - rover.a) * 2) % ((rover.b - rover.a) * 2) >= rover.b - rover.a;
      const landerLift = () => (lander.hop < 0 ? 0 : Math.round(Math.sin(Math.min(1, lander.hop / 1.8) * Math.PI) * 13));

      function update(dt) {
        earth.spin = Math.max(0, earth.spin - dt); earth.smile = Math.max(0, earth.smile - dt);
        if (!REDUCED) earth.turn = (earth.turn + dt * (1 / 70 + Math.min(1, earth.spin) * 0.9)) % 1;
        if (lander.hop >= 0 && (lander.hop += dt) > 1.8) lander.hop = -1;
        rover.hop = Math.max(0, rover.hop - dt);
        for (const a of aliens) a.hi = Math.max(0, a.hi - dt);
        if (showerT >= 0 && state.t - showerT > 7) showerT = -1;
      }

      function drawEarth(ctx) {
        const step = Math.floor(earth.turn * 160) / 160, want = `${earth.r}:${step}`;
        if (earth.drawn !== want) { paintEarth(globe, earth.r, step); earth.drawn = want; }
        ctx.drawImage(globe, earth.x - earth.r - 1, earth.y - earth.r - 1);
        if (earth.smile <= 0) return;
        for (const s of [-1, 1]) { for (let i = -2; i <= 2; i++) for (let j = 0; j < 2; j++) dot(ctx, earth.x + s * 9 + i, earth.y - 1 + Math.abs(i) + j, "K"); for (let i = -1; i <= 1; i++) for (let j = 0; j < 2; j++) dot(ctx, earth.x + s * 14 + i, earth.y + 5 + j, "p"); }
        for (let i = -4; i <= 4; i++) { const y = earth.y + 8 - Math.floor((i * i) / 6); dot(ctx, earth.x + i, y, "K"); dot(ctx, earth.x + i, y - 1, "K"); }
      }

      /* one falling star: a bright head and a tail that thins out. `u` runs 0 to 1 */
      function meteor(ctx, x0, y0, u, color) {
        const x = x0 - u * 62, y = y0 + u * 31;
        if (y > 66) return;
        for (let k = 0; k < 14; k++) if (k < 9 || k % 2) dot(ctx, x + k, y - k / 2, k < 4 ? "W" : color);
        for (let k = 0; k < 4; k++) dot(ctx, x + k, y - k / 2 + 1, k < 2 ? "W" : color);
      }

      function drawBack(ctx, t) {
        const { LW, SKY } = env;
        ctx.drawImage(still, 0, -SKY);
        for (const s of stars) {
          if (!REDUCED && Math.floor(env.beat(0.7, 6, t) + s.ph) % 6 === 0) continue;
          dot(ctx, s.x, s.y, s.color);
          if (s.big) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(ctx, s.x + i, s.y + j, s.color);
        }
        if (!REDUCED) {
          // in a film one star falls a loop of 8 s or more (live: every 11 s), whole inside it, and the satellite, which takes 38 s to cross, is left out
          const f = env.film, n = Math.floor(t / 11), u = f ? (f.phase * f.span - f.span * 0.3) / 0.9 : (t - n * 11) / 0.9, r = seeded(300 + n);
          if (u >= 0 && u < 1 && (!f || f.span >= 8)) meteor(ctx, LW * (0.45 + r() * 0.6), -SKY + r() * (SKY + 12), u, M.shower[0]);
          if (showerT >= 0 && !f) for (let k = 0; k < 26; k++) {
            const q = seeded(900 + k), v = (t - showerT - q() * 5.4) / 1.1;
            if (v >= 0 && v < 1) meteor(ctx, LW * (0.15 + q() * 1.05), -SKY + q() * (SKY + 26) - 6, v, M.shower[k % M.shower.length]);
          }
          const sx = Math.round(((t * 9) % (LW + 90)) - 14);
          if (sx < LW && !f) draw(ctx, SATELLITE, sx, Math.round(3 - SKY * 0.92));
        }
        drawEarth(ctx);

        // the rover drives along the horizon, then what stands nearer covers it
        const rx = roverX(), ry = 78 - (rover.hop > 0 ? Math.round(Math.sin((rover.hop / 0.5) * Math.PI) * 5) : 0);
        draw(ctx, roverBack() ? ROVER.map((row) => [...row].reverse().join("")) : ROVER, rx, ry);
        aliens.forEach((a) => {
          const show = Math.round(peek(a, t) * ALIEN.length), hop = a.hi > 0 && !REDUCED ? Math.round(Math.abs(Math.sin(a.hi * 7)) * 3) : 0;
          if (!show) return;
          const top = a.y + 2 - show - hop;
          draw(ctx, ALIEN.slice(0, show), a.x - 5, top, { swaps: { a: a.skin, b: a.blush } });
          for (let k = 0; k < hop; k++) for (let x = -3; x <= 3; x++) dot(ctx, a.x + x, a.y + 1 - k, Math.abs(x) === 3 ? "K" : a.skin);
          const hat = M.hat && ALIEN_HATS[M.hat];
          if (hat) draw(ctx, hat, a.x - (hat[0].length >> 1), top + 3 - hat.length);
        });

        // the flag: its cloth ripples away from the pole
        for (let y = -20; y <= 0; y++) dot(ctx, flag.x, flag.y + y, y === -20 ? "Y" : "W");
        const icon = FLAG_ICONS[M.icon];
        const ripple = (x) => (REDUCED ? 0 : Math.round(Math.sin(env.beat(3, env.TAU, t) - x * 0.4) * Math.min(1, x / 6)));
        for (let x = 0; x < 15; x++) for (let y = 0; y < 11; y++) dot(ctx, flag.x + 1 + x, flag.y - 19 + y + ripple(x), y === 10 ? "K" : M.flag);
        icon.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "#") dot(ctx, flag.x + 4 + x, flag.y - 17 + y + ripple(7), M.iconColor || "W"); }));

        // the lander, its engine when it hops, and its bulbs
        const up = landerLift(), ly = lander.y - up;
        if (up > 0) for (let k = 0; k < 9; k++) { const w = Math.max(0, 3 - (k >> 2)); for (let x = -w; x <= w; x++) if ((k + x + Math.floor(t * 20)) % 3) dot(ctx, lander.x + x, ly - 3 + k, k < 3 ? "W" : k < 6 ? "Y" : "O"); }
        ctx.drawImage(craft, lander.x - 16, ly - 40);
        if (M.bulbs) for (let i = 0; i < 7; i++) {
          const color = REDUCED || (Math.floor(t * 2) + i) % 3 ? M.bulbs[i % M.bulbs.length] : "D", x = lander.x - 10 + i * 3, y = ly - 19 + (i % 2);
          for (let k = 0; k < 4; k++) dot(ctx, x + (k & 1), y + (k >> 1), color);
        }

        const heart = (x, y) => { for (const [a, b] of [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1], [1, 2]]) dot(ctx, x + a, y + b, "R"); };
        if (met.has("rover")) heart(rx + 5, ry - 5);
        if (met.has("lander")) heart(lander.x + 11, ly - 32);
        aliens.forEach((a, i) => { if (met.has(i) && peek(a, t) === 1) heart(a.x + 7, a.y - 10); });
      }

      function greet(who, x, y, text) {
        met.add(who);
        floatText(text, x, y, "W");
        if (met.size < 4 || showerT >= 0) return;
        met.clear(); showerT = state.t; sfx.twinkle();
        floatText("ONE GIANT PARTY!", env.LW / 2, 44, "Y");
        burst(env.LW / 2, 40, 30, { colors: M.shower });
      }

      function click(x, y) {
        for (const [i, a] of aliens.entries()) if (inBox(x, y, a.x - 8, a.y - 11, 17, 15)) {
          a.hi = 2.2; tones(i ? [[1047, 0, 0.06], [1319, 0.08, 0.06], [880, 0.16, 0.06], [1568, 0.24, 0.1]] : [[523, 0], [784, 0.12], [659, 0.24, 0.2]], 0.06, i ? "square" : "triangle");
          hearts(a.x, a.y - 14, 2); greet(i, a.x, a.y - 19, a.line);
          return true;
        }
        if (inBox(x, y, lander.x - 9, lander.y - 30, 19, 26)) {
          const line = ["LIFTOFF!", "WHOOSH!", "THE EAGLE HAS LANDED"][lander.taps++ % 3];
          if (lander.hop < 0) { lander.hop = REDUCED ? -1 : 0; sfx.play([{ noise: true, freq: 420, dur: 1.2, vol: 0.12, q: 0.5 }, { freq: 110, dur: 0.9, slide: 120, type: "triangle", vol: 0.08 }]); }
          greet("lander", Math.max(lander.x, 42), lander.y - 48, line);
          return true;
        }
        const rx = roverX();
        if (inBox(x, y, rx, 77, 13, 11)) { rover.hop = 0.5; tones([[1200, 0, 0.05], [1600, 0.08, 0.05], [1200, 0.16, 0.05]], 0.04, "square"); greet("rover", rx + 6, 70, "BEEP BEEP!"); return true; }
        if (Math.hypot(x - earth.x, y - earth.y) < earth.r * 0.55) { // its middle only: it fills much of the sky, and sky taps are a game of the birthday's
          earth.taps++; earth.smile = 3;
          const spin = earth.taps % 3 === 0;
          if (spin) { earth.spin = 2.6; burst(earth.x, earth.y, 24, { colors: ["S", "G", "W"] }); }
          floatText(["HELLO, EARTH!", "HI, MOON!", "WHEEE!"][(earth.taps - 1) % 3], earth.x, earth.y + earth.r + 3, spin ? "Y" : "C", { vy: 4 });
          tones(spin ? [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.3, 0.25]] : [[392, 0, 0.2], [523, 0.16, 0.25]], 0.07);
          return true;
        }
        return false;
      }

      return { layout, bake, update, drawStill: (ctx) => ctx.drawImage(still, 0, -env.SKY), drawBack, drawMid() {}, drawFront() {}, click };
    },
  };
})(window.HB);
