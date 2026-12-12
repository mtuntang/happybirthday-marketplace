/* ==========================================================================
   MOMENT: christmas + meadow + pup  (TINSEL ZOOMIES)
   One combo's own bonus, found by play (never a goal). See birthday-meadow-pup.js
   for the shape; the christmas tree and snowman expose small doors (HB.christmasTree,
   HB.christmasSnowman, occasions/christmas.js) that moments may read.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* The garland's loose end lies in the grass. Tug it and the pup grabs it, runs laps round the
     tree, and each lap wraps a band of tinsel on it. Fully wrapped: the lights come on. */
  const COIL = [
    "..KKK....",
    ".KYWYOK..",
    "KOYOKYKK.",
    "KRKKYWYOK",
    ".KKKKKKK.",
  ];
  const BANDS = 4, BAND_ROWS = [31, 25, 19, 13];
  const note = (f, d, at = 0, vol = 0.09) => ({ freq: f, dur: d, type: "triangle", vol, at });
  const CHIME = [2093, 2637, 3136, 2637, 3520].map((f, i) => note(f, 0.28, i * 0.09));
  const TINK = (i) => [note(2349 + i * 260, 0.18), note(3136 + i * 260, 0.22, 0.05, 0.05)];

  HB.packs.moments["christmas/meadow/pup"] = {
    id: "tinsel-zoomies",
    hint: "Psst... something shiny in the grass",
    create(env) {
      const { REDUCED, draw, dot, hero, sfx, burst, banner, say, floatText, hearts, FEET } = env;
      let phase = "idle", wraps = 0, goal = null, t = 0, leg = 0, pull = 0;
      const tree = () => (HB.christmasTree ? HB.christmasTree.tree() : { x: 12, y: FEET - 43 });
      const endX = () => tree().x + 33 + 14;
      const mouth = () => [hero.headX + hero.facing * 6, FEET - 4];

      function wrapOne() {
        wraps++;
        sfx.play(TINK(wraps));
        const tr = tree();
        burst(tr.x + 16, tr.y + BAND_ROWS[wraps - 1], 6, { colors: ["Y", "W", "R", "O"], min: 8, max: 28, up: 12 });
        if (wraps >= BANDS) finish();
      }
      function finish() {
        phase = "done";
        env.momentFound();
        const tr = tree();
        if (HB.christmasTree) HB.christmasTree.lightsOn();
        sfx.play(CHIME);
        banner("LIGHTS ON!", "Y", 2.4);
        burst(tr.x + 16, tr.y + 20, 20, { colors: ["Y", "W", "R", "S", "p"], min: 12, max: 44, up: 14 });
        hero.walkTo(tr.x + 38);
        hero.busy(3);
        hero.jump();
        say("COZY!", 1.8);
        hearts(tr.x + 36, hero.y - 4, 3);
      }
      function nextGoal() {
        // run left of the tree, then back to its right side: two legs make one lap, a lap wraps one band
        const tr = tree();
        goal = leg % 2 === 0 ? 2 : tr.x + 33 - 6;
        hero.walkTo(goal, true);
        leg++;
      }
      return {
        click(x, y) {
          if (phase !== "idle") return false;
          if (!env.inBox(x, y, endX() - 3, FEET - 9, 15, 13)) return false;
          sfx.play([note(1568, 0.1), note(2093, 0.14, 0.07)]);
          floatText("TUG!", endX() + 4, FEET - 12, "Y");
          if (REDUCED) { wraps = BANDS; finish(); return true; }
          phase = "grab"; t = 0;
          hero.walkTo(endX() - 14, true);
          return true;
        },
        update(dt) {
          if (phase === "idle" || phase === "done") return;
          t += dt;
          hero.busy(1);
          // something else (a balloon, a pet) may have turned the pup: send it on its way again
          if ((phase === "run" || phase === "grab") && hero.state === "idle") hero.walkTo(phase === "run" ? goal : endX() - 14, true);
          if (phase === "grab" && Math.abs(hero.x - (endX() - 14)) < 3) {
            phase = "run"; pull = 0; floatText("GRAB!", hero.headX, hero.y - 6, "W"); sfx.play([note(988, 0.08), note(1319, 0.1, 0.06)]);
            nextGoal();
          } else if (phase === "run" && Math.abs(hero.x - goal) < 3) {
            if (leg % 2 === 0) wrapOne(); // came back round the tree's right side: one lap
            if (phase === "run") nextGoal();
          }
        },
        drawMid(ctx) {
          // the loose end, until the pup has it
          if (phase === "idle") {
            draw(ctx, COIL, endX() - 4, FEET - 5);
            if (REDUCED || Math.floor(env.state.t * 2) & 1) dot(ctx, endX() + 2, FEET - 8, "W");
          }
        },
        drawFront(ctx) {
          // tinsel bands on the tree: a slant across each tier (in front: the tree is drawn after drawMid)
          const tr0 = tree(), cx = tr0.x + 16, half = HB.christmasTree ? HB.christmasTree.halfAt : () => 8;
          for (let b = 0; b < wraps; b++) {
            const row = BAND_ROWS[b], hw = Math.max(4, Math.floor(half(row) + 0.5));
            for (let i = -hw; i <= hw; i++) {
              const y = tr0.y + row + Math.round((i / hw) * 2) * (b % 2 ? -1 : 1);
              dot(ctx, cx + i, y, (i + b) & 1 ? "Y" : "R");
              dot(ctx, cx + i, y + 1, (i + b) & 1 ? "O" : "W");
            }
          }
          if (phase !== "run") return;
          // the strand from the tree's foot to the pup's mouth, sagging a little, glittering
          const tr = tree(), [mx, my] = mouth(), sx = tr.x + 20, sy = FEET - 3, n = Math.abs(mx - sx);
          for (let i = 0; i <= n; i++) {
            const u = i / (n || 1), x = Math.round(sx + (mx - sx) * u);
            const y = Math.round(sy + (my - sy) * u + Math.sin(u * Math.PI) * 3);
            dot(ctx, x, y, i % 3 === 0 ? "W" : i % 2 ? "Y" : "R");
          }
        },
        next() {
          return phase === "idle" ? [endX() + 3, FEET - 3] : null;
        },
      };
    },
  };
})(window.HB);
