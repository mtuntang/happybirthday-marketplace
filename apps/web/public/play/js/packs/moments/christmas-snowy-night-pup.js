/* ==========================================================================
   MOMENT: christmas + snowy-night + pup  (REINDEER PUP)
   One combo's own bonus, found by play (never a goal). See birthday-meadow-pup.js
   for the shape; the christmas tree and snowman expose small doors (HB.christmasTree,
   HB.christmasSnowman, occasions/christmas.js) that moments may read.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* After a sleigh flyby, a second sleigh lands on the snow. Tap it: the pup gets antlers and a
     harness, pulls it a lap along the cottages, then it takes off again. */
  const ANTLERS = [
    "K...K..K...K",
    "KK..KKKK..KK",
    ".KK.KYYK.KK.",
    "..KKKYYKKK..",
  ];
  const note = (f, d, at = 0, vol = 0.09) => ({ freq: f, dur: d, type: "triangle", vol, at });
  const BELLS = [2093, 2637, 2349, 3136, 2637].map((f, i) => note(f, 0.1, i * 0.1, 0.07));

  HB.packs.moments["christmas/snowy-night/pup"] = {
    id: "reindeer-pup",
    hint: "Psst... watch for Santa's sleigh",
    create(env) {
      const { REDUCED, draw, dot, hero, sfx, burst, banner, say, floatText, hearts, FEET } = env;
      const SLEIGH = HB.pack.occasion.sprites.flyer, SW = SLEIGH[0].length, SH = SLEIGH.length;
      let phase = "wait", t = 0, x = 0, y = 0, dir = 1, leg = 0, antlers = 0, goal = 0, home = 0;
      const ground = () => FEET - SH + 3;
      const spot = () => { const T = HB.christmasTree; return (T ? T.tree().x + 33 : 46) + 3; };

      function land() { phase = "land"; t = 0; x = spot(); y = -SH - 4; dir = 1; }
      env.on("flyby", (e) => { if (e.phase === "exit" && phase === "wait") land(); });
      const nextGoal = () => {
        const L = env.LW;
        goal = leg === 0 ? L - 40 : leg === 1 ? 4 : home; leg++;
        hero.walkTo(goal, false);
      };
      return {
        update(dt) {
          t += dt;
          if (phase === "land") {
            const u = REDUCED ? 1 : Math.min(1, t / 1.0);
            y = -SH - 4 + (ground() + SH + 4) * (1 - Math.pow(1 - u, 2));
            if (u >= 1) {
              phase = "parked"; t = 0; y = ground();
              sfx.play([{ noise: true, freq: 300, dur: 0.3, vol: 0.4, q: 0.5, type: "lowpass" }, ...BELLS]);
              burst(x + 20, FEET, 14, { colors: ["W", "g", "C"], min: 10, max: 34, up: 14 });
            } else if (!REDUCED && Math.floor(env.beat(20, 2, t)) % 2 === 0) burst(x + 4, y + 8, 1, { colors: ["W", "Y", "C"], min: 4, max: 10, up: 0 });
          } else if (phase === "hitch") {
            hero.busy(1);
            if (Math.abs(hero.x - (x + SW + 2)) < 4 || t > 5) {
              phase = "pull"; t = 0; antlers = 1; leg = 0; home = x;
              sfx.play(BELLS); floatText("JINGLE!", hero.headX, hero.y - 8, "Y"); say("WOOF!", 1.2);
              nextGoal();
            }
          } else if (phase === "pull") {
            hero.busy(1);
            const tx = hero.x + 12 - hero.facing * (SW / 2 + 14) - SW / 2;     // behind the pup, on a rope
            dir = hero.facing || 1;
            x += (tx - x) * Math.min(1, dt * 5);
            if (Math.abs(hero.x - goal) < 4) {
              if (leg >= 3) { phase = "ready"; t = 0; hero.face(1); }
              else nextGoal();
            }
          } else if (phase === "ready") {
            hero.busy(1);
            if (t > 0.5) { phase = "off"; t = 0; banner("REINDEER PUP!", "Y", 2.6); sfx.play([...BELLS, ...BELLS.map((n) => ({ ...n, at: n.at + 0.5 }))]); env.momentFound(); hearts(hero.headX, hero.y - 4, 4); hero.jump(); }
          } else if (phase === "off") {
            if (!REDUCED && Math.floor(env.beat(24, 2, t)) % 2 === 0) burst(x + 4, y + 8, 1, { colors: ["W", "Y", "C", "p"], min: 4, max: 12, up: 0 });
            if (t > 1.4) { phase = "gone"; antlers = 0; }
          }
        },
        click(px, py) {
          if (phase !== "parked") return false;
          if (!env.inBox(px, py, x, y, SW, SH)) return false;
          phase = "hitch"; t = 0;
          if (REDUCED) { antlers = 1; phase = "off"; t = 0; banner("REINDEER PUP!", "Y", 2.6); env.momentFound(); return true; }
          sfx.play(BELLS);
          hero.walkTo(x + SW + 2, true);
          return true;
        },
        drawMid(ctx, t2) {
          if (phase === "wait" || phase === "gone") return;
          let dx = x, dy = y;
          if (phase === "off") { const u = REDUCED ? 1 : Math.min(1, t / 1.4); dx = x + 170 * u * u * dir; dy = y - 90 * u * u; }
          draw(ctx, SLEIGH, Math.round(dx), Math.round(dy), { flip: dir < 0 });
        },
        drawFront(ctx, t2) {
          if (antlers) draw(ctx, ANTLERS, Math.round(hero.headX) - 6, Math.round(hero.y) - 4);
          if (phase === "pull") {
            // the rope from the pup's chest to the sleigh's nose
            const fx = dir > 0 ? x + SW : x, sx = hero.x + (hero.facing > 0 ? 4 : 20), a = Math.min(fx, sx), b = Math.max(fx, sx);
            for (let i = a; i <= b; i += 1) dot(ctx, i, FEET - 5 + (i & 1 ? 0 : 0), "D");
          }
        },
        next() {
          return phase === "parked" ? [x + SW / 2, y + SH / 2] : null;
        },
      };
    },
  };
})(window.HB);
