/* ==========================================================================
   MOMENT: christmas + snowy-night + bunny  (CARROT NOSE THIEF)
   One combo's own bonus, found by play (never a goal). See birthday-meadow-pup.js
   for the shape; the christmas tree and snowman expose small doors (HB.christmasTree,
   HB.christmasSnowman, occasions/christmas.js) that moments may read.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* Once the snowman is built, the bunny starts nibbling its carrot nose. Tap the snowman's face to
     put a new one on (three times). Then the bunny brings a carrot of its own, as a sorry. */
  const CARROT = ["..G.", ".GG.", "OOO.", ".OOR", "..R."];
  const CARROT_BIG = ["...GG.", "..GG..", "OOOOO.", ".OOOOR", "...RR."];
  const note = (f, d, at = 0, vol = 0.09, type = "triangle") => ({ freq: f, dur: d, type, vol, at });
  const NOM = [{ noise: true, freq: 1800, dur: 0.05, vol: 0.2, q: 1, type: "bandpass" }, { noise: true, freq: 1500, dur: 0.05, vol: 0.2, q: 1, type: "bandpass", at: 0.09 }, { noise: true, freq: 1700, dur: 0.05, vol: 0.2, q: 1, type: "bandpass", at: 0.18 }];

  HB.packs.moments["christmas/snowy-night/bunny"] = {
    id: "carrot-thief",
    hint: "Psst... guard the snowman's nose",
    create(env) {
      const { REDUCED, draw, dot, hero, sfx, burst, banner, say, floatText, hearts, FEET } = env;
      const S = () => HB.christmasSnowman;
      let phase = "watch", t = 0, eaten = 0, replaced = 0, delay = 0, carry = false;
      const sx = () => S().cx(), faceY = () => S().headTop() + 4;

      const side = () => sx() - 20;                       // the bunny stands left of the snowman, facing it
      function gotoSnowman() { hero.walkTo(side(), true); }
      return {
        update(dt) {
          const sm = S();
          if (!sm || !sm.done()) return;
          t += dt;
          if (phase === "watch" && t > (REDUCED ? 0.5 : 4)) { phase = "sneak"; t = 0; gotoSnowman(); }
          else if (phase === "sneak") {
            hero.busy(1);
            if (Math.abs(hero.x - side()) < 3 || t > 5) {
              hero.face(1); phase = "nibble"; t = 0; hero.jump();
            }
          } else if (phase === "nibble") {
            hero.busy(1);
            if (t > (REDUCED ? 0 : 0.4)) {
              sm.nose = "none"; eaten++; phase = "bare"; t = 0;
              sfx.play(NOM); floatText(["NOM NOM", "NOM!", "NOM NOM NOM"][Math.min(2, eaten - 1)], hero.headX, hero.y - 8, "O");
              burst(sx() + 3, faceY(), 8, { colors: ["O", "R", "O"], min: 8, max: 24, up: 14 });
              say("YUM!", 1.2); env.momentFound();
            }
          } else if (phase === "bare") {
            hero.busy(1);
            if (t > 8) { t = 0; floatText("NO NOSE!", sx(), faceY() - 10, "B", { life: 1.6 }); }
          } else if (phase === "replaced") {
            hero.busy(1);
            if (t > (REDUCED ? 0.5 : 3)) {
              t = 0;
              if (replaced < 3) { phase = "sneak"; gotoSnowman(); }
              else { phase = "fetch"; t = 0; hero.walkTo(2, true); }
            }
          } else if (phase === "fetch") {
            hero.busy(1);
            if (Math.abs(hero.x - 2) < 3 || t > 5) { phase = "return"; t = 0; carry = true; say("SORRY", 1.6); sfx.play([note(784, 0.1), note(988, 0.14, 0.08)]); hero.walkTo(side(), false); }
          } else if (phase === "return") {
            hero.busy(1);
            if (Math.abs(hero.x - side()) < 3 || t > 6) {
              hero.face(1); phase = "gift"; t = 0; hero.jump();
            }
          } else if (phase === "gift") {
            hero.busy(1);
            if (t > (REDUCED ? 0 : 0.5)) {
              carry = false; sm.nose = "big"; phase = "done";
              banner("SORRY CARROT!", "O", 2.8);
              sfx.play([note(1319, 0.2), note(1568, 0.2, 0.1), note(2093, 0.4, 0.2)]);
              hearts(sx(), faceY() - 6, 5); say("♥", 2); hero.busy(0);
              burst(sx(), faceY(), 12, { colors: ["O", "Y", "W", "p"], min: 10, max: 34, up: 14 });
            }
          }
        },
        click(x, y) {
          if (phase !== "bare") return false;
          if (!env.inBox(x, y, sx() - 8, S().headTop() - 2, 16, 14)) return false;
          S().nose = "carrot"; replaced++; phase = "replaced"; t = 0;
          sfx.play([note(988, 0.08), note(1319, 0.12, 0.07)]);
          floatText(["NEW NOSE!", "ANOTHER!", "ONE MORE!"][replaced - 1], sx(), faceY() - 8, "O");
          burst(sx() + 2, faceY(), 5, { colors: ["O", "W"], min: 6, max: 18, up: 10 });
          return true;
        },
        drawFront(ctx) {
          if (carry) {
            const f = hero.facing, mx = Math.round(hero.headX + (f > 0 ? 6 : -9)), my = Math.round(hero.y + 8);
            draw(ctx, CARROT_BIG, mx, my, { flip: f < 0 });
          }
        },
        next() {
          const sm = S();
          if (phase === "bare" && sm) return [sx(), faceY() + 1];
          return null;
        },
      };
    },
  };
})(window.HB);
