window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const YARN = [
    "..KKKKK..",
    ".KEpEEAK.",
    "KEpEEAEEK",
    "KpEEAEEAK",
    "KEEAEEAEK",
    "KEAEEAEEK",
    "KAEEAEEAK",
    ".KEAEEAK.",
    "..KKKKK..",
  ];
  const HEART_KNOT = [
    "..KKK...KKK..",
    ".KEEEK.KEEEK.",
    "KEpEEEKEEEEAK",
    "KEpEEEEEEEEAK",
    "KEEEEEEEEEEAK",
    ".KEEEEEEEEAK.",
    "..KEEEEEEAK..",
    "...KEEEEAK...",
    "....KEEAK....",
    ".....KmK.....",
    "......K......",
  ];
  const BOUNCY = [392, 494, 587, 494, 440, 523, 659, 523, 494, 587, 740, 587, 784];

  HB.packs.moments["valentines/meadow/cat"] = {
    id: "yarn-of-fate",
    hint: "Psst... that ball of yarn is asking for it",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, hearts, burst, banner, floatText, hero, FEET } = env;
      const { pn, after, tune, seat, seated, release, tick, glint } = HB.valentinesKit(env);
      const BX = 52, REST = [BX, FEET - 3], LOOPS = 3, trail = [];
      let phase = "ready", ball = [...REST], roll = 0, wraps = 0, knot = 0;

      const middle = () => (hero.x + pn().x + hero.width) / 2;
      const boing = (k) => sfx.play([{ freq: 330 + k * 90, dur: 0.14, type: "triangle", vol: 0.1, slide: 180 }]);

      function path(u) {
        if (u < 1) return [BX + (pn().x + 26 - BX) * u, REST[1] - Math.abs(Math.sin(u * Math.PI * 2)) * 9];
        const q = (u - 1) * Math.PI * 2, x = middle(), rx = (pn().x - hero.x + hero.width) / 2 + 2;
        return [x + Math.cos(q) * rx, FEET - 12 - Math.sin(q) * 15 + Math.max(0, Math.cos(q)) * 8];
      }

      const ACTS = {
        stalk() {
          phase = "wait";
          hero.say("...", 0.8);
          after(1, () => { hero.jump(); });
          after(1.3, () => { floatText("BAP!", BX, FEET - 22, "Y"); boing(0); tune(BOUNCY, { gap: 0.2, vol: 0.07 }); phase = "roll"; roll = 0; });
        },
        pull() {
          phase = "wait";
          floatText("BONK!", middle(), FEET - 32, "Y");
          sfx.play([{ freq: 180, dur: 0.14, type: "square", vol: 0.09, slide: -60 }]);
          hero.say("UH OH", 1.3);
          after(1.6, () => { hero.jump(); pn().jump(); boing(1); });
          after(2.4, () => { hero.jump(); pn().jump(); boing(2); });
          after(3.2, () => floatText("STUCK!", middle(), FEET - 32, "W"));
          after(4.2, () => { knot = 0.01; pn().say("GOOD ♥", 2.4); tune([523, 659, 784, 1047], { gap: 0.14 }); hearts(middle(), FEET - 24, 6); });
          after(5.2, () => banner("TIED TOGETHER!", "p", 2.6));
          after(8, () => {
            burst(middle(), FEET - 10, 26, { colors: ["E", "p", "m"], min: 14, max: 44, up: 28 });
            sfx.play([{ freq: 880, dur: 0.2, type: "triangle", vol: 0.1, slide: -500 }]);
            trail.length = 0; wraps = 0; knot = 0; ball = [...REST];
            release(); phase = "ready";
          });
        },
      };

      return {
        click(x, y) {
          if (phase !== "ready" || !pn() || !inBox(x, y, BX - 7, FEET - 11, 15, 15)) return false;
          env.momentFound();
          phase = "stalk";
          sfx.play([{ freq: 700, dur: 0.1, type: "triangle", vol: 0.08, slide: 250 }]);
          seat(BX - 28, BX + 14);
          return true;
        },
        update(dt) {
          tick(dt);
          if (ACTS[phase] && seated()) ACTS[phase]();
          if (knot) knot = Math.min(1, knot + dt * 2);
          if (phase !== "roll" || !pn()) return;
          roll = REDUCED ? 1 + LOOPS : roll + dt * (roll < 1 ? 1.1 : 1.35);
          ball = path(Math.min(roll, 1 + LOOPS));
          if (roll < 1) trail.push(ball.map(Math.round));
          if (Math.floor(roll) - 1 > wraps) { wraps++; boing(wraps); }
          if (roll < 1 + LOOPS) return;
          wraps = LOOPS;
          trail.length = 0;
          seat(BX - 20, BX - 1);
          phase = "pull";
        },
        drawMid(ctx) {
          for (const [x] of trail) { dot(ctx, x, FEET + 1, "E"); dot(ctx, x, FEET + 2, "A"); }
          if (phase === "ready") { draw(ctx, YARN, ball[0] - 4, ball[1] - 4); dot(ctx, BX - 5, FEET + 1, "E"); dot(ctx, BX - 6, FEET + 1, "E"); dot(ctx, BX - 7, FEET, "E"); glint(ctx, BX + 7, FEET - 9); }
        },
        drawFront(ctx) {
          const p = pn();
          if (phase === "ready" || !p) return;
          const x0 = Math.round(hero.x + 3), x1 = Math.round(p.x + hero.width - 4);
          for (let k = 0; k < wraps; k++) for (let x = x0; x <= x1; x++) {
            const u = ((x - x0) / (x1 - x0)) * 2 - 1, y = Math.round(Math.max(hero.y, p.y) + 9 + k * 3 + (1 - u * u) + (k % 2 ? -u : u));
            dot(ctx, x, y, (x + k) % 4 ? "E" : "p"); dot(ctx, x, y + 1, "A");
          }
          if (phase === "wait" && wraps) for (let x = x1; x < ball[0]; x++) { dot(ctx, x, FEET + 1, "E"); dot(ctx, x, FEET + 2, "A"); }
          if (knot) draw(ctx, HEART_KNOT.slice(HEART_KNOT.length - Math.round(knot * HEART_KNOT.length)), middle() - 6, FEET - 17 - Math.round(knot * HEART_KNOT.length));
          draw(ctx, YARN, ball[0] - 4, ball[1] - 4);
        },
        next() { return phase === "ready" && pn() ? REST : null; },
      };
    },
  };
})(window.HB);
