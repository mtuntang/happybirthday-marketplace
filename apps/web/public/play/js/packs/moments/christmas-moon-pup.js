/* ==========================================================================
   MOMENT: christmas + moon + pup   FIRST SNOW
   A beacon blinks on the ground. Tap it: Santa drops a parcel with a parachute, but a parachute
   needs air and the Moon has none (the joke). THUD. Inside is a snow globe, unbroken. The pup gives
   it a shake and it snows on the Moon for the first time ever.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BEACON = ["..KKK..", ".KRRRK.", ".KRWRK.", ".KRRRK.", "KKKKKKK", "KGLGLGK", "KKKKKKK"];
  const CHUTE = [
    "......KKKKKKK......",
    "...KKKRRWWWRRKKK...",
    "..KRRRRWWWWWRRRRK..",
    ".KRRRRRWWWWWRRRRRK.",
    "KWWRRRWWWWWWWRRRWWK",
    "KKKKKKKKKKKKKKKKKKK",
  ];
  const PARCEL = [
    "...KK.KK...",
    "..KYYKYYK..",
    "KKKKKYKKKKK",
    "KRRRRYRRRRK",
    "KRRRRYRRRRK",
    "KYYYYYYYYYK",
    "KRRRRYRRRRK",
    "KRRRRYRRRRK",
    "KKKKKKKKKKK",
  ];
  const GLOBE = [
    "...KKKKK...",
    "..KWSSSSK..",
    ".KWSSGSSSK.",
    "KWSSGGGSSSK",
    "KSSSGGGSSSK",
    "KSSGGGGGSSK",
    "KSWWWOWWWSK",
    ".KWWWWWWWK.",
    "..KKKKKKK..",
    ".KRRYRYRRK.",
    ".KKKKKKKKK.",
  ];
  const BELLS = [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659];

  HB.packs.moments["christmas/moon/pup"] = {
    id: "first-snow",
    hint: "Psst... Santa needs a place to land a parcel",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET } = env;
      const { aliens, earth } = HB.packs.sceneries.moon.stage;
      const TX = 68, SPOT = TX - 30;
      let parcel = null, globe = null, snow = 0, drift = 0, flakes = [];
      const kit = HB.moonKit(env, () => { parcel = null; globe = null; snow = 0; drift = 0; });
      const { after, play, tune, thud } = kit;

      function call() {
        const top = -env.SKY - 16, stop = 26 - env.SKY * 0.4, rest = FEET - 7;
        tune([1319, 1568, 1319, 1568], { gap: 0.1, vol: 0.05 });
        floatText("HO HO HO!", TX, stop - 12, "W");
        parcel = { y: top, chute: true };
        after(0.5, () => play(1.3, (u) => { parcel.y = top + (stop - top) * u; }, () => {
          floatText("...NO AIR?", TX + 4, stop - 14, "Y");
          after(1, () => {
            parcel.limp = true;
            sfx.play([{ freq: 1400, dur: 0.7, type: "sine", vol: 0.08, slide: -1100 }]);
            play(0.7, (u) => { parcel.y = stop + (rest - stop) * u * u; }, crash);
          });
        }));
      }
      function crash() {
        parcel.chute = false;
        thud(0.2);
        floatText("THUD!", TX, FEET - 26, "Y");
        burst(TX, FEET - 2, 26, { colors: ["W", "g", "C"], min: 14, max: 46, up: 26 });
        hero.jump(); hero.say("!", 1);
        after(1.3, () => {
          parcel = null; globe = 0;
          tune([1047, 1319, 1568]);
          burst(TX, FEET - 6, 22, { colors: ["R", "Y", "G", "W"], min: 12, max: 40, up: 30 });
          floatText("NOT A SCRATCH!", TX + 8, FEET - 26, "W");
          after(1.4, shake);
        });
      }
      function shake() {
        kit.go([TX - 27], () => {
          for (let i = 0; i < 3; i++) after(i * 0.28, () => { globe = 0.25; sfx.play([{ freq: 1800 + i * 300, dur: 0.08, type: "triangle", vol: 0.07 }]); });
          after(0.9, () => {
            snow = 1;
            tune(BELLS, { gap: 0.2, vol: 0.07 });
            banner("SNOW ON THE MOON!", "C", 3);
            earth.smile = 5; aliens.forEach((a) => { a.hi = 5; });
            hero.say("♥", 2.4); hearts(hero.headX, hero.y - 6, 5);
            after(5.5, () => { snow = 2; });
            after(8, kit.end);
          });
        });
      }

      return {
        layout() { const r = env.seeded(77); flakes = Array.from({ length: Math.round(env.LW * 0.75) }, () => ({ x: r() * env.LW, v: 14 + r() * 14, ph: r() * 200, w: r() * 6, big: r() < 0.6 })); },
        click(x, y) {
          if (kit.acting || !inBox(x, y, TX - 6, FEET - 9, 13, 14)) return false;
          kit.begin([SPOT], call);
          sfx.play([{ freq: 988, dur: 0.12, type: "square", vol: 0.05 }, { freq: 988, dur: 0.12, type: "square", vol: 0.05, at: 0.2 }]);
          floatText("BEEP BEEP!", TX, FEET - 16, "R");
          return true;
        },
        update(dt) {
          kit.tick(dt);
          if (globe) globe = Math.max(0, globe - dt);
          drift = env.clamp(drift + (snow === 1 ? dt / 4 : -dt / 2), 0, 1);
        },
        drawMid(ctx) {
          if (drift > 0) for (let x = 0; x < env.LW; x++) if ((x * 37) % 100 < drift * 100) { dot(ctx, x, env.GROUND, "W"); if ((x * 53) % 100 < drift * 60) dot(ctx, x, env.GROUND + 1, "W"); }
          if (!parcel && globe === null) {
            draw(ctx, BEACON, TX - 3, FEET - 6);
            if (!REDUCED && Math.floor(env.beat(2, 2)) % 2) for (const s of [-1, 1]) for (let k = 5; k < 8; k++) dot(ctx, TX + s * k, FEET - 4 - (k - 5), "Y");
          }
          if (parcel) {
            if (parcel.chute) {
              const top = parcel.y - (parcel.limp ? 17 : 21);
              for (const s of [-1, 1]) for (let k = 0; k < 10; k++) dot(ctx, TX + s * (8 - k * 0.5), top + 6 + k, "g");
              draw(ctx, parcel.limp ? CHUTE.map((r) => r.slice(4, 15)) : CHUTE, TX - (parcel.limp ? 5 : 9), top);
            }
            draw(ctx, PARCEL, TX - 5, parcel.y - 1);
          }
          if (globe !== null) draw(ctx, GLOBE, TX - 5 + (globe > 0 ? Math.round(Math.sin(globe * 50) * 2) : 0), FEET - 8);
        },
        drawFront(ctx) {
          if (!snow) return;
          const span = env.SKY + env.GROUND + 8;
          flakes.forEach((f, i) => {
            if (snow === 2 && i % 2) return;
            const y = ((f.ph + (REDUCED ? 0 : state.t * f.v)) % span) - env.SKY, x = f.x + (REDUCED ? 0 : Math.sin(state.t + f.w) * 3);
            dot(ctx, x, y, "W");
            if (f.big) { dot(ctx, x + 1, y, "W"); dot(ctx, x, y + 1, "W"); dot(ctx, x + 1, y + 1, "W"); }
          });
        },
        next() { return kit.acting ? null : [TX, FEET - 2]; },
      };
    },
  };
})(window.HB);
