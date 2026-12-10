/* ==========================================================================
   SCENERY PACK: beach-sunset
   A warm sunset beach: a peach-to-violet sky with streaky clouds, a shy sun
   on the horizon, a violet sea that shimmers, a sailboat, palm trees and
   sand. Gulls drift across the sky and waves lap the shore. The sun has a
   click gag: three taps and it sets in a green flash while a dolphin leaps;
   tap it again and it comes back.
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

  /* Palm tree, 36x46, built from a leaning trunk and seven drooping fronds. Light
     from the top-left: lit edges on top of each frond, shade underneath. */
  function buildPalm() {
    const W = 36, H = 46;
    const px = Array.from({ length: H }, () => Array(W).fill("."));
    const put = (x, y, ch) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < W && y >= 0 && y < H) px[y][x] = ch; };
    const TX = 21, TY = 14;
    // trunk, leaning right, with a dark ring every third row
    for (let y = H - 1; y >= TY; y--) {
      const t = (H - 1 - y) / (H - 1 - TY);
      const cx = 12 + 9 * (t * 0.5 + t * t * 0.5), half = 2 - t * 0.6;
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) put(x, y, y % 3 === 0 || x > cx + 0.4 ? "M" : "Z");
    }
    // fronds: [angle in degrees (0 = right, -90 = up), length, droop]
    const fronds = [[-172, 15, 9], [-135, 13, 5], [-100, 11, 3], [-66, 13, 5], [-28, 15, 9], [12, 11, 10], [168, 11, 10]];
    for (const [deg, len, droop] of fronds) {
      const a = (deg * Math.PI) / 180;
      for (let t = 0; t <= 1; t += 0.02) {
        const x = TX + Math.cos(a) * len * t, y = TY + Math.sin(a) * len * t + droop * t * t, r = 1.5 * (1 - t) + 0.7;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= r * r) put(x + dx, y + dy, "G");
      }
      for (let t = 0; t <= 1; t += 0.02) {
        const x = TX + Math.cos(a) * len * t, y = TY + Math.sin(a) * len * t + droop * t * t, r = 1.5 * (1 - t) + 0.7;
        put(x, y - r, "L");
        put(x, y + r, "X");
        if (t > 0.3 && Math.round(t * 50) % 2 === 0) put(x, y + r + 1, "X"); // drooping leaflets
      }
    }
    put(TX - 1, TY + 2, "Z"); put(TX + 1, TY + 3, "Z"); put(TX, TY + 2, "M"); // coconuts
    // plum outline around everything
    const out = px.map((r) => r.slice());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (px[y][x] !== ".") continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (px[y + dy] || [])[x + dx] && px[y + dy][x + dx] !== ".")) out[y][x] = "K";
    }
    return out.map((r) => r.join(""));
  }
  const PALM = buildPalm();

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

  // ordered-dither matrix for the sky bands and the sand fade
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

  const HORIZON = 62;                               // world y of the sea's far edge
  const shoreY = (x) => 89 + Math.round(1.5 * Math.sin(x * 0.05 + 1) + Math.sin(x * 0.13)); // where the sea meets the sand
  const LEAP_T = 1.6;                               // seconds a dolphin is in the air

  HB.packs.sceneries["beach-sunset"] = {
    id: "beach-sunset",
    sprites: { sun: SUN, gull: GULL, boat: BOAT, palm: PALM, dolphin: DOLPHIN },
    // additions only: the dusk sky and sea, sand, and palm wood and shade
    palette: { V: "#8f74c0", U: "#b98ccf", H: "#8c82cf", E: "#6f68b8", J: "#f8dcae", I: "#e9bf8c", Z: "#c8936f", M: "#a5705a", X: "#4f9a88" },
    skyTop: "V",          // colour of the extra sky rows on tall screens
    label: "palm trees by a sunset sea", // for the stage's screen-reader label
    ground: "sand",       // what a tap on the floor lands on, for hints
    shadow: "I",          // the ground shadow under the character
    tapSpark: "W",        // the specks a tap on the ground kicks up
    hint: "Psst... the sun is about to set",

    create(env) {
      const { draw, dot, rand, pick, seeded, REDUCED } = env;
      let gulls = [];
      const sun = { x: 0, y: HORIZON - 9 };
      let sunClicks = 0, sunSet = false, leapT0 = -Infinity, landed = true;

      /* Called on every resize, after the engine has laid out its own parts.
         Keeps the gulls' places so nothing jumps when the window changes. */
      function layout() {
        const LW = env.LW, SKY = env.SKY;
        sun.x = Math.round(LW * 0.4);
        const r = seeded(9);
        const prev = gulls.map((g) => g.x);
        gulls = Array.from({ length: 3 + Math.round(SKY / 40) }, (_, i) => ({
          x: r() * LW, y: 12 + Math.floor(r() * 34) - Math.floor(r() * SKY * 0.8), vx: (8 + r() * 6) * (i % 2 ? 1 : -1), ph: r() * 6,
        }));
        gulls.forEach((g, i) => { if (prev[i] != null) g.x = prev[i]; }); // no jump on resize
      }

      /* Paints the static background into `b`, an LW x LH 2d context. */
      function bake(b) {
        const { LW, LH, GROUND } = env;
        const r = seeded(42);
        const day = [[0, "V"], [10, "U"], [24, "m"], [38, "R"], [50, "O"], [58, "Y"]];
        const dusk = [[0, "P"], [10, "V"], [24, "U"], [38, "m"], [50, "R"], [58, "O"]];
        const bands = sunSet ? dusk : day;
        const fade = (y, x, list) => { // pick the band colour for row y, dithering across each seam
          let col = list[0][1];
          for (let i = 0; i < list.length; i++) {
            const [by, c] = list[i];
            if (y >= by + 3) col = c;
            else if (y >= by - 3 && i > 0) { col = BAYER[y & 3][x & 3] < ((y - (by - 3)) / 6) * 16 ? c : list[i - 1][1]; break; }
            else break;
          }
          return col;
        };

        // sky
        for (let y = 0; y < HORIZON; y++) for (let x = 0; x < LW; x++) dot(b, x, y, fade(y, x, bands));
        // streaky clouds, each a long row over a shorter shadow row
        for (let i = 0; i < Math.max(5, LW / 40); i++) {
          const y = 14 + Math.floor(r() * 38), len = 12 + Math.floor(r() * 22), x0 = Math.floor(r() * LW) - 6;
          const [top, under] = sunSet ? ["D", "P"] : y < 26 ? ["D", "P"] : y < 42 ? ["p", "m"] : ["Y", "O"];
          for (let k = 0; k < len; k++) dot(b, x0 + k, y, top);
          for (let k = 3; k < len - 4; k++) dot(b, x0 + k, y + 1, under);
        }
        // the first stars, once the sun has set
        if (sunSet) for (let i = 0; i < LW / 5; i++) dot(b, Math.floor(r() * LW), Math.floor(r() * 36), r() < 0.5 ? "W" : "C");

        // sea: peach at the horizon, deepening to violet at the shore
        const sea = sunSet ? [[HORIZON, "m"], [66, "U"], [72, "H"], [80, "E"]] : [[HORIZON, "R"], [65, "m"], [71, "U"], [78, "H"], [84, "E"]];
        for (let x = 0; x < LW; x++) for (let y = HORIZON; y < shoreY(x); y++) dot(b, x, y, fade(y, x, sea));
        for (let i = 0; i < LW / 2; i++) { // still ripples
          const x = Math.floor(r() * LW), y = HORIZON + 3 + Math.floor(r() * 20);
          if (y < shoreY(x) - 2) { dot(b, x, y, y < 72 ? "p" : "U"); dot(b, x + 1, y, y < 72 ? "p" : "U"); }
        }
        draw(b, BOAT, Math.round(LW * 0.72), HORIZON - 6);
        for (let x = 0; x < LW; x++) dot(b, x, HORIZON, sunSet ? "R" : "Y"); // the horizon line

        // sand: wet near the water, dry and dithered to shade at the bottom
        for (let x = 0; x < LW; x++) {
          const sy = shoreY(x);
          for (let y = sy; y < LH; y++) {
            let col = y < sy + 3 ? "I" : "J";
            const d = y - (GROUND + 6);
            if (d >= 0 && col === "J") col = BAYER[y & 3][x & 3] < Math.min(16, d * 3) ? "I" : "J";
            dot(b, x, y, col);
          }
        }
        // glints, shells and little drifts
        for (let i = 0; i < LW / 3; i++) {
          const x = Math.floor(r() * LW), y = shoreY(x) + 4 + Math.floor(r() * 24);
          if (y >= LH - 1) continue;
          const k = r();
          if (k < 0.35) { dot(b, x, y, "W"); dot(b, x + 1, y, "W"); }
          else if (k < 0.55) dot(b, x, y, "Y");
          else if (k < 0.7) { dot(b, x, y, "p"); dot(b, x + 1, y, "m"); } // a shell
          else { dot(b, x, y, "I"); dot(b, x + 1, y, "I"); dot(b, x + 2, y, "I"); }
        }
        // palm trees stand on the sand, at the edges where the party is not
        draw(b, PALM, Math.round(LW * 0.04) - 4, 54);
        draw(b, PALM, Math.round(LW * 0.52), 57, { flip: true });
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
      }

      // behind everything: the sun on the horizon, its halo and its path on the water, the gulls, the leaping dolphin
      function drawBack(ctx, t) {
        const sx = sun.x + 6, sy = sun.y + 6;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, -env.SKY, env.LW, HORIZON + env.SKY);
        ctx.clip(); // the sea hides everything below the horizon
        for (let y = -16; y <= 16; y++) for (let x = -16; x <= 16; x++) {
          const d = Math.hypot(x + 0.5, y + 0.5);
          if (d > 7 && d < 15 && (x + y) % 2 === 0) dot(ctx, sx + x - 0.5, sy + y - 0.5, sunSet ? (d < 11 ? "R" : "m") : d < 10 ? "Y" : d < 13 ? "O" : "R");
        }
        if (!sunSet) {
          const spin = REDUCED ? 0 : t * 0.3;
          for (let k = 0; k < 8; k++) {
            const a = spin + (k * Math.PI) / 4;
            for (let r = 8; r < 11; r++) dot(ctx, sx - 0.5 + Math.cos(a) * r, sy - 0.5 + Math.sin(a) * r, r === 8 ? "Y" : "O");
          }
          draw(ctx, SUN, sun.x, sun.y);
        }
        ctx.restore();

        // its path on the water: short dashes that widen toward you and shimmer
        const beat = REDUCED ? 0 : Math.floor(t * 3);
        for (let y = HORIZON + 2; y < 86; y += 2) {
          const half = 2 + Math.round((y - HORIZON) * 0.4);
          for (let k = -half; k <= half; k++) {
            if ((k * 7 + y * 13 + beat * (y % 3 + 1)) % 5 !== 0) continue;
            dot(ctx, sx + k, y, sunSet ? "p" : Math.abs(k) < half / 2 ? "Y" : "O");
          }
        }

        for (const g of gulls) {
          const frame = REDUCED ? 0 : Math.floor(g.ph * 3) % 2;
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
        const tt = REDUCED ? 0 : t;
        for (let x = 0; x < env.LW; x++) {
          const w = Math.sin(x * 0.09 + tt * 1.2), y = shoreY(x) + Math.round(w * 1.3);
          if ((x + Math.floor(tt * 3)) % 7 < 5) dot(ctx, x, y, "W");
          if (w > 0.4) dot(ctx, x, y - 1, "C");
        }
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

      return { layout, bake, update, drawBack, drawMid, drawFront() {}, click };
    },
  };
})(window.HB);
