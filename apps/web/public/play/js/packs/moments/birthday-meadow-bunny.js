/* ==========================================================================
   MOMENT: birthday + meadow + bunny   DANDELION WISH
   A patch of dandelion puffs stands in the grass. Each hop through it blows
   one: its seeds drift up and settle in the sky as stars that spell the
   recipient's age (a heart when the card has no age). Blow all six: make a wish.
   (Hook reference: docs/architecture.md, "Combos".)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const PUFF = [
    "..gWg..",
    ".gWWWg.",
    "gWWgWWg",
    "WWgWgWW",
    "gWWWWWg",
    ".gWgWg.",
    "..gKg..",
  ];
  const BARE = ["..D.D..", "...K...", "...K..."];
  const STEM = ["K", "T", "T", "K", "T"];
  const TWINKLE = [1568, 1760, 2093, 2349, 2637].map((freq, i) => ({ freq, dur: 0.09, type: "triangle", vol: 0.09, at: i * 0.06 }));
  const FLUFF = [{ noise: true, freq: 2600, dur: 0.18, vol: 0.12, q: 0.5 }];
  const N = 6;

  HB.packs.moments["birthday/meadow/bunny"] = {
    id: "dandelion-wish",
    hint: "Psst... hop through the dandelions",
    create(env) {
      const { hero, GROUND, FEET, sfx, burst, floatText, banner, draw, dot, REDUCED } = env;
      const topY = () => 3 - env.SKY;                 // the top of the visible sky: the digits sit above the bunting
      let dand = [];                                  // { x, blown, born }
      const seeds = [];                               // { x, y, tx, ty, t, delay, home }
      let cells = [], blownN = 0, found = false, t = 0, hold = 0, wishT = 0;

      // the age as dotted stars: sample the engine font once (3 x 5 cells per glyph)
      function textCells() {
        const age = HB.params && HB.params.age;
        const str = age ? String(age).slice(0, 3) : "♥";
        const c = document.createElement("canvas");
        const w = HB.font.measure(str, 3), h = 15;
        c.width = w; c.height = h;
        const cx = c.getContext("2d");
        HB.font.text(cx, str, 0, 0, { color: "W", outline: null, scale: 3 });
        const px = cx.getImageData(0, 0, w, h).data, out = [];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 40) out.push([x, y]);
        return { cells: out, w };
      }
      const TXT = textCells();

      function layout() {
        const x0 = Math.round(env.LW * 0.14);
        const step = Math.max(12, Math.min(17, Math.floor((env.table.x - 40 - x0) / N)));
        const old = dand;
        dand = Array.from({ length: N }, (_, i) => ({ x: x0 + i * step + (i % 2) * 2, blown: old[i] ? old[i].blown : false, h: 7 + (i * 5) % 4 }));
      }

      function blow(d, k) {
        d.blown = true;
        blownN++;
        if (!found) { found = true; env.momentFound(); }
        sfx.play(FLUFF); sfx.play(TWINKLE.slice(0, 2 + (blownN % 3)));
        const top = FEET - d.h - 6;
        // this puff's share of the star cells, plus loose fluff that just drifts
        const mine = TXT.cells.filter((_, i) => i % N === k);
        const ox = Math.round(env.LW / 2 - TXT.w / 2);
        for (const [cx, cy] of mine) seeds.push({ x: d.x, y: top, tx: ox + cx, ty: topY() + cy, t: 0, delay: Math.random() * 0.4, home: false });
        for (let i = 0; i < 9; i++) seeds.push({ x: d.x + (Math.random() - 0.5) * 5, y: top, vx: (Math.random() - 0.3) * 12, t: 0, delay: Math.random() * 0.3, loose: true, life: 2 + Math.random() });
        burst(d.x, top, 6, { min: 8, max: 25, up: 12, colors: ["W", "g"] });
        if (blownN === N) {
          hold = 8; wishT = 2.4;
          setTimeout(() => { banner("MAKE A WISH!", "Y", 2.6, true); hero.say("WISH!", 1.6); sfx.play(TWINKLE); }, REDUCED ? 100 : 1600);
        }
      }

      env.on("step", (e) => {
        if (e.who !== "hero" || !e.hop) return;
        dand.forEach((d, k) => { if (!d.blown && Math.abs(d.x - e.x) < 11) blow(d, k); });
      });

      HB.packs.moments["birthday/meadow/bunny"].peek = () => ({ blown: blownN, seeds: seeds.length, hold: +hold.toFixed(1) });

      return {
        layout,

        update(dt) {
          t += dt;
          for (let i = seeds.length - 1; i >= 0; i--) {
            const s = seeds[i];
            s.t += dt;
            if (s.t < s.delay) continue;
            const a = s.t - s.delay;
            if (s.loose) { s.y -= 11 * dt; s.x += s.vx * dt + Math.sin(a * 3 + s.x) * 4 * dt; if (a > s.life) seeds.splice(i, 1); continue; }
            if (REDUCED) { s.x = s.tx; s.y = s.ty; s.home = true; continue; }
            const k = Math.min(1, a / 2.4);
            const e = k * k * (3 - 2 * k);
            // rise on a lazy S-curve, then settle into the star's place
            s.px = s.px == null ? s.x : s.px; s.py = s.py == null ? s.y : s.py;
            s.cx = s.px + (s.tx - s.px) * e + Math.sin(a * 4 + s.tx) * 5 * (1 - e);
            s.cy = s.py + (s.ty - s.py) * e - Math.sin(k * Math.PI) * 14;
            s.home = k >= 1;
          }
          if (hold > 0) {
            hold -= dt;
            if (hold <= 0) {
              // the stars twinkle away; the puffs grow back
              for (const s of seeds) if (!s.loose) { burst(s.tx, s.ty, 1, { min: 3, max: 9, colors: ["W", "Y"] }); }
              seeds.length = 0; blownN = 0; dand.forEach((d) => { d.blown = false; });
              sfx.play(TWINKLE.slice(2));
            }
          }
        },

        drawMid(ctx) {
          for (const d of dand) {
            const y = FEET - d.h;
            for (let i = 0; i < d.h; i++) dot(ctx, d.x, FEET - i, i % 4 === 3 ? "K" : "T");
            dot(ctx, d.x - 1, FEET - 2, "L"); dot(ctx, d.x + 1, FEET - 3, "L");
            if (d.blown) draw(ctx, BARE, d.x - 3, y - 2);
            else draw(ctx, PUFF, d.x - 3 + (REDUCED ? 0 : Math.round(Math.sin(t * 1.5 + d.x))), y - 6);
          }
        },

        drawFront(ctx) {
          for (const s of seeds) {
            if (s.t < s.delay) continue;
            if (s.loose) { dot(ctx, s.x, s.y, "W"); dot(ctx, s.x, s.y - 1, "g"); continue; }
            const x = s.home ? s.tx : s.cx, y = s.home ? s.ty : s.cy;
            if (x == null) continue;
            const tw = !REDUCED && s.home && Math.floor(t * 3 + s.tx) % 5 === 0;
            const col = tw ? "Y" : "W";
            dot(ctx, x + 1, y + 1, "P"); dot(ctx, x, y, col); // a soft shadow keeps the white seeds readable on the pale sky
          }
        },

        next() {
          const d = dand.find((q) => !q.blown);
          return d ? [d.x, GROUND + 6] : null;
        },
      };
    },
  };
})(window.HB);
