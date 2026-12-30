window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const DRIFT = [
    "........KKKKKKK........",
    "....KKKKWWWWWWWKKKK....",
    "..KKWWWWWWWWWWWWWWCKK..",
    ".KWWWWWWWWWWWWWWWWCCWK.",
    "KWWWWWWWWWWWWWWCCCWCCWK",
    "KWWWWCCWWWWWCCCCCCCCCCK",
  ];
  const YETI = [
    "....KKKKKKKKK....",
    "...KWWWWWWWWWK...",
    "..KWWWWWWWWWWWK..",
    "..KWWSSSSSSSWWK..",
    "..KWSKSSSSSKSWK..",
    "..KWSKSSKSSKSWK..",
    "..KWWpSSSSSpWWK..",
    ".KWWWWWWWWWWWWWK.",
    "KWWWWYWWWWWYWWWWK",
    "KWWWWWYWWWYWWWWWK",
    "KWSSWEEYEYEEWSSWK",
    "KWSSWEWEEEWEWSSWK",
    ".KWWWEEEEEEEWWWK.",
    ".KWWWWWWWWWWWWWK.",
  ];
  const TASSEL = ["EEEE", "WWWW", "EEEE", "EEEE", "WWWW", "E.E."];
  const PULL = [262, 294, 330, 349, 392, 440, 494, 523];
  const COZY = [392, 523, 659, 523, 440, 587, 698, 587, 494, 659, 784, 659, 1047];

  HB.packs.moments["valentines/snowy-night/pup"] = {
    id: "shared-scarf",
    hint: "Psst... there's a loose thread in the snow",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, hearts, burst, banner, floatText, state, hero, FEET } = env;
      const { pn, after, tune, seat, seated, release, tick, glint } = HB.valentinesKit(env);
      const DX = 46, TOP = FEET - 4;
      const date = () => Math.min(DX + 72, env.table.x - 26);
      let phase = "ready", scarf = "snow", out = false, rise = 0;

      const ACTS = {
        walk() {
          phase = "wait";
          hero.say("HM?", 0.8);
          after(0.9, () => { scarf = "mouth"; tune(PULL, { gap: 0.2, type: "square", vol: 0.05, dur: 0.1 }); seat(date() - 20, date(), false); phase = "tug"; });
        },
        tug() {
          phase = "wait";
          hero.say("IT'S STUCK!", 1.2);
          for (const at of [1.1, 1.8]) after(at, () => { hero.jump(); floatText("TUG!", DX + 34, FEET - 22, "Y"); sfx.play([{ freq: 200, dur: 0.12, type: "sawtooth", vol: 0.06, slide: 120 }]); });
          after(2.5, () => {
            out = true;
            floatText("POP!", DX, TOP - 28, "Y");
            sfx.play([{ freq: 260, dur: 0.18, type: "sine", vol: 0.16, slide: 500 }, { noise: true, freq: 700, dur: 0.16, vol: 0.14, q: 0.7 }]);
            burst(DX, TOP, 26, { colors: ["W", "C"], min: 16, max: 48, up: 34 });
          });
          after(3.2, () => { hero.say("!", 1); pn().say("!", 1); });
          after(4, () => floatText("OH! HELLO, DEARS!", DX + 14, TOP - 27, "W"));
          after(5.6, () => { scarf = "both"; tune(COZY, { gap: 0.22 }); hearts(date(), FEET - 22, 6); hero.say("♥", 2); });
          after(6.8, () => banner("ONE SCARF FOR TWO!", "p", 2.8));
          after(8, () => floatText("JUST ONE MORE ROW", DX + 14, TOP - 27, "Y"));
          after(10.4, () => { out = false; scarf = "snow"; release(); phase = "ready"; });
        },
      };

      function strip(ctx, x0, y0, x1, y1, sag) {
        const n = Math.max(1, Math.round(Math.abs(x1 - x0)));
        for (let i = 0; i <= n; i++) {
          const u = i / n, x = Math.round(x0 + (x1 - x0) * u), y = Math.round(y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag);
          dot(ctx, x, y - 1, "K"); dot(ctx, x, y + 3, "K");
          for (let k = 0; k < 3; k++) dot(ctx, x, y + k, Math.floor(i / 3) % 3 === 2 ? "W" : k === 2 ? "A" : "E");
        }
      }

      return {
        click(x, y) {
          if (phase !== "ready" || !pn() || !inBox(x, y, DX - 12, TOP - 8, 25, 16)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ freq: 587, dur: 0.12, type: "triangle", vol: 0.1 }, { freq: 784, dur: 0.18, type: "triangle", vol: 0.1, at: 0.1 }]);
          seat(DX - 8, date());
          return true;
        },
        update(dt) {
          tick(dt);
          rise = REDUCED ? +out : env.clamp(rise + (out ? dt : -dt) * 5, 0, 1);
          if (ACTS[phase] && seated()) ACTS[phase]();
        },
        drawMid(ctx) {
          if (rise > 0) draw(ctx, YETI, DX - 8, TOP + 3 - Math.round(rise * 17) + (REDUCED ? 0 : Math.floor(env.beat(4, 2)) % 2));
          if (scarf === "mouth") strip(ctx, DX + 6, FEET - 2, hero.x + (hero.facing > 0 ? 17 : 6), FEET - 8, out ? 1 : 0);
          if (scarf === "both") strip(ctx, DX + 6, FEET - 3, hero.x + 6, FEET - 5, 4);
          draw(ctx, DRIFT, DX - 11, TOP);
          if (scarf === "snow") { draw(ctx, TASSEL, DX + 4, TOP - 3); glint(ctx, DX + 12, TOP - 4); }
        },
        drawFront(ctx) {
          const p = pn();
          if (scarf !== "both" || !p) return;
          strip(ctx, hero.x + 5, hero.y + 9, p.x + hero.width - 6, p.y + 9, 2);
          draw(ctx, TASSEL, p.x + hero.width - 9, p.y + 12);
        },
        next() { return phase === "ready" && pn() ? [DX, TOP + 3] : null; },
      };
    },
  };
})(window.HB);
