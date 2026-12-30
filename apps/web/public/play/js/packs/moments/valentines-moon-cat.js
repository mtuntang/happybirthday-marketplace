/* ==========================================================================
   MOMENT: valentines + moon + cat   HELMET KISS
   A heart lamp says "kiss here". Tap it: the cats close their eyes, lean in and... clonk. Clonk again:
   the helmets are in the way (the joke). The lamp takes pity and blows one big heart-shaped bubble
   around the two of them, and it carries them up for a proper cuddle.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const LAMP = [".KKK.KKK.", "KpRRKRRRK", "KpWRRRRmK", "KRRRRRRmK", ".KRRRRmK.", "..KRRmK..", "...KmK...", "....K....", "...KgK...", "...KgK...", "...KgK...", "...KgK...", "...KgK...", "..KKKKK.."];

  HB.packs.moments["valentines/moon/cat"] = {
    id: "helmet-kiss",
    hint: "Psst... the lamp says: kiss here",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET, P } = env;
      const { earth, aliens } = HB.packs.sceneries.moon.stage;
      const TX = 56, HALF = HB.pack.character.height / 2;
      let ride = null;
      const kit = HB.moonKit(env, () => { ride = null; });
      const { pn, after, play, tune } = kit, ease = (u) => u * u * (3 - 2 * u);
      const close = (gap) => [TX - 24 - gap, TX + gap];

      function clonk(n) {
        sfx.play([{ freq: 880 - n * 110, dur: 0.35, type: "sine", vol: 0.13 }, { freq: 1320 - n * 160, dur: 0.3, type: "sine", vol: 0.06 }, { noise: true, freq: 1200, dur: 0.05, vol: 0.1, q: 0.8 }]);
        floatText(n ? "CLONK!!" : "CLONK!", TX, FEET - 34, "Y");
        burst(TX, FEET - 14, 12, { colors: ["Y", "W"], min: 12, max: 34, up: 20 });
        hero.jump(); pn()?.jump();
        after(0.5, () => kit.go(close(12), () => {
          if (!n) { hero.say("?", 0.9); after(0.9, () => kit.go(close(1), () => clonk(1), true)); }
          else { hero.say("...", 1.2); pn()?.say("...", 1.2); after(1.5, () => kit.go(close(4), bubble)); }
        }));
      }
      function bubble() {
        const top = Math.round(FEET - HALF - 34 - env.SKY * 0.25), low = FEET - HALF;
        kit.out(true);
        tune([392, 494, 587, 784, 740, 587, 659, 784, 988, 784], { gap: 0.3, vol: 0.07, dur: 0.4, type: "sine" });
        sfx.play([{ freq: 200, dur: 0.6, type: "sine", vol: 0.08, slide: 500 }]);
        floatText("BLOOP!", TX, FEET - 40, "p");
        ride = { y: low, size: 0.2 };
        play(0.7, (u) => { ride.size = 0.2 + 0.8 * u; }, () => play(2.2, (u) => { ride.y = low + (top - low) * ease(u); }, () => {
          banner("KISS PROOF HELMETS!", "p", 2.8);
          hearts(TX, top - 10, 7); earth.smile = 4; aliens.forEach((a) => { a.hi = 3.5; });
          after(3, () => play(1.8, (u) => { ride.y = top + (low - top) * ease(u); }, () => {
            sfx.play([{ noise: true, freq: 1800, dur: 0.06, vol: 0.12, q: 0.8 }]);
            burst(TX, low, 26, { colors: ["p", "W", "m"], min: 14, max: 42, up: 24 });
            kit.out(false); ride = null;
            hero.say("♥", 1.8); pn()?.say("♥", 1.8);
            after(2, kit.end);
          }));
        }));
      }
      const inHeart = (x, y) => (x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0;

      return {
        click(x, y) {
          if (kit.acting || !pn() || !inBox(x, y, TX - 7, FEET - 12, 15, 18)) return false;
          kit.begin(close(1), () => clonk(0));
          tune([784, 988], { gap: 0.1 });
          return true;
        },
        update: kit.tick,
        drawMid(ctx) { draw(ctx, LAMP, TX - 4, FEET - 11); if (!kit.acting && pn()) kit.glint(ctx, TX + 6, FEET - 12); },
        drawFront(ctx) {
          if (!ride) return;
          const sway = REDUCED ? 0 : Math.sin(env.beat(1.6, env.TAU)) * 2, x = TX + sway, y = Math.round(ride.y), sx = 34 * ride.size, sy = 27 * ride.size, on = (i, j) => inHeart(i / sx, -j / sy);
          ctx.save();
          ctx.fillStyle = P.p; ctx.globalAlpha = 0.28;
          for (let j = -36; j <= 30; j++) for (let i = -42; i <= 42; i++) if (on(i, j)) ctx.fillRect(Math.round(x + i), y - 2 + j, 1, 1);
          ctx.restore();
          kit.drawPet(ctx, 0, x - 12, y); kit.drawPet(ctx, 1, x + 12, y, { flip: true });
          for (let j = -36; j <= 30; j++) for (let i = -42; i <= 42; i++) if (on(i, j) && !(on(i - 1, j) && on(i + 1, j) && on(i, j - 1) && on(i, j + 1))) dot(ctx, x + i, y - 2 + j, i < -10 && j < -8 ? "W" : "p");
        },
        next() { return kit.acting || !pn() ? null : [TX, FEET - 1]; },
      };
    },
  };
})(window.HB);
