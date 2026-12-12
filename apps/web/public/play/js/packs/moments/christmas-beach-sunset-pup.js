/* ==========================================================================
   MOMENT: christmas + beach-sunset + pup  (SURFING SANTA)
   One combo's own bonus, found by play (never a goal). See birthday-meadow-pup.js
   for the shape; the christmas tree and snowman expose small doors (HB.christmasTree,
   HB.christmasSnowman, occasions/christmas.js) that moments may read.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* A present lid has washed up in the foam. Tap it: the pup hops on and surfs the waterline, and a
     big wave sprays glitter. (The pup already wears the Santa hat.) */
  const LID = [
    "KKKKKKKKKKKKKK",
    "KRRRWRRRRRRRRK",
    "KmmmGGGGGGmmmK",
    "KKKKKKKKKKKKKK",
  ];
  const note = (f, d, at = 0, vol = 0.09, type = "triangle") => ({ freq: f, dur: d, type, vol, at });
  const SPLASH = [{ noise: true, freq: 2200, dur: 0.5, vol: 0.25, q: 0.4, type: "highpass" }, note(1568, 0.2, 0.05, 0.06), note(2093, 0.25, 0.12, 0.05), note(2637, 0.3, 0.2, 0.05)];
  const WHEE = [{ noise: true, freq: 3000, dur: 0.25, vol: 0.07, q: 0.5, type: "highpass" }];

  HB.packs.moments["christmas/beach-sunset/pup"] = {
    id: "surfing-santa",
    hint: "Psst... something washed up in the foam",
    create(env) {
      const { REDUCED, draw, dot, hero, sfx, burst, banner, say, floatText, hearts, FEET, clamp } = env;
      let phase = "float", t = 0, leg = 0, goal = 0, spray = 0;
      const lidX = () => Math.round(env.LW * 0.46);
      const lidY = (t2) => 86 + (REDUCED ? 0 : Math.round(Math.sin(t2 * 1.3)));
      const wet = () => 89;                            // the foam line

      function nextLeg() {
        const L = env.LW;
        goal = leg === 0 ? L - 34 : leg === 1 ? 6 : leg === 2 ? L - 60 : Math.round(L * 0.46) - 6; leg++;
        hero.walkTo(goal, true);
      }
      return {
        click(x, y) {
          if (phase !== "float") return false;
          if (!env.inBox(x, y, lidX() - 3, 80, 20, 14)) return false;
          if (REDUCED) { env.momentFound(); phase = "done"; banner("SURFS UP, SANTA!", "Y", 2.6); return true; }
          phase = "go"; t = 0; hero.walkTo(lidX() - 5, true);
          sfx.play([note(988, 0.1), note(1319, 0.14, 0.07)]);
          return true;
        },
        update(dt) {
          t += dt;
          // a sleigh flyby or a pet can stop the pup mid-run: send it on again
          if ((phase === "go" || phase === "ride") && hero.state === "idle") hero.walkTo(phase === "go" ? lidX() - 5 : goal, true);
          if (phase === "go") {
            hero.busy(1);
            if (Math.abs(hero.x - (lidX() - 5)) < 4 || t > 4) { phase = "ride"; t = 0; leg = 0; hero.jump(); say("WHEEE!", 1.6); sfx.play(WHEE); nextLeg(); }
          } else if (phase === "ride") {
            hero.busy(1);
            spray += dt;
            if (spray > 0.07) { spray = 0; burst(hero.x + 12 - hero.facing * 10, FEET + 2, 1, { colors: ["W", "C", "Y"], min: 6, max: 16, up: 18 }); }
            if (Math.abs(hero.x - goal) < 4) {
              if (leg >= 4) { phase = "wave"; t = 0; hero.face(-1); }
              else nextLeg();
            }
          } else if (phase === "wave") {
            hero.busy(1);
            if (t > 0.7) {
              phase = "done"; t = 0; env.momentFound();
              banner("SURFS UP, SANTA!", "Y", 2.8);
              sfx.play(SPLASH);
              burst(hero.x + 12, FEET - 4, 34, { colors: ["Y", "W", "p", "C", "S", "O"], min: 14, max: 56, up: 34 });
              hero.jump(); hearts(hero.headX, hero.y - 4, 3);
            }
          } else if (phase === "done") {
            if (t > 3) phase = "gone";
          }
        },
        drawMid(ctx, t2) {
          if (phase === "float") {
            const y = lidY(t2);
            draw(ctx, LID, lidX(), y);
            // foam ripples round it
            for (let i = -2; i < 18; i += 2) dot(ctx, lidX() + i, y + 4 + ((i >> 1) & 1), (i >> 1) & 1 ? "W" : "C");
            if (REDUCED || Math.floor(t2 * 2) & 1) dot(ctx, lidX() + 4, y - 2, "W");
          }
        },
        drawFront(ctx, t2) {
          if (phase === "ride" || phase === "wave") {
            // the lid under the pup's paws, and a curl of foam pushed ahead of it
            const x = Math.round(hero.x + 12 - 7);
            draw(ctx, LID, x, FEET - 2);
            const f = hero.facing || 1, fx = x + (f > 0 ? 16 : -3);
            for (let i = 0; i < 5; i++) dot(ctx, fx + f * i * 0, FEET + 1 - i, i % 2 ? "W" : "C");
            for (let i = -8; i < 20; i += 2) dot(ctx, x + i, FEET + 3 + ((i >> 1) & 1), (i >> 1) & 1 ? "W" : "C");
          }
        },
        next() {
          return phase === "float" ? [lidX() + 7, 85] : null;
        },
      };
    },
  };
})(window.HB);
