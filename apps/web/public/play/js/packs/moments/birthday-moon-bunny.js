/* ==========================================================================
   MOMENT: birthday + moon + bunny   STAR JUMP
   A trampoline stands on the Moon, where everybody weighs next to nothing. Tap it: the bunny bounces,
   then bounces higher, then leaves the top of the screen and is gone for a while. The aliens look up
   (the joke). It comes down again with a star it picked on the way.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const MAT = 25;
  const FRAME = [
    "K".repeat(MAT),
    "K" + "SB".repeat(11) + "SK",
    "K".repeat(MAT),
    ".KgK.................KgK.",
    ".KgK.................KgK.",
    ".KgK.................KgK.",
    ".KKK.................KKK.",
  ];
  const STAR = ["....K....", "...KYK...", "...KYK...", "KKKYYYKKK", "KYYWYYYYK", ".KYYYYYK.", "..KYYYK..", ".KYYKYYK.", ".KKK.KKK."];

  HB.packs.moments["birthday/moon/bunny"] = {
    id: "star-jump",
    hint: "Psst... things bounce very high up here",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET } = env;
      const { earth, aliens } = HB.packs.sceneries.moon.stage;
      const TX = 60, TOP = FEET - 6, SPOT = TX - 12;
      let y = null, star = null, dip = 0;
      const kit = HB.moonKit(env, () => { y = null; star = null; dip = 0; });
      const { after, play, tune } = kit, rest = TOP - HB.pack.character.height / 2;

      const boing = (n) => { dip = 0.15; sfx.play([{ freq: 180 + n * 60, dur: 0.35, type: "sine", vol: 0.13, slide: 500 + n * 250 }]); floatText(["BOING!", "BOING!!", "BOIIING!!!"][n], TX + 22, TOP - 12 - n * 4, "Y"); };
      const arc = (height, dur, then) => play(dur, (u) => { y = REDUCED ? rest : rest - height * 4 * u * (1 - u); }, then);
      function bounce() {
        kit.out(true); y = rest;
        boing(0);
        arc(24, 0.9, () => { boing(1); arc(58, 1.3, () => { boing(2); launch(); }); });
      }
      function launch() {
        const gone = rest + env.SKY + 30; // clear of the top of the screen
        play(0.9, (u) => { y = REDUCED ? rest : rest - gone * u * (2 - u); }, () => {
          y = null;
          aliens.forEach((a) => { a.hi = 1.6; });
          after(0.9, () => floatText("...?", TX, 40, "W"));
          after(2, () => { tune([1319, 1568, 2093], { vol: 0.06 }); floatText("*TWINKLE*", TX, 8 - env.SKY * 0.5, "Y"); });
          after(3, () => {
            star = true;
            sfx.play([{ freq: 1600, dur: 1, type: "sine", vol: 0.06, slide: -1100 }]);
            play(1.1, (u) => { y = rest - gone * (1 - u * u); }, land);
          });
        });
      }
      function land() {
        dip = 0.3; kit.thud(0.12);
        kit.out(false); y = null;
        kit.go([SPOT + 30], () => {
          tune([784, 988, 1175, 1568]);
          banner("A STAR FOR YOU!", "Y", 2.8);
          earth.smile = 4; aliens.forEach((a) => { a.hi = 3; });
          hero.say("♥", 2.4); hearts(hero.headX, hero.y - 8, 5);
          after(2.6, () => { star = null; sfx.twinkle(); burst(hero.headX, hero.y - 16, 34, { colors: ["Y", "W", "O", "p"], min: 16, max: 52, up: 30 }); });
          after(3.8, kit.end);
        });
      }

      return {
        click(x, py) {
          if (kit.acting || !inBox(x, py, TX - 13, TOP - 5, 27, 16)) return false;
          kit.begin([SPOT], bounce);
          sfx.play([{ freq: 300, dur: 0.2, type: "sine", vol: 0.1, slide: 300 }]);
          return true;
        },
        update(dt) { dip = Math.max(0, dip - dt); kit.tick(dt); },
        drawMid(ctx) {
          FRAME.forEach((row, i) => draw(ctx, [row], TX - 12, TOP + i + (dip > 0 && i < 3 ? 1 : 0)));
          if (!kit.acting) kit.glint(ctx, TX + 9, TOP - 3);
        },
        drawFront(ctx) {
          if (y !== null) kit.drawPet(ctx, 0, TX, y);
          if (!star) return;
          const sx = y !== null ? TX + 15 : hero.headX, sy = y !== null ? y - 4 : hero.y - 20 + (REDUCED ? 0 : Math.round(Math.sin(env.beat(3, env.TAU))));
          draw(ctx, STAR, sx - 4, sy - 4);
          if (REDUCED || Math.floor(env.beat(5, 2)) % 2) for (const [i, j] of [[-8, 0], [8, 0], [0, -8], [6, 6], [-6, 6]]) dot(ctx, sx + i, sy + j, "W");
        },
        next() { return kit.acting ? null : [TX, TOP + 1]; },
      };
    },
  };
})(window.HB);
