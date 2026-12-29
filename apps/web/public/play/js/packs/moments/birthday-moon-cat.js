/* ==========================================================================
   MOMENT: birthday + moon + cat   RUNAWAY CUPCAKE
   A cupcake hovers just above the ground. Tap it: the cat pounces, and with no weight to pull it
   down it sails off after the cupcake, head over heels, always one paw short (the joke). It gives
   up and drifts home, and the cupcake follows it down and lands on its helmet, candle lit.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const CAKE = [
    "....KKK....",
    "..KKpWpKK..",
    ".KpppppWpK.",
    "KpWppppppmK",
    "KmmmmmmmmmK",
    ".KOYOYOYOK.",
    ".KOYOYOYOK.",
    "..KKKKKKK..",
  ];
  const CANDLE = ["KSK", "KWK", "KSK"];
  const FLAME = [[".Y.", "YWY", ".O."], [".Y.", ".WY", ".O."]];

  HB.packs.moments["birthday/moon/cat"] = {
    id: "runaway-cupcake",
    hint: "Psst... that cupcake is getting away",
    create(env) {
      const { REDUCED, draw, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET } = env;
      const { earth, aliens } = HB.packs.sceneries.moon.stage;
      const tx = () => (env.LW < 200 ? 68 : 44), REST = FEET - 11; // clear of the lander, which takes the taps on it
      let cat = null, cake = null, lit = false, eaten = false;
      const kit = HB.moonKit(env, () => { cat = null; cake = null; lit = false; eaten = false; });
      const { after, play, tune, home } = kit;
      const bob = () => (REDUCED ? 0 : Math.round(Math.sin(env.beat(2, env.TAU)) * 2));
      const mix = (a, b, u) => a + (b - a) * u, ease = (u) => u * u * (3 - 2 * u);

      function pounce() {
        hero.jump();
        sfx.play([{ freq: 400, dur: 0.5, type: "sine", vol: 0.08, slide: 700 }]);
        after(0.3, () => {
          const [x0, y0] = home(), top = Math.max(earth.y + 6, 14 - env.SKY * 0.3), far = Math.min(env.LW * 0.62, 150);
          kit.out(true);
          tune([523, 587, 659, 740, 831, 932, 1047], { gap: 0.4, vol: 0.05, dur: 0.35, type: "sine" });
          for (const [s, word] of [[0.9, "MROW?"], [2.3, "ALMOST..."]]) after(s, () => { if (cat) floatText(word, cat.x, cat.y - 20, "W"); }); // with reduced motion it is home before the second word
          play(4, (u) => { // up in a long curve, a quarter turn at a time
            const k = ease(u);
            cat = { x: mix(x0, far - 20, k), y: mix(y0 - 8, top, Math.sin((k * Math.PI) / 2)), turn: Math.floor(u * 6.99) };
            cake = { x: cat.x + 24 + Math.sin(u * 9) * 3, y: cat.y - 6 + Math.cos(u * 11) * 4 };
          }, () => {
            floatText("...HMPH.", cat.x, cat.y - 20, "W");
            after(0.7, () => {
              const a = { ...cat }, c = { ...cake };
              play(2.2, (u) => {
                const k = ease(u);
                cat = { x: mix(a.x, x0, k), y: mix(a.y, y0, k), turn: 6 + Math.min(2, Math.floor(u * 3)) };
                cake = { x: mix(c.x, x0 + 14, k), y: mix(c.y, top - 4, k) };
              }, land);
            });
          });
        });
      }
      function land() {
        const c = { ...cake };
        kit.out(false); cat = null;
        after(0.5, () => play(1.1, (u) => { cake = { x: mix(c.x, hero.headX, u), y: mix(c.y, hero.y - 11, u * u) }; }, () => {
          cake = "worn"; lit = true;
          sfx.play([{ noise: true, freq: 900, dur: 0.08, vol: 0.1, q: 0.8 }, { freq: 1319, dur: 0.15, type: "triangle", vol: 0.09, at: 0.1 }, { freq: 1760, dur: 0.25, type: "triangle", vol: 0.09, at: 0.2 }]);
          floatText("PLOP!", hero.headX, hero.y - 28, "p");
          after(1, () => { banner("MAKE A WISH!", "p", 2.4); earth.smile = 3.5; aliens.forEach((a) => { a.hi = 3; }); });
          after(2.8, () => { lit = false; sfx.play([{ noise: true, freq: 1400, dur: 0.25, vol: 0.1, q: 0.5 }]); burst(hero.headX, hero.y - 18, 24, { colors: ["Y", "p", "C", "L"], min: 14, max: 42, up: 28 }); });
          after(3.8, () => { cake = null; eaten = true; floatText("NOM!", hero.headX, hero.y - 16, "Y"); hero.say("♥", 1.8); hearts(hero.headX, hero.y - 6, 5); });
          after(5.6, kit.end);
        }));
      }
      function drawCake(ctx, x, y) {
        draw(ctx, CANDLE, x - 1, y - 7); draw(ctx, CAKE, x - 5, y - 4);
        if (lit) draw(ctx, FLAME[REDUCED ? 0 : Math.floor(env.beat(8, 2)) % 2], x - 1, y - 10);
      }

      return {
        click(x, y) {
          if (kit.acting || !inBox(x, y, tx() - 9, REST - 12, 19, 22)) return false;
          floatText("YOINK!", tx(), REST - 18, "p");
          cake = { x: tx(), y: REST };
          kit.begin([tx() - 27], pounce);
          return true;
        },
        update: kit.tick,
        drawMid(ctx) {
          if (kit.acting) return;
          for (let i = -3; i <= 3; i++) env.dot(ctx, tx() + i, FEET + 2, HB.packs.sceneries.moon.shadow);
          drawCake(ctx, tx(), REST + bob());
          kit.glint(ctx, tx() + 7, REST - 6 + bob());
        },
        drawFront(ctx) {
          if (cat) kit.drawPet(ctx, 0, cat.x, cat.y, { turn: cat.turn });
          if (cake === "worn") drawCake(ctx, hero.headX, hero.y - 11);
          else if (cake && !eaten) drawCake(ctx, cake.x, cake.y);
        },
        next() { return kit.acting ? null : [tx(), REST]; },
      };
    },
  };
})(window.HB);
