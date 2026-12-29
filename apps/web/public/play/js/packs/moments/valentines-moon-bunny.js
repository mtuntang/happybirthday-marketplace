/* ==========================================================================
   MOMENT: valentines + moon + bunny   GRAVITY OFF
   A big lever stands in the dust, marked UP and DOWN. Tap it: the gravity goes off and both bunnies
   drift up, one of them the wrong way round (the joke). They find each other's paws and turn a slow
   dance under the Earth, upside down or not, until somebody puts the gravity back.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BOX = ["KKKKKKKKKKK", "KYKYKYKYKYK", "KKKKKKKKKKK", "KgggggggggK", "KgRggggGggK", "KKKKKKKKKKK"];
  const WALTZ = [392, 523, 659, 392, 587, 698, 440, 587, 698, 494, 587, 784, 523, 659, 1047, 988, 784, 659, 698, 587, 494, 523];

  HB.packs.moments["valentines/moon/bunny"] = {
    id: "gravity-off",
    hint: "Psst... who left the gravity switch out?",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET } = env;
      const { earth, aliens, lander } = HB.packs.sceneries.moon.stage;
      const TX = 58;
      let off = false, pair = null;
      const kit = HB.moonKit(env, () => { off = false; pair = null; });
      const { pn, after, play, tune, home } = kit, ease = (u) => u * u * (3 - 2 * u), mix = (a, b, u) => a + (b - a) * u;
      const click = () => sfx.play([{ freq: 180, dur: 0.08, type: "square", vol: 0.09 }, { noise: true, freq: 700, dur: 0.06, vol: 0.12, q: 0.8 }]);

      function lift() {
        const a = home(0), b = home(1), cx = Math.min(TX + 8, 76), cy = Math.round(44 - env.SKY * 0.3), R = 15;
        off = true; click();
        floatText("GRAVITY: OFF", Math.max(TX, 40), FEET - 26, "Y");
        sfx.play([{ freq: 220, dur: 1.4, type: "sine", vol: 0.08, slide: 440, at: 0.1 }]);
        if (lander.hop < 0 && !REDUCED) lander.hop = 0;
        kit.out(true);
        pair = [{ x: a[0], y: a[1], turn: 0 }, { x: b[0], y: b[1], turn: 0 }];
        play(2.4, (u) => {
          const k = ease(u);
          pair = [{ x: mix(a[0], cx - R, k), y: mix(a[1], cy, k), turn: 0 }, { x: mix(b[0], cx + R, k), y: mix(b[1], cy, k), turn: Math.min(2, Math.floor(u * 3.2)) }];
        }, () => {
          floatText("WRONG WAY UP!", cx, cy - 30, "W");
          after(1.2, () => {
            tune(WALTZ, { gap: 0.25, vol: 0.06, dur: 0.35 });
            earth.smile = 7;
            after(1.6, () => hearts(cx, cy - 10, 5));
            after(3.2, () => { banner("HEAD OVER HEELS!", "p", 2.8); hearts(cx, cy - 10, 7); aliens.forEach((q) => { q.hi = 3; }); });
            play(5.6, (u) => { // round each other once, always at opposite ends
              const t = Math.PI * (1 + 2 * ease(u));
              pair = [0, 1].map((i) => ({ x: cx + Math.cos(t + i * Math.PI) * R, y: cy - Math.sin(t + i * Math.PI) * R * 0.8, turn: i * 2 }));
            }, () => drop(a, b, cx - R, cx + R, cy));
          });
        });
      }
      function drop(a, b, xa, xb, y) {
        off = false; click();
        floatText("GRAVITY: ON", Math.max(TX, 40), FEET - 26, "Y");
        play(1.3, (u) => { const k = u * u; pair = [{ x: mix(xa, a[0], u), y: mix(y, a[1], k), turn: 0 }, { x: mix(xb, b[0], u), y: mix(y, b[1], k), turn: u < 0.5 ? 2 : u < 0.8 ? 3 : 4 }]; }, () => {
          kit.thud(0.12); kit.out(false); pair = null;
          burst(TX, FEET, 18, { colors: ["W", "g", "p"], min: 10, max: 32, up: 16 });
          hero.say("♥", 1.4); after(1.6, () => pn()?.say("AGAIN!", 1.6));
          after(3.4, kit.end);
        });
      }

      return {
        click(x, y) {
          if (kit.acting || !pn() || !inBox(x, y, TX - 7, FEET - 12, 15, 18)) return false;
          kit.begin([TX - 33, TX + 9], lift);
          tune([659, 784], { gap: 0.1 });
          return true;
        },
        update: kit.tick,
        drawMid(ctx) {
          const s = off ? 1 : -1;
          for (let k = 0; k <= 8; k++) for (const w of [0, 1]) dot(ctx, TX + s * k * 0.6 + w, FEET - 3 - k, w ? "D" : "g");
          for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) + Math.abs(y) < 4) dot(ctx, TX + s * 5 + x, FEET - 12 + y, Math.max(Math.abs(x), Math.abs(y)) === 2 ? "K" : x < 0 && y < 0 ? "W" : "R");
          draw(ctx, BOX, TX - 5, FEET - 2);
          if (!kit.acting && pn()) kit.glint(ctx, TX + 6, FEET - 12);
        },
        drawFront(ctx) { if (pair) pair.forEach((p, i) => kit.drawPet(ctx, i, p.x, p.y + (REDUCED ? 0 : Math.sin(env.beat(2, env.TAU) + i) * 1.5), { turn: p.turn, flip: !!i })); },
        next() { return kit.acting || !pn() ? null : [TX, FEET]; },
      };
    },
  };
})(window.HB);
