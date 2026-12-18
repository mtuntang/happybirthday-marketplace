/* ==========================================================================
   MOMENT: christmas + beach-sunset + cat  (LIGHTS TIGHTROPE)
   One combo's own bonus, found by play (never a goal). See birthday-meadow-pup.js
   for the shape; the christmas tree and snowman expose small doors (HB.christmasTree,
   HB.christmasSnowman, occasions/christmas.js) that moments may read.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* A string of lights hangs between the palms. Tap it: a little acrobat of a cat steps out along
     the wire and every bulb it steps on lights up. The last one starts the light chase. */
  const MINI = [
    ["K.K....", "KpKKKKK", "KDKWDDK", "KDDDDDK", ".KDDDDK", ".K.KK.K"],
    ["K.K....", "KpKKKKK", "KDKWDDK", "KDDDDDK", ".KDDDDK", "..KKK.K"],
  ];
  const BULBS = ["R", "Y", "G", "S", "p"];
  const note = (f, d, at = 0, vol = 0.08, type = "triangle") => ({ freq: f, dur: d, type, vol, at });
  const SCALE = [1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637, 3136, 3520];

  HB.packs.moments["christmas/beach-sunset/cat"] = {
    id: "lights-tightrope",
    ownsLights: true,
    hint: "Psst... the string lights look walkable",
    create(env) {
      const { REDUCED, draw, dot, hero, sfx, burst, banner, say, floatText, hearts, FEET, clamp } = env;
      const N = 9;
      let phase = "idle", t = 0, lit = 0, catU = 0, chase = 0, nextBulb = 0;
      const x0 = () => 5, x1 = () => env.LW - 6, Y = 23, SAG = 12;
      const ropeY = (x) => { const u = (x - x0()) / (x1() - x0()); return Math.round(Y + SAG * 4 * u * (1 - u)); };
      const bulbX = (i) => Math.round(x0() + (x1() - x0()) * (i + 0.5) / N);

      return {
        click(x, y) {
          if (phase !== "idle") return false;
          if (x < x0() - 4 || x > x1() + 4 || Math.abs(y - ropeY(x)) > 5) return false;
          phase = "walk"; t = 0; catU = 0; lit = 0;
          sfx.play([note(1319, 0.12), note(1760, 0.18, 0.08)]);
          say("MEOW!", 1.2); hero.face(-1);
          return true;
        },
        update(dt) {
          if (phase === "walk") {
            hero.busy(1);
            t += dt;
            const dur = REDUCED ? 0.01 : 6;
            catU = clamp(t / dur, 0, 1);
            const cx = x0() + (x1() - x0()) * catU;
            hero.walkTo(cx - 12);                       // the cat below follows along, looking up
            while (lit < N && cx >= bulbX(lit) - 1) {
              sfx.play([note(SCALE[lit], 0.22, 0, 0.1), note(SCALE[lit] * 2, 0.2, 0.05, 0.04)]);
              burst(bulbX(lit), ropeY(bulbX(lit)) + 2, 3, { colors: [BULBS[lit % 5], "W", "Y"], min: 6, max: 16, up: 8 });
              lit++;
              env.momentFound();
            }
            if (catU >= 1 && lit >= N) { phase = "chase"; t = 0; banner("LIGHT CHASE!", "Y", 2.6); hero.jump(); hearts(hero.headX, hero.y - 6, 3); sfx.play([1047, 1319, 1568, 2093, 2637].map((f, i) => note(f, 0.3, i * 0.1, 0.09))); }
          } else if (phase === "chase") {
            t += dt; chase += dt;
            if (t > 6) { phase = "done"; }
          }
        },
        drawBack(ctx, t2) {
          if (phase === "gone") return;
          const A = x0(), B = x1();
          for (let x = A; x <= B; x++) dot(ctx, x, ropeY(x), "#3b2f55");
          for (let i = 0; i < N; i++) {
            const bx = bulbX(i), by = ropeY(bx);
            let on = i < lit;
            let col = BULBS[i % 5];
            if (phase === "chase" && !REDUCED) { const head = Math.floor(chase * 8) % (N + 3); on = ((i - head) % (N + 3) + N + 3) % (N + 3) < 4; }
            if (phase === "done") on = (REDUCED || Math.floor(t2 * 1.2 + i) % 3 !== 0);
            if (on) { for (const [gx, gy] of [[-1, 1], [-1, 2], [2, 1], [2, 2], [0, 3], [1, 3], [0, 0], [1, 0]]) dot(ctx, bx + gx, by + gy, "rgba(255,255,255,0.3)"); }
            for (const [gx, gy] of [[0, 1], [1, 1], [0, 2], [1, 2]]) dot(ctx, bx + gx, by + gy, on ? col : "#dc9e9d");
            if (on) dot(ctx, bx, by + 1, "W");
          }
        },
        drawFront(ctx, t2) {
          if (phase === "walk") {
            const cx = x0() + (x1() - x0()) * catU;
            const f = REDUCED ? 0 : Math.floor(t * 6) & 1;
            draw(ctx, MINI[f], Math.round(cx) - 4, ropeY(Math.round(cx)) - 6);
            // tail up for balance
            dot(ctx, cx - 5, ropeY(Math.round(cx)) - 6 - f, "D"); dot(ctx, cx - 5, ropeY(Math.round(cx)) - 7 - f, "D");
          }
        },
        next() {
          return phase === "idle" ? [Math.round(env.LW * 0.5), ropeY(Math.round(env.LW * 0.5)) + 1] : null;
        },
      };
    },
  };
})(window.HB);
