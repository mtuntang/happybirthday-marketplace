/* ==========================================================================
   MOMENT: anniversary + moon + cat   HOLD ON TO ME
   A coil of rope lies in the dust. Tap it: one cat steps on it, trips and floats away with a small
   "oops". The rope runs out, goes tight, and its partner reels it in, so well that their helmets
   bump (the joke). The slack in the rope settles into a heart around them. Hushed.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const COIL = ["...KKKKKKK...", ".KKYOYOYOYKK.", "KYOKKKKKKKOYK", "KOYOYOYOYOYOK", ".KKYOYOYOYKK.", "...KKKKKKK..."];

  HB.packs.moments["anniversary/moon/cat"] = {
    id: "hold-on-to-me",
    hint: "Psst... mind the rope",
    create(env) {
      const { REDUCED, draw, dot, inBox, floatText, hearts, burst, state, FEET, sfx } = env;
      const { BOX, plink } = HB.anniversaryKit(env);
      const { earth } = HB.packs.sceneries.moon.stage;
      const tx = () => (env.LW < 200 ? 40 : 68); // on a phone the milkshake stands in the middle
      let lost = null, rope = null, heart = 0;
      const kit = HB.moonKit(env, () => { lost = null; rope = null; heart = 0; });
      const { pn, after, play, home } = kit, ease = (u) => u * u * (3 - 2 * u);

      function trip() {
        const [x0, y0] = home(0), [px, py] = home(1), x1 = 22, y1 = Math.round(26 - env.SKY * 0.35);
        env.hero.jump();
        floatText("OOPS...", x0, y0 - 24, "W");
        sfx.play([{ freq: 500, dur: 0.9, type: "sine", vol: 0.06, slide: 500 }]);
        after(0.25, () => {
          kit.out(true); rope = { sag: 14 };
          const path = (k, turn) => { lost = { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, turn }; };
          play(3.2, (u) => { path(ease(u), Math.floor(u * 3.99)); rope.sag = 14 * (1 - u); }, () => {
            plink(sfx, BOX[3]); // the rope goes tight
            floatText("GOT YOU!", px, py - 24, "Y");
            let k = 1;
            const tug = (n) => {
              if (!n) { bump(px, py); return; }
              after(0.45, () => { const a = k, b = (n - 1) / 4; plink(sfx, BOX[4 - n], 0, 0.08); play(0.45, (u) => { k = a + (b - a) * ease(u); path(k, 4 - Math.min(4, 5 - n)); rope.sag = Math.sin(u * Math.PI) * 3; }, () => tug(n - 1)); });
            };
            tug(4);
          });
        });
        function bump() {
          kit.out(false); lost = null; rope = null;
          kit.go([tx() - 24, tx() - 1], () => {
            sfx.play([{ freq: 990, dur: 0.3, type: "sine", vol: 0.1 }, { freq: 1485, dur: 0.25, type: "sine", vol: 0.05 }]);
            floatText("BONK", tx(), FEET - 34, "W");
            burst(tx(), FEET - 16, 8, { colors: ["Y", "W"], min: 8, max: 24, up: 16 });
            after(1.1, () => {
              [0, 2, 4, 5].forEach((n, i) => plink(sfx, BOX[n], i * 0.18));
              play(1.6, (u) => { heart = u; }, () => {
                env.hero.say("♥", 2.6); after(0.4, () => pn()?.say("♥", 2.4));
                hearts(tx(), FEET - 30, 4); earth.smile = 4;
                after(4.2, kit.end);
              });
            });
          }, true);
        }
      }
      const strand = (ctx, x, y, i) => { dot(ctx, x, y, i % 4 < 2 ? "Y" : "O"); dot(ctx, x, y + 1, "K"); };

      return {
        click(x, y) {
          if (kit.acting || !pn() || !inBox(x, y, tx() - 8, FEET - 5, 17, 12)) return false;
          kit.begin([tx() - 26, tx() + 10], trip);
          plink(sfx, BOX[1]);
          return true;
        },
        update: kit.tick,
        drawMid(ctx) {
          if (!kit.acting) { draw(ctx, COIL, tx() - 6, FEET - 2); if (pn()) kit.glint(ctx, tx() + 7, FEET - 4); }
          if (!heart) return;
          const n = 360; // the rope as a heart behind the two of them, drawn from the bottom point round
          for (let i = 0; i < n * heart; i++) {
            const a = Math.PI + (i / n) * Math.PI * 2, x = 16 * Math.sin(a) ** 3, y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
            const c = (i >> 3) % 2 ? "O" : "Y";
            for (let k = 0; k < 4; k++) dot(ctx, tx() + x * 2.2 + (k & 1), FEET - 34 + y * 1.75 + (k >> 1), c);
          }
        },
        drawFront(ctx) {
          if (!lost) return;
          const [px, py] = home(1), sway = REDUCED ? 0 : Math.sin(env.beat(2, env.TAU)), n = 70;
          for (let i = 0; i <= n; i++) { const u = i / n; strand(ctx, lost.x + (px - 6 - lost.x) * u, lost.y + 4 + (py + 2 - lost.y - 4) * u + Math.sin(u * Math.PI) * (rope.sag + sway), i); }
          kit.drawPet(ctx, 1, px, py, { flip: true });
          kit.drawPet(ctx, 0, lost.x, lost.y, { turn: lost.turn });
        },
        next() { return kit.acting || !pn() ? null : [tx(), FEET + 1]; },
      };
    },
  };
})(window.HB);
