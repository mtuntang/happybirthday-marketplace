/* ==========================================================================
   MOMENT: christmas + snowy-night + cat  (BEST GIFT IS THE BOX)
   One combo's own bonus, found by play (never a goal). See birthday-meadow-pup.js
   for the shape; the christmas tree and snowman expose small doors (HB.christmasTree,
   HB.christmasSnowman, occasions/christmas.js) that moments may read.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* A big open box stands under the tree. Tap it: the cat climbs in and will not leave (the box
     shuffles along with it). Tap to wrap it: tape, paper, bow. Then it sleeps, a cat-shaped
     present. Tap it again on Christmas morning and the paper bursts: a cat in a bow. */
  const BW = 26;                                   // the box is a little wider than the cat
  const note = (f, d, at = 0, vol = 0.09, type = "triangle") => ({ freq: f, dur: d, type, vol, at });
  const THUMP = [{ noise: true, freq: 260, dur: 0.18, vol: 0.35, q: 0.6, type: "lowpass" }];
  const BOW = [
    "..KK...KK..",
    ".KRRKKKRRK.",
    "KRmRRKRRmRK",
    ".KKKRRRKKK.",
    "...KRRRK...",
  ];
  const EARS = ["K.......K", "KpK...KpK"];

  HB.packs.moments["christmas/snowy-night/cat"] = {
    id: "box-cat",
    hint: "Psst... the cat likes that big box",
    create(env) {
      const { REDUCED, draw, dot, hero, sfx, burst, banner, say, floatText, hearts, FEET, clamp, state } = env;
      let phase = "empty", t = 0, wrap = 0, morning = 0, bowOn = 0, zz = 0;
      const homeX = () => { const T = HB.christmasTree; return (T ? T.tree().x + 33 : 46) + 8; };
      const boxX = () => (phase === "empty" || phase === "walk" ? homeX() : Math.round(hero.x + 12 - BW / 2));
      const H = () => (phase === "wrapped" || phase === "wake" ? 22 : 11);

      function box(ctx, x, h, stage, t2) {
        const y = FEET + 1 - h;
        // body: red paper with a lighter left edge, plum outline
        ctx.fillStyle = env.P.K; ctx.fillRect(x, y, BW, h);
        ctx.fillStyle = env.P.R; ctx.fillRect(x + 1, y + 1, BW - 2, h - 2);
        ctx.fillStyle = env.P.m; ctx.fillRect(x + BW - 4, y + 1, 3, h - 2);
        ctx.fillStyle = env.P.p; ctx.fillRect(x + 1, y + 1, 2, h - 2);
        // ribbon down the middle when wrapped
        if (stage >= 1) { ctx.fillStyle = env.P.G; ctx.fillRect(x + BW / 2 - 1, y + 1, 3, h - 2); ctx.fillStyle = env.P.L; ctx.fillRect(x + BW / 2 - 1, y + 1, 1, h - 2); }
        if (stage >= 2) for (let i = 4; i < BW - 4; i += 5) for (let j = 3; j < h - 2; j += 6) dot(ctx, x + i + (j & 1), y + j, "W");
        // rim
        ctx.fillStyle = env.P.K; ctx.fillRect(x - 1, y, BW + 2, 1);
        if (stage < 3) { ctx.fillStyle = env.P.m; ctx.fillRect(x, y + 1, BW, 1); }
        if (stage >= 3) { draw(ctx, BOW, x + BW / 2 - 5, y - 4); }
      }

      return {
        click(x, y) {
          if (phase === "empty") {
            if (!env.inBox(x, y, homeX() - 1, FEET - 10, BW + 2, 12)) return false;
            phase = "walk"; t = 0; hero.walkTo(homeX() + BW / 2 - 12 - 0); hero.face(1);
            sfx.play([note(988, 0.1), note(1319, 0.14, 0.08)]);
            return true;
          }
          if (phase === "in" || phase === "wrapping") {
            if (!env.inBox(x, y, boxX() - 1, FEET - 24, BW + 2, 26)) return false;
            wrap++;
            sfx.play(wrap >= 3 ? [note(1319, 0.14), note(1760, 0.2, 0.1), note(2349, 0.3, 0.2)] : [note(784 + wrap * 200, 0.08), ...THUMP]);
            floatText(["TAPE!", "PAPER!", "BOW!"][wrap - 1], boxX() + BW / 2, FEET - 24, "Y");
            burst(boxX() + BW / 2, FEET - 14, 5, { colors: ["R", "G", "W"], min: 8, max: 22, up: 12 });
            phase = wrap >= 3 ? "wrapped" : "wrapping"; t = 0;
            if (wrap >= 3) { floatText("MEOW?", boxX() + BW / 2, FEET - 34, "g", { life: 2 }); env.momentFound(); banner("WRAPPED UP!", "Y", 2); }
            return true;
          }
          if (phase === "wrapped") {
            if (!env.inBox(x, y, boxX() - 1, FEET - 26, BW + 2, 28)) return false;
            phase = "wake"; t = 0;
            sfx.play([note(523, 0.2, 0, 0.1), note(659, 0.2, 0.15), note(784, 0.3, 0.3)]);
            return true;
          }
          return false;
        },
        update(dt) {
          t += dt;
          if (phase === "walk") {
            hero.busy(1);
            if (Math.abs(hero.x + 12 - (homeX() + BW / 2)) < 4 || t > 4) {
              phase = "in"; t = 0; hero.face(1);
              sfx.play(THUMP); burst(hero.x + 12, FEET - 6, 8, { colors: ["W", "C", "g"], min: 8, max: 26, up: 14 });
              floatText("MEOW", hero.headX, hero.y - 8, "p"); say("MINE.", 1.6); hero.busy(999);
            }
          } else if (phase === "in" || phase === "wrapping" || phase === "wrapped") {
            hero.busy(2);
            if (phase === "wrapped") {
              zz += dt;
              if (zz > 2.5) { zz = 0; floatText("Z", boxX() + BW / 2 + 4, FEET - 28, "C", { life: 1.6 }); }
            }
            if (phase === "in" && t > 20 && !wrap) { /* it stays as long as you like */ }
          } else if (phase === "wake") {
            hero.busy(2);
            if (t > (REDUCED ? 0.1 : 0.9)) {
              phase = "out"; t = 0; morning = REDUCED ? 3 : 0.01; bowOn = 1;
              const bx = boxX() + BW / 2;
              burst(bx, FEET - 16, 26, { colors: ["R", "G", "W", "Y", "p", "S"], min: 16, max: 56, up: 26 });
              sfx.play([note(1047, 0.2), note(1319, 0.2, 0.1), note(1568, 0.2, 0.2), note(2093, 0.5, 0.3)]);
              banner("CHRISTMAS MORNING!", "Y", 3);
              hero.busy(0); hero.jump(); say("MERRY!", 2); hearts(bx, FEET - 24, 4);
            }
          } else if (phase === "out") {
            if (morning > 0 && morning < 4) morning += dt;
            if (t > 6) { phase = "done"; bowOn = 0; }
          }
        },
        drawMid(ctx, t2) {
          if (phase === "empty" || phase === "walk") {
            box(ctx, homeX(), 11, 0, t2);
            // the lid leans against the box
            draw(ctx, ["KKKKKKKKKKKK", "KRRRRRRRRRRK", "KWWWGGWWWWWK", "KKKKKKKKKKKK"], homeX() + BW + 2, FEET - 3);
          }
        },
        drawFront(ctx, t2) {
          if (phase === "in" || phase === "wrapping" || phase === "wrapped" || phase === "wake") {
            const wob = phase === "wake" && !REDUCED ? (Math.floor(t * 18) & 1 ? 1 : -1) : 0;
            const bx = boxX() + wob;
            if (phase === "wrapped" || phase === "wake") {
              box(ctx, bx, 22, 3, t2);
              draw(ctx, EARS, bx + BW / 2 - 4, FEET - 25);          // a cat-shaped present: two ears on the lid
              dot(ctx, bx + BW / 2 - 3, FEET - 15, "K"); dot(ctx, bx + BW / 2 + 3, FEET - 15, "K");
            } else {
              box(ctx, bx, 11, wrap, t2);
            }
          }
          if (bowOn) draw(ctx, BOW, Math.round(hero.headX) - 5, Math.round(hero.y) - 7);
          if (morning > 0 && morning < 4) {
            const a = Math.min(0.2, morning * 0.2) * (morning > 3 ? 4 - morning : 1);
            ctx.fillStyle = `rgba(255, 214, 150, ${a})`; ctx.fillRect(0, -env.SKY, env.LW, 160);
          }
        },
        next() {
          if (phase === "empty") return [homeX() + 8, FEET - 5];
          if (phase === "in" || phase === "wrapping" || phase === "wrapped") return [boxX() + BW / 2, FEET - 5];
          return null;
        },
      };
    },
  };
})(window.HB);
