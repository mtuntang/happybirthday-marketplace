/* ==========================================================================
   SCENERY PACK: snowy-night
   A quiet snowy night: a navy-to-violet sky with stars, a sleepy moon, snow
   hills with pines and cottages whose windows are lit, a string of fairy
   lights, and snow that falls. The moon has a click gag, like the sun's.
   A scenery may ADD palette keys, never redefine a base one (see packs.js).
   `create(env)` returns this scenery's runtime for one card; `env` is the
   engine's view of the world (sizes, helpers, and the effects it can fire).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* sleepy moon, 12x12: closed eyes, blush, lit from the top-left */
  const MOON = [
    "....KKKK....",
    "..KKWWYYKK..",
    ".KWWYYYYYYOK",
    "KWWYOOYYYYOK",
    "KWYOOYYYYYOK",
    "KYYKKYYKKYOK",
    "KYpYYYYYYpOK",
    "KYYYYKKYYYOK",
    "KYYYYYYYYOOK",
    ".KYYYYYYOOOK",
    "..KKOOOOKK..",
    "....KKKK....",
  ];
  /* secret: the moon puts on a nightcap (drawn over its top) */
  const NIGHTCAP = [
    "......KWK.",
    "....KKRRK.",
    "..KKRRRRK.",
    ".KRRRRRmK.",
    "KWWWWWWWWK",
  ];
  const COTTAGE = [
    "...KK....",
    "..KWWK.K.",
    ".KWWWWKDK",
    "KWWgWWgKK",
    "KKKKKKKKK",
    ".KPPPPPK.",
    ".KPYYPPK.",
    ".KPYYPmK.",
    ".KKKKKKK.",
  ];
  const PINE = [
    "...K...",
    "..KWK..",
    "..KeK..",
    ".KeWeK.",
    ".KeeeK.",
    "KeWeeeK",
    "KeeeeeK",
    "KKKeKKK",
    "...K...",
  ];

  // ordered-dither matrix for the sky bands and the ground fade
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

  HB.packs.sceneries["snowy-night"] = {
    id: "snowy-night",
    sprites: { moon: MOON, nightcap: NIGHTCAP, cottage: COTTAGE, pine: PINE },
    // additions only: the night sky, its far hills and the evergreens
    palette: { n: "#2e2e68", i: "#45428a", v: "#635aa5", u: "#8a7cc4", h: "#574f93", e: "#3f7c86" },
    skyTop: "n",          // colour of the extra sky rows on tall screens
    label: "snowy cottages under a sleepy moon", // for the stage's screen-reader label
    ground: "snow",       // what a tap on the floor lands on, for hints
    shadow: "D",          // the ground shadow under the character
    tapSpark: "S",        // the specks a tap on the ground kicks up
    hint: "Psst... the moon is sleepy",

    create(env) {
      const { draw, dot, rand, seeded, clamp, REDUCED, state } = env;
      let flakes = [], stars = [], lights = [];
      const moon = { x: 0, y: 14 };
      let moonClicks = 0, moonCool = false;

      function wireY(x) {
        const half = env.LW / 2, u = (x - half) / half;
        return Math.round(3 + 13 * (1 - u * u));
      }

      /* Called on every resize, after the engine has laid out its own parts.
         Keeps the flakes' places so nothing jumps when the window changes. */
      function layout() {
        const LW = env.LW, SKY = env.SKY, GROUND = env.GROUND;
        moon.x = Math.round(LW * 0.8); moon.y = 14;

        const r = seeded(11);
        const prev = flakes.map((f) => [f.x, f.y]);
        const count = Math.round(LW / 5) + Math.round(LW / 9);
        flakes = Array.from({ length: count }, (_, i) => ({
          x: r() * LW, y: -SKY + r() * (GROUND + SKY), vy: 6 + r() * 10, ph: r() * 6, sway: 2 + r() * 4,
          near: i % 3 === 0, big: i % 9 === 0,
        }));
        flakes.forEach((f, i) => { if (prev[i]) { f.x = prev[i][0]; f.y = prev[i][1]; } });

        const rs = seeded(5);
        stars = Array.from({ length: 14 }, () => ({ x: Math.floor(rs() * LW), y: 3 + Math.floor(rs() * 40), ph: rs() * 6 }));

        lights = [];
        const cols = ["R", "Y", "G", "S", "p"];
        for (let x = 3, i = 0; x < LW - 3; x += 7, i++) lights.push({ x, y: wireY(x), col: cols[i % cols.length], i });
      }

      /* Paints the static background into `b`, an LW x LH 2d context. */
      function bake(b) {
        const { LW, LH, GROUND } = env;
        const r = seeded(42);

        // sky: navy to violet bands with ordered-dither transitions
        const bands = [[0, "n"], [16, "i"], [36, "v"], [54, "u"], [68, "D"]];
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

        // stars: single pixels, brighter and denser high up
        for (let i = 0; i < LW / 2.2; i++) {
          const x = Math.floor(r() * LW), y = Math.floor(r() * 50);
          dot(b, x, y, y < 22 ? (r() < 0.5 ? "W" : "C") : y < 38 ? "C" : "g");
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
                if (BAYER[(Math.round(base) + k) & 3][x & 3] < 15 - k * 1.6) dot(b, x, Math.round(base) + k, rb.cols[Math.min(2, Math.floor(k / 3))]);
              }
            }
          }
        }

        // far hills with pines and cottages whose windows are lit
        const farY = (x) => Math.round(72 + 4 * Math.sin(x * 0.045 + 0.5) + 2 * Math.sin(x * 0.11));
        for (let x = 0; x < LW; x++) for (let y = farY(x); y < GROUND; y++) dot(b, x, y, y === farY(x) ? "C" : "h");
        for (let i = 0; i < Math.max(2, LW / 70); i++) {
          const hx = Math.floor(14 + r() * (LW - 40));
          draw(b, COTTAGE, hx - 4, farY(hx + 4) - 7);
        }
        for (let i = 0; i < LW / 26; i++) {
          const px = Math.floor(r() * (LW - 8));
          draw(b, PINE, px, farY(px + 3) - 7);
        }
        // near hills, deep snow
        const nearY = (x) => Math.round(84 + 3 * Math.sin(x * 0.06 + 2) + 1.5 * Math.sin(x * 0.17));
        for (let x = 0; x < LW; x++) {
          const ny = nearY(x);
          for (let y = ny; y < GROUND; y++) dot(b, x, y, y === ny ? "C" : y < ny + 3 ? "W" : "g");
        }
        // ground: lit top edge, dithered fade to lavender shade
        for (let y = GROUND; y < LH; y++) {
          for (let x = 0; x < LW; x++) {
            let col = y === GROUND ? "C" : "W";
            const d = y - (GROUND + 8);
            if (d >= 0) col = BAYER[y & 3][x & 3] < Math.min(16, d * 3) ? "g" : "W";
            dot(b, x, y, col);
          }
        }
        // glints and little drifts
        for (let i = 0; i < LW / 3; i++) {
          const x = Math.floor(r() * LW), y = GROUND + 1 + Math.floor(r() * 18);
          if (r() < 0.4) { dot(b, x, y, "C"); dot(b, x + 1, y, "C"); }
          else if (r() < 0.5) dot(b, x, y, "S");
          else { dot(b, x, y, "g"); dot(b, x + 1, y, "g"); dot(b, x + 2, y, "g"); }
        }
        // the string of lights hangs from a wire
        for (let x = 0; x < LW; x++) dot(b, x, wireY(x), "D");
      }

      /* Drift. Only called when the player has not asked for reduced motion. */
      function update(dt) {
        const { LW, SKY, GROUND } = env;
        for (const f of flakes) {
          f.ph += dt;
          f.y += f.vy * dt * (f.near ? 1.5 : 1);
          f.x += Math.cos(f.ph) * f.sway * dt;
          if (f.y > GROUND + 14) { f.y = -SKY - 2; f.x = rand(0, LW); }
          if (f.x < -2) f.x = LW + 1;
          if (f.x > LW + 2) f.x = -1;
        }
      }

      function flake(ctx, f) {
        const x = Math.round(f.x), y = Math.round(f.y);
        if (f.near) {
          dot(ctx, x, y, "W");
          if (f.big) { dot(ctx, x - 1, y, "C"); dot(ctx, x + 1, y, "C"); dot(ctx, x, y - 1, "C"); dot(ctx, x, y + 1, "C"); }
        } else dot(ctx, x, y, "C");
      }

      // behind everything: twinkling stars, the moon in its glow, far snow
      function drawBack(ctx, t) {
        for (const s of stars) {
          const bright = REDUCED || Math.sin(t * 2.2 + s.ph) > 0.2;
          dot(ctx, s.x, s.y, "W");
          if (bright) { dot(ctx, s.x - 1, s.y, "C"); dot(ctx, s.x + 1, s.y, "C"); dot(ctx, s.x, s.y - 1, "C"); dot(ctx, s.x, s.y + 1, "C"); }
        }
        const mx = moon.x + 6, my = moon.y + 6;
        for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) {
          const d = Math.hypot(x + 0.5, y + 0.5);
          if (d > 7 && d < 11.5 && (x + y) % 2 === 0) dot(ctx, mx + x - 0.5, my + y - 0.5, d < 9.2 ? "u" : "v");
        }
        draw(ctx, MOON, moon.x, moon.y);
        if (moonCool) draw(ctx, NIGHTCAP, moon.x + 1, moon.y - 4);
        for (const f of flakes) if (!f.near) flake(ctx, f);
      }

      // the fairy lights: bulbs hang from the wire and twinkle, faster at a party
      function drawMid(ctx, t) {
        const rate = state.partyT > 0 ? 8 : 2;
        for (const l of lights) {
          const on = REDUCED ? l.i % 2 === 0 : Math.floor(t * rate + l.i * 0.7) % 3 !== 0;
          dot(ctx, l.x, l.y + 1, on ? l.col : "g");
          dot(ctx, l.x, l.y + 2, on ? l.col : "D");
          if (on) { dot(ctx, l.x - 1, l.y + 2, "W"); }
        }
      }

      // in front of the party: the snow nearest to you
      function drawFront(ctx) {
        for (const f of flakes) if (f.near) flake(ctx, f);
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
        if (!env.inBox(x, y, moon.x - 3, moon.y - 3, 18, 18)) return false;
        clickMoon();
        return true;
      }

      return { layout, bake, update, drawBack, drawMid, drawFront, click };
    },
  };
})(window.HB);
