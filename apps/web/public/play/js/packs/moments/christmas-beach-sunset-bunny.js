/* ==========================================================================
   MOMENT: christmas + beach-sunset + bunny  (HERMIT CRAB TREE)
   One combo's own bonus, found by play (never a goal). See birthday-meadow-pup.js
   for the shape; the christmas tree and snowman expose small doors (HB.christmasTree,
   HB.christmasSnowman, occasions/christmas.js) that moments may read.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* Six hermit crabs sidle on the sand. Tap one: the bunny hops over and hangs a bauble on its
     shell. When all six are dressed they gather and stack into a tree, star on top, and walk. */
  const CRAB = [
    ".KKK....",
    "KGGGK.K.",
    "KGLGKKGK",
    "KGGGGGGK",
    ".KRRRRK.",
    "K.K..K.K",
  ];
  const BAUBLE = ["KaK", "KaK"];
  const STAR = [".Y.", "YWY", ".Y."];
  const COLS = ["R", "Y", "S", "p", "O", "B"];
  const note = (f, d, at = 0, vol = 0.08, type = "triangle") => ({ freq: f, dur: d, type, vol, at });
  // pyramid slots from the tree's centre-bottom: 3 on the bottom row, 2, then 1
  const SLOTS = [[-9, 0], [0, 0], [9, 0], [-4, -6], [5, -6], [0, -12]];

  HB.packs.moments["christmas/beach-sunset/bunny"] = {
    id: "crab-tree",
    hint: "Psst... the hermit crabs want some sparkle",
    create(env) {
      const { REDUCED, draw, hero, sfx, burst, banner, say, floatText, hearts, FEET, clamp } = env;
      const CW = 8, CH = 6, Y0 = FEET + 8;
      let crabs = null, phase = "idle", t = 0, target = -1, decorated = 0, cx = 0, walkT = 0;
      const init = () => {
        const L = env.LW;
        crabs = [0.30, 0.38, 0.46, 0.54, 0.62, 0.70].map((f, i) => ({
          x: Math.round(L * f) + (i % 2) * 3, y: Y0 + (i % 3) * 3 - 3, bx: 0, dec: false, ph: i * 1.7, dir: i % 2 ? 1 : -1, sx: 0, sy: 0,
        }));
        crabs.forEach((c) => { c.bx = c.x; });
        cx = Math.round(L * 0.5);
      };
      return {
        layout() { if (!crabs) init(); },
        click(x, y) {
          if (!crabs || phase !== "idle") return false;
          const i = crabs.findIndex((c) => !c.dec && env.inBox(x, y, c.x - 3, c.y - 6, CW + 6, CH + 8));
          if (i < 0) return false;
          target = i; phase = "hop"; t = 0;
          hero.walkTo(crabs[i].x - 16, true);
          sfx.play([note(1319, 0.1), note(1760, 0.14, 0.07)]);
          return true;
        },
        update(dt) {
          if (!crabs) return;
          walkT += dt;
          // idle sidling: a slow shuffle around its own spot
          if (phase === "idle" || phase === "hop") for (const c of crabs) if (!REDUCED && c !== crabs[target]) c.x = c.bx + Math.round(Math.sin(walkT * 0.7 + c.ph) * 3);
          if (phase === "hop") {
            hero.busy(1);
            const c = crabs[target];
            if (Math.abs(hero.x - (c.x - 16)) < 4 || t + 0 > 4) {
              c.dec = true; c.col = COLS[decorated % COLS.length]; decorated++;
              hero.face(1); hero.jump();
              sfx.play([note(2093 + decorated * 120, 0.2), note(3136, 0.2, 0.08, 0.04)]);
              burst(c.x + 4, c.y - 2, 6, { colors: [c.col, "W", "Y"], min: 8, max: 22, up: 12 });
              floatText("PLINK!", c.x + 4, c.y - 10, "Y");
              env.momentFound();
              if (decorated >= crabs.length) { phase = "gather"; t = 0; say("TA-DA!", 1.4); }
              else { phase = "idle"; target = -1; }
            }
            t += dt;
          } else if (phase === "gather") {
            t += dt; hero.busy(1);
            if (t > (REDUCED ? 0 : 2.2)) {
              phase = "tree"; t = 0;
              banner("CRAB TREE!", "G", 2.8);
              sfx.play([1047, 1319, 1568, 2093, 2637].map((f, i) => note(f, 0.35, i * 0.1, 0.09)));
              burst(cx, Y0 - 24, 20, { colors: ["Y", "W", "R", "S", "p"], min: 12, max: 40, up: 14 });
              hearts(hero.headX, hero.y - 4, 3); hero.jump();
            }
          } else if (phase === "tree") {
            t += dt; hero.busy(1);
            if (t > 2.5) hero.busy(0);
          }
        },
        drawMid(ctx, t2) {
          if (!crabs) return;
          const gathering = phase === "gather" || phase === "tree";
          const u = !gathering ? 0 : REDUCED || phase === "tree" ? 1 : clamp(t / 2, 0, 1);
          // the finished tree wobbles slowly left and right along the sand
          const walk = phase === "tree" && !REDUCED ? Math.round(Math.sin(env.beat(0.9, env.TAU, t)) * 22) : 0;
          crabs.forEach((c, i) => {
            const slot = SLOTS[i], tx = cx + walk + slot[0] - 4, ty = Y0 + slot[1];
            const e = u * u * (3 - 2 * u);
            const x = gathering ? c.x + (tx - c.x) * e : c.x, y = gathering ? c.y + (ty - c.y) * e - Math.sin(e * Math.PI) * 6 : c.y;
            const step = !REDUCED && ((Math.floor(t2 * 5 + i) & 1) || phase === "tree" && (Math.floor(t2 * 5) & 1));
            const flip = gathering ? false : c.dir < 0;
            draw(ctx, CRAB, Math.round(x), Math.round(y) - (step && gathering && u < 1 ? 1 : 0), { flip });
            if (c.dec) draw(ctx, BAUBLE, Math.round(x) + 3, Math.round(y) - 2, { swaps: { a: c.col } });
          });
          if (phase === "tree") {
            const sx = cx + walk, sy = Y0 - 17 - (REDUCED ? 0 : Math.floor(t2 * 3) & 1);
            draw(ctx, STAR, sx - 1, sy);
          }
        },
        next() {
          if (!crabs || phase !== "idle") return null;
          const c = crabs.find((k) => !k.dec);
          return c ? [c.x + 4, c.y - 1] : null;
        },
      };
    },
  };
})(window.HB);
