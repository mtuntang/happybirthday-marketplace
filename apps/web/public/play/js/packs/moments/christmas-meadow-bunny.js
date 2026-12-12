/* ==========================================================================
   MOMENT: christmas + meadow + bunny  (FROST STARS)
   One combo's own bonus, found by play (never a goal). See birthday-meadow-pup.js
   for the shape; the christmas tree and snowman expose small doors (HB.christmasTree,
   HB.christmasSnowman, occasions/christmas.js) that moments may read.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* A frosty green Christmas: each hop leaves a frost star in the grass. The fifth lifts them all
     into a constellation over the tree. */
  const STAR = [
    "..W..",
    "..C..",
    "WCWCW",
    "..C..",
    "..W..",
  ];
  const STAR_SMALL = [".C.", "CWC", ".C."];
  const NEED = 5;
  // the constellation, from the tree's top-centre: a little zigzag crown
  const SHAPE = [[-24, 14], [-12, 2], [0, 10], [12, -2], [24, 12]];
  const note = (f, d, at = 0, vol = 0.08) => ({ freq: f, dur: d, type: "sine", vol, at });
  const CHIMES = [1568, 1760, 2093, 2349, 2637];

  HB.packs.moments["christmas/meadow/bunny"] = {
    id: "frost-stars",
    hint: "Psst... hop around: the frost likes bunnies",
    create(env) {
      const { REDUCED, draw, dot, hero, sfx, burst, banner, say, floatText, FEET, clamp } = env;
      const stars = [];                    // { x, y, sx, sy, tx, ty, t }
      let phase = "grow", t = 0, lastX = -99, lit = 0;
      const top = () => { const T = HB.christmasTree; const r = T ? T.tree() : { x: 12, y: FEET - 43 }; return [r.x + 16, r.y - 6]; };

      env.on("step", (e) => {
        if (e.who !== "hero" || !e.hop || phase !== "grow") return;
        if (Math.abs(e.x - lastX) < 5) return;
        lastX = e.x;
        const n = stars.length, [cx, cy] = top(), p = SHAPE[n];
        stars.push({ x: e.x, y: FEET - 3, sx: e.x, sy: FEET - 3, tx: cx + p[0], ty: cy + p[1] - 20, t: 0 });
        sfx.play([note(CHIMES[n], 0.4), note(CHIMES[n] * 2, 0.3, 0.08, 0.04)]);
        burst(e.x, FEET - 3, 3, { colors: ["W", "C"], min: 6, max: 16, up: 10 });
        env.momentFound();
        if (stars.length >= NEED) { phase = "rise"; t = 0; hero.busy(3); }
      });
      return {
        update(dt) {
          for (const s of stars) s.t += dt;
          if (phase === "rise") {
            t += dt;
            hero.busy(1);
            if (t > (REDUCED ? 0 : 1.6)) {
              phase = "done";
              banner("FROST STARS!", "C", 2.6);
              say("OOH!", 1.6); hero.face(-1);
              sfx.play([2093, 2637, 3136, 3520].map((f, i) => note(f, 0.5, i * 0.12, 0.09)));
              const [cx, cy] = top();
              burst(cx, cy - 8, 18, { colors: ["W", "C", "S", "Y"], min: 10, max: 38, up: 10 });
            }
          }
          if (phase === "done") lit += dt;
        },
        drawMid(ctx, t2) {
          const rise = phase === "rise" || phase === "done";
          stars.forEach((s, i) => {
            let x = s.sx, y = s.sy;
            if (rise) {
              const u = REDUCED || phase === "done" ? 1 : clamp((t - i * 0.12) / 1.0, 0, 1), e = 1 - Math.pow(1 - u, 3);
              x = s.sx + (s.tx - s.sx) * e; y = s.sy + (s.ty - s.sy) * e;
            }
            const tw = REDUCED ? 0 : Math.floor(t2 * 2 + i) & 1;
            draw(ctx, tw ? STAR : STAR_SMALL, Math.round(x) - (tw || REDUCED ? 2 : 1), Math.round(y) - (tw || REDUCED ? 2 : 1));
            if (!rise) dot(ctx, x + 3, y + 1 + (i & 1), "C");   // a little frost dust beside each star
          });
          if (phase === "done") {                // the lines between them
            for (let i = 0; i < stars.length - 1; i++) {
              const a = stars[i], b = stars[i + 1], n = Math.round(Math.hypot(b.tx - a.tx, b.ty - a.ty));
              for (let k = 2; k < n - 2; k += 2) dot(ctx, a.tx + (b.tx - a.tx) * k / n, a.ty + (b.ty - a.ty) * k / n, k % 4 ? "C" : "W");
            }
          }
        },
        next() {
          if (phase !== "grow") return null;
          // somewhere to hop to, away from where it is
          const L = env.LW, x = hero.x < L / 2 ? hero.x + 60 : hero.x - 60;
          return [clamp(x, 50, L - 40) + 10, FEET - 2];
        },
      };
    },
  };
})(window.HB);
