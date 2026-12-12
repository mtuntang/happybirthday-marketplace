/* ==========================================================================
   MOMENT: christmas + meadow + cat  (TREE TOPPER)
   One combo's own bonus, found by play (never a goal). See birthday-meadow-pup.js
   for the shape; the christmas tree and snowman expose small doors (HB.christmasTree,
   HB.christmasSnowman, occasions/christmas.js) that moments may read.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* While you hang baubles the cat bats one off for every two (three times in all). When the tree
     is crowned the cat takes the top spot instead of the star; tap it to swap the star in. It sulks. */
  const TOPPER = [        // a kitten loaf on the tree top, 11 x 9
    "K.K.....K..",
    "KpKK...KpK.",
    "KDDDKKKKDDK",
    "KDKWDDDKWDK",
    "KDDDpWpDDDK",
    "KgDDDDDDDDK",
    "KDDDDDDDDPK",
    ".KDDDDDDPKK",
    "..KKKKKKKK.",
  ];
  const TAIL_A = ["..KK", ".KDK", "KDK.", "KK.."];
  const ORN = ["..Y..", ".KKK.", "KaWaK", "KabbK", ".KKK."];
  const note = (f, d, at = 0, vol = 0.09, type = "triangle") => ({ freq: f, dur: d, type, vol, at });
  const PLINK = [note(2637, 0.1, 0, 0.1), note(1760, 0.2, 0.06, 0.07), note(2349, 0.16, 0.14, 0.05)];
  const MAX_KNOCKS = 3;

  HB.packs.moments["christmas/meadow/cat"] = {
    id: "tree-topper",
    hint: "Psst... the cat is eyeing the tree",
    create(env) {
      const { REDUCED, draw, dot, hero, sfx, burst, banner, say, floatText, hearts, FEET, ground } = env;
      const T = () => HB.christmasTree;
      let knocks = 0, pending = 0, phase = "idle", t = 0, topper = null, sulk = 0;
      const tr = () => T().tree();
      const treeSide = () => tr().x + 33 - 4;       // where the cat stands to reach the boughs

      function bat() {
        const o = T().knock();
        if (!o) return;
        knocks++;
        env.momentFound();
        hero.face(-1); hero.jump(); say("...", 0.8);
        hero.busy(2.5); hero.walkTo(treeSide() + 16);   // step back off the boughs so the next bauble can be hung
        sfx.play(PLINK);
        floatText("PLINK!", o.x, o.y - 6, "Y");
        ground.drop({ sprite: ORN, swaps: o.col, x: o.x - 2, y: o.y - 2, vx: 24, vy: -34, life: 40 });
        burst(o.x, o.y, 5, { colors: ["Y", "W", o.col.a], min: 8, max: 22, up: 10 });
      }
      function startTopper() {
        phase = "climb"; t = 0;
        hero.walkTo(treeSide());
      }
      return {
        update(dt) {
          if (!T()) return;
          // the tree calls back when a bauble is hung and when it is crowned (set once)
          if (!T().afterHang) {
            T().afterHang = () => {
              if (knocks + pending < MAX_KNOCKS && T().hangs % 2 === 0) { pending++; phase = phase === "idle" ? "stalk" : phase; t = 0; hero.walkTo(treeSide()); }
            };
            T().afterCrown = () => { T().holdStar = true; startTopper(); };
          }
          t += dt;
          if (phase === "stalk") {
            hero.busy(1);
            if (Math.abs(hero.x - treeSide()) < 3 || t > 4) { phase = "idle"; if (pending > 0) { pending--; bat(); } }
          } else if (phase === "climb") {
            hero.busy(1);
            if (Math.abs(hero.x - treeSide()) < 3 || t > 4) {
              phase = "leap"; t = 0; hero.face(-1); hero.jump(); say("MEOW!", 1.2);
              sfx.play([note(660, 0.12, 0, 0.1), note(990, 0.2, 0.1, 0.09)]);
            }
          } else if (phase === "leap") {
            hero.busy(1);
            if (t > (REDUCED ? 0 : 0.7)) {
              phase = "perch"; t = 0; topper = true;
              env.momentFound();
              banner("CAT ON TOP!", "Y", 2.4);
              const r = tr();
              burst(r.x + 16, r.y + 2, 14, { colors: ["Y", "W", "p", "S"], min: 10, max: 34, up: 14 });
              hearts(r.x + 16, r.y - 6, 3);
              sfx.play([note(1319, 0.2), note(1568, 0.2, 0.1), note(2093, 0.4, 0.2)]);
            }
          } else if (phase === "swap") {
            hero.busy(1);
            if (sulk > 0 && (sulk -= dt) <= 0) phase = "done";
          }
        },
        click(x, y) {
          if (phase !== "perch" || !topper) return false;
          const r = tr();
          if (!env.inBox(x, y, r.x + 5, r.y - 12, 24, 22)) return false;
          topper = null; phase = "swap"; sulk = 4;
          T().giveStar();
          sfx.play([note(1568, 0.16), note(2093, 0.2, 0.08), note(3136, 0.4, 0.16, 0.07)]);
          burst(r.x + 16, r.y + 2, 12, { colors: ["Y", "W"], min: 10, max: 30, up: 12 });
          banner("STAR IS BACK!", "Y", 2);
          hero.face(1); say("HMPH.", 3);
          floatText("MEOW...", hero.headX, hero.y - 10, "g", { life: 2.4 });
          return true;
        },
        drawFront(ctx, t2) {
          if (!T()) return;
          const r = tr();
          if (phase === "leap" && !REDUCED) {            // the arc up to the top
            const u = Math.min(1, t / 0.7), x0 = hero.headX, y0 = hero.y, x1 = r.x + 16, y1 = r.y - 4;
            draw(ctx, TOPPER, Math.round(x0 + (x1 - x0) * u) - 5, Math.round(y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * 14));
          }
          if (topper && (phase === "perch" || phase === "leap" && REDUCED)) {
            const sway = REDUCED ? 0 : Math.floor(t2 * 1.4) & 1;
            draw(ctx, TOPPER, r.x + 16 - 5, r.y - 6);
            draw(ctx, TAIL_A, r.x + 16 + 5, r.y - 2 + sway, { flip: false });
            if (!REDUCED && (Math.floor(t2 * 0.5) & 1)) dot(ctx, r.x + 16 - 2, r.y - 3, "K");  // a slow blink
          }
        },
        next() {
          if (!T() || phase !== "perch") return null;
          const r = tr();
          return [r.x + 16, r.y - 1];
        },
      };
    },
  };
})(window.HB);
