window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BUSH = [
    "......KKKKKKK......",
    "....KKTGGGGTGKK....",
    "...KGGLGTGGLGGGK...",
    "..KGTGGGGGTGGGTGK..",
    ".KGGGTGGLGGGTGGGGK.",
    ".KGLGGGGTGGGGLGGTK.",
    "KGGGTGGGGGTGGGGGGTK",
    "KGTGGGLGGGGGTGGLGTK",
    "KTGGTGGGTGGLGGTGTTK",
    ".KTTGTGTTGTGTTGTTK.",
    "..KKTTKTTTKTTTKKK..",
    "....KK.KKK.KK......",
  ];
  const BLOOM = ["..KKK..", ".KEEEK.", "KEpEEAK", "KEEAEAK", ".KAEAK.", "..KKK.."];
  const BLOOMS = [[1, 3], [11, 2]];
  const ROSE = [
    "..KKKKK..",
    ".KpEAEpK.",
    "KEAEEEAEK",
    "KEEAAAEEK",
    "KAEEEEEAK",
    ".KAEEEAK.",
    "..KAEAK..",
    ".GGKGKGG.",
    "...KGK...",
    "...KGKKK.",
    "...KGGLGK",
    "...KGKKK.",
    "...KGK...",
    "...KGK...",
  ];
  const HELD = [
    "..............KKKKK..",
    ".............KpEAEpK.",
    "............KEAEEEAEK",
    "............KEEAAAEEK",
    "............KAEEEEEAK",
    ".............KAEEEAK.",
    "..............KAEAK..",
    ".............GGKGKGG.",
    "..............KGK....",
    ".....KKK....KGGK.....",
    "GGGGKLGGKKKGGTK......",
    "TTTGGGGGGGGTTK.......",
    "...KKKKKKKKKK........",
  ];
  const DROPPED = [
    ".......KKKK.",
    "..KKK.KEAEpK",
    ".KGLGKAEEAEK",
    "KGGGGGEEAEAK",
    ".KKKKKAEEAEK",
    "......KEAEpK",
    ".......KKKK.",
  ];
  const GARDENER = [
    "....KKKKK....",
    "...KYYYYYK...",
    "...KEEEEEK...",
    ".KKYYYYYYYKK.",
    "KYYYYYYYYYYYK",
    ".KKKKKKKKKKK.",
    ".KPWWWWWWWPK.",
    "KPPWKWWWKWPPK",
    "KPPWWWKWWWPPK",
    "KPPpWWWWWpPPK",
    ".KPPWWWWWPPK.",
    "..KKKKKKKKK..",
  ];
  const TIPTOE = [262, 0, 294, 0, 330, 0, 294, 0];
  const CHASE = [523, 587, 659, 698, 784, 880, 988, 1047];
  const SWEET = [659, 784, 1047, 988, 784, 880, 1047];

  HB.packs.moments["valentines/meadow/pup"] = {
    id: "rose-thief",
    hint: "Psst... nobody is watching the rose bush",
    create(env) {
      const { REDUCED, draw, inBox, sfx, hearts, burst, banner, floatText, state, hero, FEET } = env;
      const { pn, after, tune, seat, seated, release, tick, glint } = HB.valentinesKit(env);
      const BX = 52, TOP = FEET - 10;
      const date = () => Math.min(BX + 62, env.table.x - 26);
      let phase = "ready", rose = "bush", cross = false, peek = 0;

      const ACTS = {
        sneak() {
          phase = "wait";
          hero.say("SNIFF SNIFF", 1);
          after(1.2, () => {
            rose = "hero";
            sfx.play([{ noise: true, freq: 1400, dur: 0.08, vol: 0.2, q: 0.8 }]);
            burst(BX - 6, TOP + 3, 8, { colors: ["G", "L", "E"], min: 10, max: 26, up: 14 });
            floatText("SNIP!", BX - 4, TOP - 10, "W");
          });
          after(2, () => {
            cross = true;
            sfx.play([{ freq: 220, dur: 0.14, type: "square", vol: 0.09 }, { freq: 175, dur: 0.24, type: "square", vol: 0.09, at: 0.14 }]);
            floatText("HEY! MY ROSES!", BX + 8, TOP - 26, "Y");
          });
          after(2.7, () => { hero.jump(); tune(CHASE, { gap: 0.09, type: "square", vol: 0.05, dur: 0.08 }); seat(date() - 20, date()); phase = "run"; });
        },
        run() {
          phase = "wait";
          const p = pn();
          rose = "partner";
          p.jump();
          p.say("FOR ME? ♥", 2);
          hearts(p.headX, p.y, 5);
          tune(SWEET, { gap: 0.2 });
          after(2.2, () => { floatText("AWW...", BX, TOP - 24, "p"); hearts(BX, TOP - 8, 2); });
          after(3.6, () => floatText("TAKE THEM ALL!", BX + 8, TOP - 26, "W"));
          for (let i = 0; i < 5; i++) after(3.8 + i * 0.22, () => {
            sfx.play([{ freq: 500 + i * 90, dur: 0.12, type: "sine", vol: 0.08, slide: 300 }]);
            const flight = 1.05, to = date() - 26 + i * 12;
            env.ground.drop({ sprite: DROPPED, x: BX, y: TOP - 8, vx: (to - BX) / flight, vy: -88, life: 12 });
          });
          after(5.2, () => { banner("ROSE THIEF!", "p", 2.6); burst(date(), FEET - 24, 30, { colors: ["E", "p", "m"], min: 12, max: 46, up: 34 }); });
          after(7.4, () => { cross = false; rose = "bush"; release(); phase = "ready"; });
        },
      };

      return {
        click(x, y) {
          if (phase !== "ready" || !pn() || !inBox(x, y, BX - 10, TOP - 12, 21, 25)) return false;
          env.momentFound();
          phase = "sneak";
          tune(TIPTOE, { gap: 0.14, vol: 0.08, dur: 0.07 });
          seat(BX - 31, date(), false);
          return true;
        },
        update(dt) {
          tick(dt);
          peek = REDUCED ? +cross : env.clamp(peek + (cross ? dt : -dt) * 6, 0, 1);
          if (ACTS[phase] && seated()) ACTS[phase]();
        },
        drawMid(ctx) {
          if (peek > 0) draw(ctx, GARDENER, BX - 6 + (REDUCED ? 0 : Math.round(Math.sin(env.beat(9, env.TAU)))), TOP + 4 - Math.round(peek * 18));
          if (rose === "bush") draw(ctx, ROSE, BX - 4, TOP - 11);
          draw(ctx, BUSH, BX - 9, TOP);
          for (const [x, y] of BLOOMS) draw(ctx, BLOOM, BX - 9 + x, TOP + y);
          if (phase === "ready") glint(ctx, BX + 8, TOP - 11);
        },
        drawFront(ctx) {
          const p = pn(), left = hero.facing < 0;
          if (rose === "hero") draw(ctx, HELD, hero.x + (left ? hero.width - 10 - HELD[0].length : 10), hero.y - 2, { flip: left });
          if (rose === "partner" && p) draw(ctx, ROSE.slice(0, 11), p.headX + (p.facing < 0 ? 4 : -13), p.y - 5);
        },
        next() { return phase === "ready" && pn() ? [BX, TOP + 6] : null; },
      };
    },
  };
})(window.HB);
