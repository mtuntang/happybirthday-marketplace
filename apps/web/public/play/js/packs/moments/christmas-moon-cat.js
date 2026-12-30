/* ==========================================================================
   MOMENT: christmas + moon + cat   THE BIGGEST BAUBLE
   A gold star sits on the ground. Tap it: the cat bats it straight up and it comes straight down on
   the cat's helmet (the joke). The second swat sends it all the way to the Earth, which turns into
   the biggest bauble there is, with a cap, a string and a garland.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const STAR = ["....K....", "...KYK...", "KKKYYYKKK", "KYYWYYYYK", ".KYYYYYK.", ".KYYYYYK.", "KYYYKYYYK", "KKKK.KKKK"];
  const CAP = ["..KKK..", ".KY.YK.", "KKKKKKK", "KYWYYOK", "KYWYYOK", "KKKKKKK"];
  const BELLS = [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659];
  const LIGHTS = ["R", "Y", "p", "W"];

  HB.packs.moments["christmas/moon/cat"] = {
    id: "biggest-bauble",
    hint: "Psst... that star looks very swat-able",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET } = env;
      const { earth, aliens } = HB.packs.sceneries.moon.stage;
      const TX = 70, SPOT = TX - 27, REST = FEET - 4;
      let star = null, bauble = 0;
      const kit = HB.moonKit(env, () => { star = null; bauble = 0; });
      const { after, play, tune } = kit;
      const whack = (vol) => sfx.play([{ noise: true, freq: 900, dur: 0.09, vol, q: 0.7 }, { freq: 700, dur: 0.3, type: "sine", vol: 0.07, slide: 700 }]);

      function first() {
        star = { x: TX, y: REST };
        after(0.3, () => {
          hero.jump(); whack(0.12); floatText("SWAT!", TX, FEET - 22, "Y");
          play(1.3, (u) => { star = { x: TX + (hero.headX - TX) * u, y: REST - Math.sin(u * Math.PI) * 64 - (REST - hero.y + 5) * u }; }, () => {
            sfx.play([{ freq: 1100, dur: 0.25, type: "sine", vol: 0.12 }, { freq: 1650, dur: 0.2, type: "sine", vol: 0.06 }]);
            floatText("CLONK!", hero.headX, hero.y - 20, "W");
            burst(hero.headX, hero.y - 6, 12, { colors: ["Y", "W"], min: 12, max: 32, up: 22 });
            const x0 = hero.headX;
            play(0.6, (u) => { star = { x: x0 + (TX - x0) * u, y: hero.y - 5 + (REST - hero.y + 5) * u * u - Math.sin(u * Math.PI) * 8 }; }, () => { hero.say("...", 1.2); after(1.5, second); });
          });
        });
      }
      function second() {
        hero.jump(); whack(0.18); floatText("SWAT!!!", TX, FEET - 22, "R");
        const y1 = () => earth.y - earth.r - 11;
        play(1.5, (u) => { const k = u * (2 - u); star = { x: TX + (earth.x - TX) * u, y: REST + (y1() - REST) * k }; }, () => {
          bauble = 0.01;
          sfx.twinkle();
          burst(earth.x, y1(), 30, { colors: ["Y", "W", "R", "G"], min: 16, max: 50, up: 20 });
          play(1.2, (u) => { bauble = Math.max(0.01, u); }, () => {
            tune(BELLS, { gap: 0.2, vol: 0.08 });
            banner("BIGGEST BAUBLE EVER!", "Y", 3);
            earth.smile = 5; aliens.forEach((a) => { a.hi = 4; });
            hero.jump(); hero.say("♥", 2.4); hearts(hero.headX, hero.y - 6, 5);
            after(5.5, kit.end);
          });
        });
      }

      return {
        click(x, y) {
          if (kit.acting || !inBox(x, y, TX - 7, FEET - 11, 15, 16)) return false;
          kit.begin([SPOT], first);
          tune([1319, 1760], { gap: 0.08 });
          return true;
        },
        update: kit.tick,
        drawBack(ctx) {
          if (!bauble) return;
          const top = earth.y - earth.r, r = earth.r, shown = Math.round((top + env.SKY) * bauble);
          for (let y = -env.SKY; y < -env.SKY + shown; y++) dot(ctx, earth.x, y, "Y");
          if (bauble < 1) return;
          for (const [mid, sag] of [[-9, 6], [9, 6]]) { // two garlands, hanging round the front of the ball
            const half = Math.floor(Math.sqrt(r * r - mid * mid)) - 1;
            for (let x = -half; x <= half; x++) {
              const y = earth.y + mid + Math.round(sag * (1 - (x / half) ** 2));
              dot(ctx, earth.x + x, y, "Y"); dot(ctx, earth.x + x, y + 1, "O");
              if ((x + 60) % 7 === 0) { const n = (x + 63) / 7 | 0, on = REDUCED || (n + Math.floor(env.beat(3, 3))) % 3; for (let k = 0; k < 9; k++) dot(ctx, earth.x + x - 1 + (k % 3), y + 1 + (k / 3 | 0), on ? LIGHTS[n % 4] : "K"); }
            }
          }
          draw(ctx, CAP, earth.x - 3, top - 5);
        },
        drawMid(ctx) { if (!star) { draw(ctx, STAR, TX - 4, REST - 4); kit.glint(ctx, TX + 5, REST - 5); } },
        drawFront(ctx) { if (star) draw(ctx, STAR, star.x - 4, star.y - 4); },
        next() { return kit.acting ? null : [TX, REST]; },
      };
    },
  };
})(window.HB);
