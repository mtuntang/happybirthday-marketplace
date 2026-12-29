/* ==========================================================================
   MOMENT: anniversary + moon + bunny   MOON GARDEN
   A seed sleeps under a little glass dome. Tap it: the bunnies sit down to wait. The first thing that
   comes up is a carrot, and it does not last long (the joke). Then two roses grow, one from each side,
   and lean on each other until the whole dome glows and the petals drift out. Hushed.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const POT = ["K".repeat(25), `Kg${"W".repeat(21)}gK`, `.${"K".repeat(23)}.`];
  const TOPS = ["G...G...G", ".GL.G.LG.", "..GLGLG..", "...GGG...", "..KOYOK..", "..KOYOK..", "..KOOOK..", "...KOK..."];
  const BLOOM = ["..KKKKK..", ".KpRRRpK.", "KpRmmRRpK", "KRmRRmRRK", "KRmRmmRRK", "KRRmRRRmK", ".KRRmmmK.", "..KKKKK.."];
  const ROSES = [BLOOM, BLOOM.map((r) => r.replace(/p/g, "W").replace(/R/g, "p"))]; // a red one and a pink one

  HB.packs.moments["anniversary/moon/bunny"] = {
    id: "moon-garden",
    hint: "Psst... something is asleep under the glass",
    create(env) {
      const { REDUCED, draw, dot, inBox, floatText, hearts, burst, state, FEET, sfx } = env;
      const { BOX, plink } = HB.anniversaryKit(env);
      const { earth } = HB.packs.sceneries.moon.stage;
      const tx = () => (env.LW < 200 ? 38 : 172), BASE = FEET - 1, H = 30, HALF = 11, NIGHT = "#1b1240";
      let grow = 0, carrot = 0, dome = 0, petals = false;
      const kit = HB.moonKit(env, () => { grow = 0; carrot = 0; dome = 0; petals = false; });
      const { pn, after, play } = kit;

      function wait() {
        plink(sfx, BOX[0]); plink(sfx, BOX[2], 0.3);
        after(0.9, () => play(1.2, (u) => { carrot = u; }, () => {
          plink(sfx, BOX[4]);
          env.hero.say("?", 1); 
          after(1.1, () => { pn()?.say("!", 1); });
          after(1.9, () => {
            carrot = 0;
            sfx.play([0, 0.12, 0.24].map((at) => ({ noise: true, freq: 1500, dur: 0.05, vol: 0.09, q: 1, at })));
            floatText("CRUNCH", tx() - 10, BASE - H - 8, "O");
            burst(tx(), BASE - 6, 8, { colors: ["O", "G"], min: 6, max: 18, up: 14 });
            after(0.9, () => floatText("...SORRY", tx() - 10, BASE - H - 8, "W"));
            after(2.2, roses);
          });
        }));
      }
      function roses() {
        for (let i = 0; i < 8; i++) plink(sfx, BOX[[0, 2, 1, 3, 2, 4, 3, 5][i]], i * 0.4, 0.07);
        play(3.4, (u) => { grow = u; }, () => {
          play(0.8, (u) => { dome = u; }, () => {
            petals = true;
            [0, 2, 4, 5].forEach((n, i) => plink(sfx, BOX[n], i * 0.14));
            env.hero.say("♥", 2.6); after(0.4, () => pn()?.say("♥", 2.4));
            hearts(tx(), BASE - 28, 5); earth.smile = 4;
            burst(tx(), BASE - 22, 14, { colors: ["p", "m", "W"], min: 6, max: 22, up: 16 });
            after(5, kit.end);
          });
        });
      }
      const wide = (y) => (y > HALF ? HALF : Math.round(HALF * Math.sqrt(1 - ((HALF - y) / (HALF + 0.6)) ** 2))); // half the dome's width, `y` rows from its top
      /* a stem from one side of the pot that bends to the middle: u runs from the soil to the bud */
      const stem = (s, u) => [tx() + s * (7 - 4 * u * u + Math.sin(u * Math.PI) * 1.6), BASE - 1 - u * 17];

      return {
        click(x, y) {
          if (kit.acting || !pn() || !inBox(x, y, tx() - 12, BASE - 12, 25, 18)) return false;
          kit.begin([tx() - 38, tx() + 14], wait);
          plink(sfx, BOX[1]);
          return true;
        },
        update: kit.tick,
        drawMid(ctx) {
          draw(ctx, POT, tx() - 12, BASE);
          for (let y = 0; y < H; y++) { // the air under the glass: a small night of its own, which warms up at the end
            const half = wide(y), warm = grow > 0.3 && y >= H * (1 - (grow - 0.3) / 0.7); // the light rises with the roses
            ctx.save(); ctx.globalAlpha = 0.9; ctx.fillStyle = warm ? dome > 0.5 ? "#c4568a" : "#8a3a78" : NIGHT; ctx.fillRect(tx() - half, BASE - H + y, half * 2 + 1, 1); ctx.restore();
          }
          for (let x = -9; x <= 9; x++) dot(ctx, tx() + x, BASE - 1, x % 3 ? "P" : "D");
          if (!carrot && !grow) { dot(ctx, tx(), BASE - 2, "O"); dot(ctx, tx() + 1, BASE - 2, "Y"); }
          if (carrot) draw(ctx, TOPS.slice(0, Math.ceil(TOPS.length * carrot)), tx() - 4, BASE - 1 - Math.ceil(TOPS.length * carrot));
          if (grow) for (const s of [-1, 1]) {
            for (let k = 0; k <= 24 * grow; k++) { const [x, y] = stem(s, k / 24); dot(ctx, x, y, "G"); if (k === 8 || k === 15) { dot(ctx, x + s, y, "L"); dot(ctx, x + s * 2, y - 1, "L"); } }
            const [x, y] = stem(s, grow);
            if (grow > 0.55) draw(ctx, ROSES[s < 0 ? 0 : 1], x - (s < 0 ? 5 : 3), y - (s < 0 ? 7 : 4), { flip: s > 0 }); else dot(ctx, x, y - 1, "p");
          }
          for (let y = 0; y < H; y++) { // the glass
            const half = wide(y), up = y ? wide(y - 1) : 0;
            for (const e of [-1, 1]) for (let x = Math.min(up, half - 1) + (y ? 1 : 0); x <= half; x++) dot(ctx, tx() + e * x, BASE - H + y, "C");
            if (y > 6 && y < 15) dot(ctx, tx() - half + 3, BASE - H + y, "W");
          }
          if (!kit.acting && pn()) kit.glint(ctx, tx() + 6, BASE - H + 1);
        },
        drawFront(ctx) {
          if (petals && !REDUCED) for (let i = 0; i < 9; i++) { const u = (env.beat(0.22, 1) + i / 9) % 1; dot(ctx, tx() + Math.sin(u * 7 + i) * (6 + u * 16), BASE - 22 - u * 34, i % 3 ? "p" : "m"); dot(ctx, tx() + 1 + Math.sin(u * 7 + i) * (6 + u * 16), BASE - 22 - u * 34, "p"); }
        },
        next() { return kit.acting || !pn() ? null : [tx(), BASE + 1]; },
      };
    },
  };
})(window.HB);
