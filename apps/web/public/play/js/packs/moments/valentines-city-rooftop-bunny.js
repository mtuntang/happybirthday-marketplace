window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const SIGN = [
    "KKKKKKKKKKKKK",
    "KYYYYYYYYYYYK",
    "KYYYEEYEEYYYK",
    "KYYEpEEEEEYYK",
    "KYYEEEEEEEYYK",
    "KYYYEEEEEYYYK",
    "KYYYYEEEYYYYK",
    "KYYYYYEYYYYYK",
    "KOOOOOOOOOOOK",
    "KKKKKKKKKKKKK",
    ".....KWK.....",
    ".....KEK.....",
    ".....KWK.....",
    ".....KEK.....",
    ".....KWK.....",
    "....KKKKK....",
  ];
  const CABIN = [
    "......KKKKK......",
    "....KKEEWEEKK....",
    "..KKEEWWEWWEEKK..",
    ".KEEEWWEEEWWEEEK.",
    "KKKKKKKKKKKKKKKKK",
    ".KBBWBWBBBpBpBBK.",
    ".KBBWBWBBBpBpBBK.",
    ".KBWWWWWBpppppBK.",
    ".KBWKWKWBpKpKpBK.",
    ".KBWWpWWBppWppBK.",
    "KEEEEEEWEWEEEEEEK",
    "KEEEEEWWWWWEEEEEK",
    "KEEEEEEWWWEEEEEEK",
    ".KEEEEEEWEEEEEEK.",
    "..KKKKKKKKKKKKK..",
  ];
  const DOWN = Math.PI / 2, LAP = Math.PI * 2, SLOT = Math.PI / 4, SPEED = 0.85;
  const SHOWS = [["E", "p"], ["Y", "W"], ["p", "W"], ["S", "C"], ["E", "Y"], ["p", "E"]];
  const LULLABY = [523, 659, 784, 659, 587, 698, 880, 698, 659, 784, 1047, 784, 880, 784, 698, 659, 523];

  HB.packs.moments["valentines/city-rooftop/bunny"] = {
    id: "wheel-ride",
    hint: "Psst... two tickets for the ferris wheel, please",
    create(env) {
      const { REDUCED, draw, inBox, sfx, hearts, banner, floatText, hero, FEET, particles } = env;
      const { pn, after, tune, seat, seated, release, tick, glint } = HB.valentinesKit(env);
      const { wheel } = HB.packs.sceneries["city-rooftop"].stage;
      const SX = 52;
      let phase = "ready", slot = 0, left = 0;

      const cabin = () => { const q = wheel.a + slot * SLOT; return [Math.round(wheel.x + Math.cos(q) * wheel.r), Math.round(wheel.y + Math.sin(q) * wheel.r)]; };
      function firework([a, b], i) {
        const x = env.LW * [0.36, 0.62, 0.48, 0.78, 0.56, 0.4][i], y = [16, 10, 24, 20, 6, 14][i] - env.SKY * 0.25;
        for (let k = 0; k < 40; k++) {
          const q = (k / 40) * LAP, vx = 16 * Math.sin(q) ** 3, vy = -(13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q));
          for (const [size, color] of [[2.6, a], [1.5, b]]) particles.push({ kind: "pix", x, y, vx: vx * size, vy: vy * size, g: 5, drag: 1.7, life: 1.7, max: 1.7, color });
        }
        sfx.play([{ noise: true, freq: 500, dur: 0.3, vol: 0.12, q: 0.6 }, { freq: 1047 + i * 90, dur: 0.3, type: "triangle", vol: 0.06, at: 0.05 }]);
      }
      function turn(angle, then) { left = angle; phase = then; }

      const ARRIVE = {
        align() {
          phase = "hop";
          hero.jump(); pn().jump();
          floatText("ALL ABOARD!", wheel.x + 16, wheel.y - 30, "W");
          after(0.28, () => { hero.hide(true); pn().hide(true); tune(LULLABY, { gap: 0.3, vol: 0.08 }); turn(Math.PI, "up"); });
        },
        up() {
          phase = "top";
          const [x, y] = cabin();
          hearts(x, y - 8, 4);
          SHOWS.forEach((colors, i) => after(0.3 + i * 0.6, () => firework(colors, i)));
          after(0.9, () => floatText("OOOH!", x + 6, y - 14, "W"));
          after(2, () => banner("TOP OF THE CITY!", "p", 2.6));
          after(2.6, () => hearts(x, y - 8, 5));
          after(5, () => turn(Math.PI, "down"));
        },
        down: finish,
      };
      function finish() {
        phase = "ready";
        wheel.held = false;
        const p = pn();
        hero.hide(false); p.hide(false);
        hero.jump(); p.jump();
        hero.say("AGAIN!", 1.6);
        release();
      }

      return {
        click(x, y) {
          if (phase !== "ready") return hero.away && y > 88;
          if (!pn() || !inBox(x, y, SX - 8, FEET - 17, 17, 20)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ freq: 1319, dur: 0.12, type: "triangle", vol: 0.1 }, { freq: 1760, dur: 0.25, type: "triangle", vol: 0.1, at: 0.1 }]);
          floatText("TWO TICKETS!", SX + 8, FEET - 25, "Y");
          seat(wheel.x - hero.width, wheel.x);
          return true;
        },
        update(dt) {
          tick(dt);
          if (phase === "walk" && seated()) {
            wheel.held = true; wheel.spin = 0;
            const ahead = (((DOWN - wheel.a) % SLOT) + SLOT) % SLOT;
            slot = Math.round((DOWN - wheel.a - ahead) / SLOT);
            turn(ahead, "align");
          }
          if (["up", "top", "down"].includes(phase) && !hero.away) { finish(); return; }
          if (!ARRIVE[phase]) return;
          const step = REDUCED ? left : Math.min(left, dt * SPEED);
          wheel.a += step; left -= step;
          if (left <= 0) ARRIVE[phase]();
        },
        drawBack(ctx) {
          if (!hero.away) return;
          const [x, y] = cabin();
          draw(ctx, CABIN, x - 8, y - 6);
        },
        drawMid(ctx) {
          draw(ctx, SIGN, SX - 6, FEET - SIGN.length + 2);
          if (phase === "ready") glint(ctx, SX + 9, FEET - 15);
        },
        next() { return phase === "ready" && pn() ? [SX, FEET - 9] : null; },
      };
    },
  };
})(window.HB);
