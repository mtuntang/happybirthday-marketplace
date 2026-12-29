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

  // a flake for the reward print
  const FLAKE = [
    "....KKK....",
    ".KKKWCWKKK.",
    ".KWKKWKKWK.",
    ".KKWKWKWKK.",
    "KKKKWWWKKKK",
    "KCWWWCWWWCK",
    "KKKKWWWKKKK",
    ".KKWKWKWKK.",
    ".KWKKWKKWK.",
    ".KKKWCWKKK.",
    "....KKK....",
  ];
  // and a mitten
  const RED_MITTEN = [
    "..KKKKK..",
    ".KRRRRRK.",
    ".KRWRWRK.",
    ".KRRWRRKK",
    ".KRWRWRRK",
    "KKRRRRRRK",
    ".KRRRRmK.",
    ".KKKKKKK.",
    ".KWWWWgK.",
    ".KKKKKKK.",
  ];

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

  // the six nodes of the constellation heart, relative to its top-left corner (9x8)
  const HEART_NODES = [[0, 2], [2, 0], [4, 2], [6, 0], [8, 2], [4, 7]];

  /* Per-occasion dressing. Pure data: the code below reads it, never branches on ids.
     colours: sky[4] dark->light, far/near hills (+ rim = lit top edge), gnd/gnd2 play ground
     (+ gndRim), shadow under the character, glint (specks), wire, star (cream) / starDim (butter),
     halo (moon ring), starLine (constellation thread).
     decor: "bunting" | "lights" | "fairy"; bulbs colour the lights; glow = warm window spill;
     pineStar = a gold star on some pines; hearts = pink hearts among the stars;
     wonder = one brighter gold star of wonder; constellation = a tiny heart drawn in stars.
     ambient: list of { kind: snow|confetti, per: LW/per far, nearPer: LW/nearPer in front }.
     life: the sky above the village, drawn live for every occasion (see skyLife). Colour names are the
     mood's own or palette keys. `shooting` { every: [min, max] s, tail: colours head->end, pair: a second star
     falls beside the first, tail2 }, `clouds` [rim, body, under], `smoke` { puffs, rise px, colours } from each
     cottage chimney, and the optional extras: `fireworks` { every, colors, radius } and
     `heartChase` (the constellation heart twinkles node by node). */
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
      life: { shooting: { every: [10, 20], tail: ["star", "starDim", "halo"] }, clouds: ["farRim", "halo", "sky3"], smoke: { puffs: 4, rise: 11, colors: ["u", "v"] } },
    },
    birthday: { // a bright little party under the moon: bunting, confetti
      colors: { ...winter, sky0: "#142354", sky1: "#273e82", sky2: "#3260a9", sky3: "#5395cb", far: "#335197", near: "#567fc1" },
      decor: "bunting", bulbs: ["p", "Y", "S", "G", "O", "R"], glow: false, pineStar: false, hearts: 0,
      ambient: [{ kind: "snow", colors: ["snow"], per: 17 }, { kind: "confetti", colors: ["Y", "p", "S", "G", "O", "R"], per: 15, nearPer: 70 }],
      life: { shooting: { every: [10, 20], tail: ["star", "starDim", "halo"] }, clouds: ["farRim", "halo", "sky3"], smoke: { puffs: 4, rise: 11, colors: ["u", "v"] },
        fireworks: { every: [3, 6], colors: ["Y", "p", "W", "G", "O", "R"], radius: [9, 12] } },
    },
    christmas: { // cozy: string lights, warm windows, gold-starred pines, quiet snow
      colors: { ...winter, sky0: "#101b40", sky1: "#182e5c", sky2: "#20547c", sky3: "#397f9c", far: "#26436b", near: "#446c95" },
      decor: "lights", bulbs: ["R", "Y", "G", "R", "Y", "G"], glow: true, pineStar: true, hearts: 0, wonder: true,
      ambient: [{ kind: "snow", colors: ["snow", "snow", "W"], per: 16, nearPer: 60 }],
      life: { shooting: { every: [10, 20], tail: ["star", "starDim", "halo"] }, clouds: ["farRim", "halo", "far"], smoke: { puffs: 5, rise: 14, colors: ["u", "v"] } },
    },
    anniversary: { // violet night with fairy lights and hearts
      colors: { ...winter, sky0: "#241745", sky1: "#392569", sky2: "#59418b", sky3: "#9961a7", far: "#493570", near: "#7262a2", gnd: "#b1b5f3", gnd2: "#959bde", starLine: "#ab96db", heart: "#ff86ad" },
      decor: "fairy", bulbs: ["Y", "W", "p", "Y"], glow: true, pineStar: false, hearts: 2, constellation: true,
      ambient: [
        { kind: "snow", colors: ["snow", "W"], per: 16, nearPer: 66 },
      ],
      life: { shooting: { every: [10, 20], tail: ["star", "starDim", "halo"], pair: true, tail2: ["W", "heart", "starLine"] }, clouds: ["starLine", "near", "sky3"],
        smoke: { puffs: 4, rise: 12, colors: ["u", "v"] }, heartChase: true },
    },
    valentines: {
      colors: { ...winter, heart: "#ff5a5f", starLine: "#ffb0c0", sky0: "#0f1848", sky1: "#1f3180", sky2: "#4560b8", sky3: "#ff9f8a", far: "#2a3a88", near: "#4a68b4", gnd: "#c2dcff", gnd2: "#98bcf2", shadow: "#47629e" },
      decor: "fairy", bulbs: ["R", "W", "p", "W"], glow: true, pineStar: false, hearts: 2, constellation: true,
      ambient: [{ kind: "snow", colors: ["snow", "W"], per: 16, nearPer: 60 }],
      life: { shooting: { every: [8, 16], tail: ["star", "starDim", "halo"], pair: true, tail2: ["W", "heart", "starLine"] }, clouds: ["farRim", "near", "far"], smoke: { puffs: 4, rise: 12, colors: ["u", "v"] }, heartChase: true },
    },
  };

  const key = (mood, name) => `sn-${mood}-${name}`;
  const PALETTE = { u: "#dfe2f6", v: "#aab0e0", e: "#21627a", "sn-print": "#4a68ad", "sn-wonder": "#ffe590", "sn-cocoa": "#8a5240" }; // sprite keys; the ramps below are per mood
  for (const [id, m] of Object.entries(MOODS)) for (const [name, hex] of Object.entries(m.colors)) PALETTE[key(id, name)] = hex;

  /* ---- THE SKY ABOVE THE VILLAGE: the night is never a still picture. Thin clouds drift past the moon, a
     shooting star falls every 10-20 s, and smoke curls up from the cottage chimneys, for every occasion. What an
     occasion adds is data (mood.life): far-off fireworks, a second shooting star
     and a heart of stars that twinkles node by node. All of it runs on the clock and a seeded stream (so a
     card plays the same way twice), is drawn behind the party, and never takes a tap. Anything that crosses
     the sky steps aside while the flyby is on screen, and the whole sky is a still frame under REDUCED.
     Counts follow how much sky there is: a phone's tall sky gets more clouds than a desktop's short one.
     `G` is the scenery's geometry (moon, chimneys, the heart, boxes to keep clear); layout() keeps it current. ---- */
  function skyLife(env, life, col, G) {
    const { REDUCED, dot } = env;
    const LIMIT = 44; // the far ridge starts near here: the sky layer stops above it
    // the wire and the flags hang across the top: whatever flies behind them is hidden there
    const put = (ctx, x, y, c) => {
      x = Math.round(x); y = Math.round(y);
      const w = G.wireY(x);
      if (y < LIMIT && !(y >= w && y <= w + 3)) dot(ctx, x, y, c);
    };
    let jet = null; // while the flyby is on screen: the row it flies on
    env.on("flyby", (e) => { jet = e.phase === "exit" ? null : { y: e.y }; });
    const clash = (y) => jet !== null && Math.abs(jet.y - y) < 22;

    /* an endless list of events at seeded, spaced-out times: `at(t)` is the latest one that has begun */
    function timeline(seed, [lo, hi], first, make) {
      const rnd = env.seeded(seed), ev = [{ t0: first, ...make(rnd) }];
      return (t) => {
        while (ev[ev.length - 1].t0 <= t) ev.push({ t0: ev[ev.length - 1].t0 + lo + rnd() * (hi - lo), ...make(rnd) });
        let i = ev.length - 2;
        while (i >= 0 && ev[i].t0 > t) i--;
        return i >= 0 ? ev[i] : null;
      };
    }
    const shotAt = life.shooting && timeline(7101, life.shooting.every, 5, (r) => ({ u: 0.12 + 0.46 * r(), v: r(), dir: r() < 0.5 ? -1 : 1 }));
    const boomAt = life.fireworks && timeline(7211, life.fireworks.every, 2, (r) => ({ u: r(), v: r(), hue: r(), size: r(), spin: r() }));

    // cloud: [start across, row (a sky row 0-1, or a row beside the moon), length, drift px/s]
    const CLOUDS = [
      { u: 0.66, moon: 2, len: 34, speed: 3.4 }, { u: 0.12, moon: 10, len: 26, speed: 2.2 },
      { u: 0.10, v: 0.18, len: 30, speed: 1.5 }, { u: 0.55, v: 0.40, len: 36, speed: 2.6 }, { u: 0.82, v: 0.08, len: 24, speed: 1.9 },
      { u: 0.30, v: 0.62, len: 28, speed: 1.2 }, { u: 0.70, v: 0.30, len: 30, speed: 2.9 }, { u: 0.40, v: 0.85, len: 32, speed: 1.7 },
    ];
    const [cRim, cBody, cUnder] = (life.clouds || []).map(col);

    /* a shooting star's straight path, or null when it would cross the moon, the heart or the star of wonder */
    function path(ev, spread) {
      const LW = env.LW, top = -env.SKY + 2, moon = G.moon;
      const x0 = ev.u * LW, y0 = top + 2 + ev.v * (26 - top - 2);
      let run = ev.dir * 34;
      if (run > 0) run = Math.min(run, Math.max(8, moon.x - 8 - x0)); // heading for the moon: fall short of it
      const dx = run, dy = Math.abs(run) * 0.55;
      for (let k = 0; k <= 8; k++) {
        const x = x0 + (dx * k) / 8, y = y0 + (dy * k) / 8;
        if (G.avoid.some((a) => x >= a[0] - spread && x <= a[2] + spread && y >= a[1] - spread && y <= a[3] + spread)) return null;
      }
      return { x0, y0, dx, dy };
    }
    const FALL = 0.9; // seconds a star takes to fall
    function shoot(ctx, ev, now, o, tail) {
      const age = now - ev.t0 - o.delay;
      if (age < 0 || age > FALL) return;
      const pa = path(ev, o.spread);
      if (!pa || clash(pa.y0 + pa.dy / 2)) return;
      const p = age / FALL, L = Math.hypot(pa.dx, pa.dy), ux = pa.dx / L, uy = pa.dy / L;
      const hx = pa.x0 + o.dx + pa.dx * p, hy = pa.y0 + o.dy + pa.dy * p;
      const n = Math.round(o.tail * (1 - 0.7 * Math.max(0, (p - 0.7) / 0.3)));
      put(ctx, hx, hy, "W");
      for (let i = 1; i <= n; i++) {
        if (i > 6 && i % 2) continue; // the far end of the tail is a dotted line
        put(ctx, hx - ux * i, hy - uy * i, i < 2 ? "W" : tail[i < 5 ? 0 : i < 8 ? 1 : 2]);
      }
    }

    /* a far-off firework: a spark climbs, bursts in a ring that opens, sags and goes out */
    function boom(ctx, ev, now) {
      const f = life.fireworks, age = now - ev.t0;
      if (age > 2.2) return;
      const LW = env.LW, top = -env.SKY + 2, moon = G.moon;
      const R = Math.round(f.radius[0] + ev.size * (f.radius[1] - f.radius[0]));
      // rows 27-36 on a short sky; on a tall one the rows above the flags as well
      const upper = Math.max(0, -4 - (top + R + 2)), yy = ev.v * (upper + 9);
      const y = yy < upper ? top + R + 2 + yy : 27 + (yy - upper);
      let x = R + 2 + ev.u * (LW - 2 * R - 4);
      if (Math.hypot(x - moon.x - 6, y - moon.y - 6) < R + 14) x = LW - x;
      if (Math.hypot(x - moon.x - 6, y - moon.y - 6) < R + 14) return;
      const c = col(f.colors[Math.floor(ev.hue * f.colors.length)]);
      if (age < 0.45) { // the spark
        const sy = y + (1 - age / 0.45) * 16;
        put(ctx, x, sy, "W"); put(ctx, x, sy + 2, col("starDim")); put(ctx, x, sy + 3, col("halo"));
        return;
      }
      const b = age - 0.45, open = Math.min(1, b / 0.5), r = R * (1 - (1 - open) * (1 - open)), sag = Math.max(0, b - 0.5) ** 2 * 7;
      if (b < 0.7) { // the burst lights the sky around it: a flat disc, one step fainter as it opens
        ctx.save();
        ctx.globalAlpha = b < 0.2 ? 0.3 : b < 0.45 ? 0.2 : 0.1;
        const g = Math.round(r) + 2;
        for (let gy = -g; gy <= g; gy++) for (let gx = -g; gx <= g; gx++) if (gx * gx + gy * gy <= g * g) put(ctx, x + gx, y + gy, c);
        ctx.restore();
      }
      if (b < 0.25) for (let gy = -2; gy <= 2; gy++) for (let gx = -2; gx <= 2; gx++) if (Math.abs(gx) + Math.abs(gy) <= 2) put(ctx, x + gx, y + gy, "W");
      const rays = 12, fading = b > 1.3;
      for (let k = 0; k < rays; k++) {
        if (fading && (k + Math.floor(b * 10)) % 2) continue; // going out: the sparks blink, still in colour
        const a = (k / rays) * Math.PI * 2 + ev.spin, dx = Math.cos(a), dy = Math.sin(a);
        const hx = Math.round(x + dx * r), hy = Math.round(y + dy * r + sag);
        put(ctx, hx, hy, open < 1 ? "W" : c); // a fat spark at the tip, white-hot while it flies
        if (!fading) { put(ctx, hx + 1, hy, c); put(ctx, hx, hy + 1, c); put(ctx, hx + 1, hy + 1, c); }
        put(ctx, x + dx * r * 0.7, y + dy * r * 0.7 + sag, c); // its tail
        if (!fading) put(ctx, x + dx * r * 0.45, y + dy * r * 0.45 + sag, c);
      }
    }

    return function drawSky(ctx, t) {
      const LW = env.LW, SKY = env.SKY, moon = G.moon, f = env.film;
      const beats = (rate, cycle) => (REDUCED ? 0 : env.beat(rate, cycle, t)); // time in a unit that comes round, and still in a still frame
      if (!REDUCED) { // what crosses the sky: nothing, in a still frame
        if (f) { // in a film each one falls whole inside the loop: a burst every 4.5 s or more, a shooting star in a loop of 8 s or more
          const now = f.phase * f.span;
          if (boomAt) for (let k = 0, m = Math.floor(f.span / 4.5); k < m; k++) boom(ctx, { ...boomAt(30 * (k + 1)), t0: ((k + 0.2) * f.span) / m }, now);
          if (shotAt && f.span >= 8) {
            const ev = { ...shotAt(30), t0: f.span * 0.3 }, s = life.shooting;
            shoot(ctx, ev, now, { delay: 0, dx: 0, dy: 0, tail: 10, spread: s.pair ? 10 : 2 }, s.tail.map(col));
            if (s.pair) shoot(ctx, ev, now, { delay: 0.14, dx: 8, dy: -3, tail: 8, spread: 10 }, s.tail2.map(col));
          }
        } else {
          if (boomAt) { const ev = boomAt(t); if (ev) boom(ctx, ev, t); }
          if (shotAt) {
            const ev = shotAt(t), s = life.shooting;
            if (ev) {
              shoot(ctx, ev, t, { delay: 0, dx: 0, dy: 0, tail: 10, spread: s.pair ? 10 : 2 }, s.tail.map(col));
              if (s.pair) shoot(ctx, ev, t, { delay: 0.14, dx: 8, dy: -3, tail: 8, spread: 10 }, s.tail2.map(col));
            }
          }
        }
      }
      // clouds: two thin ones go past the moon, more drift over the rest of a tall sky
      const top = -SKY + 2, free = Math.min(CLOUDS.length - 2, 1 + Math.round(SKY / 26));
      for (let i = 0; i < 2 + free; i++) {
        const c = CLOUDS[i], y = Math.round(c.moon !== undefined ? moon.y + c.moon : top + 4 + c.v * (34 - top - 4));
        const span = LW + c.len * 2, x = Math.round((((c.u * LW + beats(c.speed, span)) % span) + span) % span) - c.len;
        const putc = (px, py, c2) => { if (!G.keep.some((a) => px >= a[0] && px <= a[2] && py >= a[1] && py <= a[3])) put(ctx, px, py, c2); }; // a cloud goes behind the heart and the star of wonder
        for (let k = 0; k < c.len; k++) { // a low swell: one row at the ends, two above, three at the crown; the top pixel catches the moon
          const rise = k < c.len * 0.18 || k >= c.len * 0.82 ? 0 : k >= c.len * 0.38 && k < c.len * 0.62 ? 2 : 1;
          for (let h = 0; h <= rise; h++) putc(x + k, y - h, h === rise ? cRim : cBody);
          if (k >= 3 && k < c.len - 5 && k % 2) putc(x + k, y + 1, cUnder);
        }
      }
      // the heart of stars twinkles node by node
      if (life.heartChase && G.heart && !REDUCED) {
        const N = HEART_NODES, k = Math.floor(beats(2.4, HEART_NODES.length + 2)) % (N.length + 2), hx = G.heart.x, hy = G.heart.y;
        if (k > 0 && k <= N.length) dot(ctx, hx + N[k - 1][0], hy + N[k - 1][1], col("starDim"));
        if (k < N.length) {
          const [nx, ny] = N[k];
          for (const [ax, ay] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) dot(ctx, hx + nx + ax, hy + ny + ay, col("star"));
        }
      }
      // smoke curling up from every chimney, drifting the way the wind leans
      const sm = life.smoke, [s0, s1] = sm.colors.map(col);
      for (const ch of G.chimneys) {
        for (let i = 0; i < sm.puffs; i++) {
          const u = (((beats(0.3, 1) + i / sm.puffs + ch.x * 0.37) % 1) + 1) % 1;
          if (u > 0.9 && i % 2) continue;
          const x = Math.round(ch.x + u * 3 + Math.sin(beats(1.3, env.TAU) + i * 2.1 + ch.x) * 1.5 * u), y = Math.round(ch.y - u * sm.rise);
          dot(ctx, x, y, u < 0.5 ? s0 : s1);
          if (u < 0.5) { dot(ctx, x + 1, y, s0); dot(ctx, x, y + 1, s0); dot(ctx, x + 1, y + 1, s1); } // a fat puff that thins as it climbs
          else if (u < 0.75) dot(ctx, x + 1, y, s1);
        }
      }
    };
  }

  HB.packs.sceneries["snowy-night"] = {
    id: "snowy-night",
    sprites: { moon: MOON, nightcap: NIGHTCAP, cottage: COTTAGE, pine: PINE },
    // stickers on the corners of the reward print (js/print.js)
    print: { stickers: [{ sprite: FLAKE }, { sprite: RED_MITTEN }] },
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
      const G = { moon, chimneys: [], heart: null, keep: [], avoid: [], wireY: (x) => wireY(x) }; // what the sky layer needs to know about the scenery
      const drawSky = skyLife(env, M.life, col, G);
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
        const N = HEART_NODES;
        for (let k = 0; k < N.length; k++) {
          const a = N[k], b = N[(k + 1) % N.length], n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
          for (let i = 1; i < n; i++) dot(ctx, ox + Math.round(a[0] + ((b[0] - a[0]) * i) / n), oy + Math.round(a[1] + ((b[1] - a[1]) * i) / n), C("starLine"));
        }
        for (const [nx, ny] of N) dot(ctx, ox + nx, oy + ny, C("star"));
        for (const [nx, ny] of [[2, 0], [6, 0]]) { dot(ctx, ox + nx - 1, oy + ny, C("starDim")); dot(ctx, ox + nx + 1, oy + ny, C("starDim")); }
      }

      const farY = (x) => Math.round(72 + 4 * Math.sin(x * 0.045 + 0.5) + 2 * Math.sin(x * 0.11));
      /* where the cottages stand on the far hills: the baked ones and the chimneys' smoke both read this */
      function cottageSpots() {
        const tableEdge = env.table ? env.table.x - 4 : env.LW;
        return [0.4, 0.62, 0.87].map((f, i) => Math.round(env.LW * f + (i - 1) * 3)).filter((hx) => hx + 4 < tableEdge);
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

        // what the sky layer steers clear of, and where it starts: the moon, the heart, the star of wonder, the chimneys
        G.keep = keepOut;
        G.avoid = keepOut.concat([[moon.x - 6, moon.y - 6, moon.x + 16, moon.y + 16]]);
        const heart = extras.find((e) => !e.size);
        G.heart = heart ? { x: heart.x, y: heart.y } : null;
        G.chimneys = cottageSpots().map((hx) => ({ x: hx + 3, y: farY(hx + 4) - 7 }));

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
        for (let x = 0; x < LW; x++) for (let y = farY(x); y < GROUND; y++) dot(b, x, y, y === farY(x) ? C("farRim") : C("far"));
        // The taller cakes reach the ridge. Leave their candles a clear sky.
        const tableEdge = env.table ? env.table.x - 4 : LW;
        cottageSpots().forEach((hx) => {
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

      /* In a film (see party.js, section 9) the snow falls at about its live pace and comes back to where it began. A flake that
         fell the whole height in a short loop would race, so the fall is cut into `size` equal stretches: a chain is one flake
         seen `size` times, a stretch apart, and each of them falls to where the next one began. A flake leaves at the bottom
         and comes in at the top, out of sight; it sways on whole rounds and drifts a little sideways from one stretch to the next. */
      let kept = null, chains = null;
      function film(on) {
        if (!on) { if (kept) { parts.length = kept.length; parts.forEach((p, k) => Object.assign(p, kept[k])); } kept = chains = null; return; }
        if (REDUCED) { if (!kept) kept = parts.map((p) => ({ ...p })); return; }
        const f = env.film, top = -env.SKY - 2, height = env.LH + 2 - top;
        if (!kept) {
          kept = parts.map((p) => ({ ...p }));
          chains = [];
          const classes = new Map();
          kept.forEach((p, k) => { const key = `${p.kind}${p.near}`; classes.set(key, [...(classes.get(key) || []), k]); });
          let seed = 31;
          for (const list of classes.values()) {
            const pace = list.reduce((sum, k) => sum + kept[k].vy, 0) / list.length;
            const size = Math.max(1, Math.round(height / (pace * f.span))), per = Math.max(Math.round(list.length / size), Math.round(env.LW / 30));
            const r = seeded(seed++), pool = list.map((k) => parts[k]);
            for (let j = 0; j < per; j++) {
              const proto = kept[list[j % list.length]], members = [];
              for (let c = 0; c < size; c++) members.push(pool.length ? pool.shift() : parts[parts.push({ ...proto }) - 1]);
              chains.push({ proto, members, gap: height / size, x0: ((j + r()) * env.LW) / per, y0: r() * height, u: members.map((_, c) => (c ? r() * 12 - 6 : 0)) });
            }
            for (const spare of pool) spare.y = -999; // more flakes than the film needs: the rest wait out of sight
          }
        }
        const sway = env.beat(1, env.TAU);
        for (const { proto, members, gap, x0, y0, u } of chains) {
          members.forEach((p, c) => {
            p.col = proto.col; p.ph = proto.ph + sway;
            p.y = top + ((((y0 + (c + f.phase) * gap) % height) + height) % height);
            p.x = x0 + u[c] + (u[(c + 1) % u.length] - u[c]) * f.phase + proto.sway * (Math.sin(p.ph) - Math.sin(proto.ph));
          });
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
        for (const s of stars) if (s.tw) drawStar(ctx, s, REDUCED || Math.floor(env.beat(0.8, 4, t) + s.ph) % 4 !== 0);
        const mx = moon.x + 6, my = moon.y + 6;
        for (let y = -13; y <= 13; y++) for (let x = -13; x <= 13; x++) {
          const d = Math.hypot(x + 0.5, y + 0.5);
          if (d > 10 && d < 12 && x < 3 && (x + y) % 2 === 0) dot(ctx, mx + x, my + y, C("halo"));
        }
        draw(ctx, MOON, mx - 9, my - 9);
        drawSky(ctx, t);
        if (moonCool) draw(ctx, NIGHTCAP, mx - 7, my - 12);
        for (const p of parts) if (!p.near) particle(ctx, p, t);
      }

      // the lights: bulbs hang from the wire and twinkle gently (a bit faster at a party)
      function drawMid(ctx, t) {
        if (M.decor === "bunting") return; // flags are baked
        const rate = state.partyT > 0 ? 4 : 1.2;
        for (const l of bulbs) {
          const on = REDUCED ? l.i % 2 === 0 : Math.floor(env.beat(rate, 3, t) + l.i * 0.7) % 3 !== 0;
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

      return { layout, bake, update, drawBack, drawMid, drawFront, click, film };
    },
  };
})(window.HB);
