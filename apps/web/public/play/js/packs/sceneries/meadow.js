/* ==========================================================================
   SCENERY PACK: meadow
   A sunny pastel meadow: the baked sky, hills, village and grass, plus what
   moves in it (clouds, bunting, butterflies) and the sun with its click gag.
   A scenery may ADD palette keys, never redefine a base one (see packs.js).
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
  /* bunting pennant: b = colour, a = its shade */
  const FLAG = ["bbbbb", ".bbba", ".bba.", "..a.."];
  const BUTTERFLY = [
    ["b.b", "bKb"],
    ["...", "bKb"],
  ];

  // ordered-dither matrix for the sky bands and the ground fade
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

  HB.packs.sceneries.meadow = {
    id: "meadow",
    sprites: { sun: SUN, sunShades: SUN_SHADES, cloud: CLOUD, cloudSmall: CLOUD_SMALL, flag: FLAG, butterfly: BUTTERFLY },
    palette: {},          // extra colours, added to the base palette
    skyTop: "N",          // colour of the extra sky rows on tall screens
    label: "bunting under a smiling sun", // for the stage's screen-reader label
    ground: "grass",      // what a tap on the floor lands on, for hints
    shadow: "T",          // the ground shadow under the character
    tapSpark: "L",        // the specks a tap on the ground kicks up
    hint: "Psst... the sun is ticklish",

    create(env) {
      const { P, draw, dot, rand, pick, seeded, clamp, REDUCED, state } = env;
      let clouds = [], butterflies = [], flags = [];
      const sun = { x: 0, y: 22 };
      let sunClicks = 0, sunCool = false;

      function wireY(x) {
        const half = env.LW / 2, u = (x - half) / half;
        return Math.round(3 + 13 * (1 - u * u));
      }

      /* Called on every resize, after the engine has laid out its own parts.
         Keeps the clouds' x so nothing jumps when the window changes. */
      function layout() {
        const LW = env.LW, SKY = env.SKY;
        sun.x = Math.round(LW * 0.12); sun.y = 22;

        const r = seeded(7);
        const prevX = clouds.map((c) => c.x);
        clouds = Array.from({ length: Math.max(3, Math.round(LW / 55)) + Math.round(SKY / 30) }, (_, i) => ({
          x: r() * LW, y: 6 + Math.floor(r() * 34) - Math.floor(r() * SKY * 0.85), small: i % 2 === 1, speed: 1.5 + r() * 2.5,
        }));
        clouds.forEach((c, i) => { if (prevX[i] != null) c.x = prevX[i]; }); // no jump on resize

        flags = [];
        const flagCols = [["p", "m"], ["Y", "O"], ["S", "B"], ["L", "G"], ["g", "D"]];
        for (let x = 3, i = 0; x < LW - 3; x += 8, i++) flags.push({ x, y: wireY(x + 2), sw: { b: flagCols[i % 5][0], a: flagCols[i % 5][1] }, i });

        if (!butterflies.length)
          butterflies = Array.from({ length: 4 }, (_, i) => ({
            x: rand(0, LW), y: rand(70, 94), ph: rand(0, 6), vx: rand(6, 12) * (i % 2 ? 1 : -1),
            sw: { b: ["p", "Y", "S", "D"][i] },
          }));
      }

      /* Paints the static background into `b`, an LW x LH 2d context. */
      function bake(b) {
        const { LW, LH, GROUND } = env;
        const r = seeded(42);

        // sky: pastel day bands with ordered-dither transitions
        const bands = [[0, "N"], [20, "S"], [44, "C"], [62, "p"], [72, "Y"]];
        for (let y = 0; y < GROUND; y++) {
          for (let x = 0; x < LW; x++) {
            let col = bands[0][1];
            for (let i = 0; i < bands.length; i++) {
              const [by, c] = bands[i];
              if (y >= by + 3) col = c;
              else if (y >= by - 3 && i > 0) {
                const t = (y - (by - 3)) / 6; // 0..1 through the transition
                col = BAYER[y & 3][x & 3] < t * 16 ? c : bands[i - 1][1];
                break;
              } else break;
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

        // far hills + tiny village of pastel cottages
        const farY = (x) => Math.round(72 + 4 * Math.sin(x * 0.045 + 0.5) + 2 * Math.sin(x * 0.11));
        for (let x = 0; x < LW; x++) for (let y = farY(x); y < GROUND; y++) dot(b, x, y, "F");
        for (let i = 0; i < Math.max(2, LW / 60); i++) {
          const hx = Math.floor(10 + r() * (LW - 20)), hy = farY(hx);
          b.fillStyle = P.W;
          b.fillRect(hx - 2, hy - 3, 5, 4);
          b.fillStyle = P[["m", "S", "R"][Math.floor(r() * 3)]];
          b.fillRect(hx - 3, hy - 4, 7, 1);
          b.fillRect(hx - 2, hy - 5, 5, 1);
          b.fillRect(hx - 1, hy - 6, 3, 1);
          dot(b, hx - 1, hy - 2, "S");
          dot(b, hx + 1, hy - 1, "P");
        }
        // near hills
        const nearY = (x) => Math.round(84 + 3 * Math.sin(x * 0.06 + 2) + 1.5 * Math.sin(x * 0.17));
        for (let x = 0; x < LW; x++) {
          const ny = nearY(x);
          for (let y = ny; y < GROUND; y++) dot(b, x, y, y === ny ? "G" : "T");
        }
        // ground: lit top edge, dithered fade to teal
        for (let y = GROUND; y < LH; y++) {
          for (let x = 0; x < LW; x++) {
            let col = y === GROUND ? "L" : "G";
            const d = y - (GROUND + 8);
            if (d >= 0) col = BAYER[y & 3][x & 3] < Math.min(16, d * 3) ? "T" : "G";
            dot(b, x, y, col);
          }
        }
        // grass tufts + flowers
        for (let i = 0; i < LW / 4; i++) {
          const x = Math.floor(r() * LW), y = GROUND + Math.floor(r() * 14);
          if (y === GROUND) { dot(b, x, y - 1, "L"); dot(b, x + 2, y - 1, "L"); }
          else if (r() < 0.25) { dot(b, x, y, pick(["p", "Y", "W"])); dot(b, x, y + 1, "T"); }
          else dot(b, x, y, "L");
        }
        // bunting string
        for (let x = 0; x < LW; x++) dot(b, x, wireY(x), "D");
      }

      /* Drift. Only called when the player has not asked for reduced motion. */
      function update(dt) {
        const LW = env.LW;
        for (const f of butterflies) {
          f.ph += dt;
          f.x += (f.vx + Math.sin(f.ph * 0.8) * 6) * dt;
          f.y += Math.cos(f.ph * 1.7) * 10 * dt;
          if (f.x < -4) f.x = LW + 2;
          if (f.x > LW + 4) f.x = -2;
          f.y = clamp(f.y, 64, 96);
        }
        for (const c of clouds) {
          c.x += c.speed * dt;
          if (c.x > LW + 2) c.x = -18;
        }
      }

      // behind everything: clouds drift, then the sun with slowly turning rays
      function drawBack(ctx, t) {
        for (const c of clouds) draw(ctx, c.small ? CLOUD_SMALL : CLOUD, c.x, c.y);
        const sx = sun.x + 6, sy = sun.y + 6;
        const spin = REDUCED ? 0 : t * 0.4;
        for (let k = 0; k < 8; k++) {
          const a = spin + (k * Math.PI) / 4;
          for (let r = 8; r < 11; r++) dot(ctx, sx - 0.5 + Math.cos(a) * r, sy - 0.5 + Math.sin(a) * r, r === 8 ? "Y" : "O");
        }
        draw(ctx, SUN, sun.x, sun.y);
        if (sunCool) draw(ctx, SUN_SHADES, sun.x, sun.y);
      }

      // bunting: pennants sway; party mode makes them flutter fast
      function drawMid(ctx, t) {
        const flutter = state.partyT > 0 ? 10 : 2;
        for (const f of flags) {
          const sway = REDUCED ? 0 : Math.round(Math.sin(t * flutter + f.i * 0.9) * 0.6);
          draw(ctx, FLAG, f.x + sway, f.y + 1, { swaps: f.sw });
        }
      }

      // in front of the party
      function drawFront(ctx) {
        for (const f of butterflies) {
          const frame = REDUCED ? 0 : Math.floor(f.ph * 6) % 2;
          draw(ctx, BUTTERFLY[frame], f.x, f.y, { swaps: f.sw, flip: f.vx < 0 });
        }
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
