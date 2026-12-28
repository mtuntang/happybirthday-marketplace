/* ==========================================================================
   MOMENT: birthday + moon + pup   MOON SHOT
   A golf ball waits on a tee. Tap it: the pup knocks it with its nose and it sails off round the
   Earth. It comes back from the other side and bonks the pup on the helmet (the joke), then drops
   into the cup: a hole in one, and the whole Moon cheers.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const TEE = ["KKK", ".W.", ".W."];
  const BALL = ["..KKK..", ".KWWWK.", "KWWgWWK", "KWgWWgK", "KWWWgWK", ".KWgWK.", "..KKK.."];
  const CUP = [".KKKKKKK.", "KPPPPPPPK", ".KKKKKKK."];
  const PENNANT = ["KKKKKK..", "KRRRRRKK", "KRRRRRRK", "KRRRRRKK", "KKKKKK..", "W.......", "W.......", "W.......", "W.......", "W.......", "W.......", "W.......", "W......."];

  HB.packs.moments["birthday/moon/pup"] = {
    id: "moon-shot",
    hint: "Psst... fancy a round of golf?",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, FEET } = env;
      const { earth, aliens } = HB.packs.sceneries.moon.stage;
      const TX = 68, CX = 84, SPOT = TX - 25;
      let ball = null, cup = false, trail = [];
      const kit = HB.moonKit(env, () => { ball = null; cup = false; trail = []; });
      const { after, play, tune, thud } = kit;
      const line = (from, to, rise = 0) => (u) => { const [x0, y0] = from(), [x1, y1] = to(); ball = { x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * rise }; };
      const side = (s) => [earth.x + s * (earth.r + 8), earth.y];
      const helmet = () => [hero.headX, hero.y - 5];

      function swing() {
        hero.jump();
        after(0.25, () => {
          floatText("FORE!", TX + 4, FEET - 22, "Y");
          sfx.play([{ freq: 1800, dur: 0.05, type: "square", vol: 0.08 }, { freq: 500, dur: 0.8, type: "sine", vol: 0.07, slide: 900, at: 0.04 }]);
          burst(TX, FEET - 2, 10, { colors: ["W", "g"], min: 8, max: 26, up: 20 });
          play(1.1, line(() => [TX, FEET - 7], () => side(-1)), orbit);
        });
      }
      function orbit() {
        tune([659, 784, 988, 1175, 1319], { gap: 0.28, vol: 0.05 });
        play(2.6, (u) => { // in front to the right, then round the back
          const a = Math.PI * (1 + u * 3), front = Math.sin(a) < 0;
          ball = { x: earth.x + Math.cos(a) * (earth.r + 8), y: earth.y - Math.sin(a) * 8, behind: !front };
        }, () => play(0.9, line(() => side(1), helmet, 10), bonk));
      }
      function bonk() {
        thud(0.12);
        sfx.play([{ freq: 880, dur: 0.3, type: "sine", vol: 0.1 }, { freq: 1320, dur: 0.3, type: "sine", vol: 0.05 }]);
        floatText("BONK!", hero.headX, hero.y - 16, "W");
        burst(hero.headX, hero.y - 6, 14, { colors: ["Y", "W"], min: 14, max: 36, up: 24 });
        cup = true;
        play(1.1, line(helmet, () => [CX, FEET - 2], 26), sink);
      }
      function sink() {
        ball = null;
        tune([1047, 1319, 1568, 2093]);
        burst(CX, FEET - 6, 28, { colors: ["Y", "p", "S", "L"], min: 14, max: 44, up: 32 });
        banner("HOLE IN ONE!", "Y", 2.6);
        earth.smile = 4; aliens.forEach((a) => { a.hi = 3.5; });
        after(0.4, () => { hero.jump(); hero.say("♥", 2.2); hearts(hero.headX, hero.y - 6, 5); });
        after(3.8, kit.end);
      }

      return {
        click(x, y) {
          if (kit.acting || !inBox(x, y, TX - 7, FEET - 13, 15, 18)) return false;
          sfx.play([{ freq: 1568, dur: 0.08, type: "square", vol: 0.06 }]);
          floatText("TEE TIME!", TX, FEET - 20, "W");
          kit.begin([SPOT], swing);
          return true;
        },
        update(dt) {
          kit.tick(dt);
          if (ball && !REDUCED) trail.push({ ...ball });
          if (trail.length > (ball ? 40 : 0)) trail.shift();
        },
        drawBack(ctx) { if (ball?.behind && Math.abs(ball.x - earth.x) > earth.r) draw(ctx, BALL, ball.x - 3, ball.y - 3); },
        drawMid(ctx) {
          if (cup) { draw(ctx, CUP, CX - 4, FEET - 1); draw(ctx, PENNANT, CX + 1, FEET - 13); }
          draw(ctx, TEE, TX - 1, FEET - 2);
          if (!ball && !cup) draw(ctx, BALL, TX - 3, FEET - 9);
          if (!kit.acting) kit.glint(ctx, TX + 4, FEET - 11);
        },
        drawFront(ctx) {
          trail.forEach((p, i) => { if ((i > 14 || i % 3) && !(p.behind && Math.abs(p.x - earth.x) < earth.r)) for (let k = 0; k < (i > 14 ? 4 : 1); k++) dot(ctx, p.x + (k & 1), p.y + (k >> 1), i > 28 ? "W" : i > 14 ? "Y" : "O"); });
          if (ball && !ball.behind) draw(ctx, BALL, ball.x - 3, ball.y - 3);
        },
        next() { return kit.acting ? null : [TX, FEET - 4]; },
      };
    },
  };
})(window.HB);
