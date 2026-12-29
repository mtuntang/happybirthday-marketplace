window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const TABLE_W = 19;
  const TABLE = [
    "K".repeat(TABLE_W),
    ...Array.from({ length: 6 }, (_, y) => "K" + Array.from({ length: TABLE_W - 2 }, (_, x) => (((x >> 1) + (y >> 1)) % 2 ? "W" : "E")).join("") + "K"),
    ".KK".repeat(6) + ".",
  ];
  const RESERVED = ["KKKKKKK", "KWEWEWK", "KWEEEWK", "KWWEWWK", "KKKKKKK"];
  const PLATES = [
    ["....KKKKK....", "..KKYYOYYKK..", ".KYOYEEYOYYK.", ".KYYOYYOYYOK.", "KWWWWWWWWWWWK", ".KKKKKKKKKKK."],
    [".............", ".............", "...KKKKKKK...", "..KYOYEEYOK..", "KWWWWWWWWWWWK", ".KKKKKKKKKKK."],
    [".............", ".............", ".............", ".............", "KWWWgWWWgWWWK", ".KKKKKKKKKKK."],
  ];
  const CHEF_HAT = [".KKKKK.", "KWWWWWK", "KWgWgWK", ".KWWWK."];
  const BOW_TIE = ["E.E", "EEE", "E.E"];
  const CANDLE = [".Y.", ".W.", ".O.", "KEK", "KEK", "KEK"];
  const WALTZ = [392, 523, 523, 330, 494, 494, 349, 440, 440, 392, 494, 587, 659, 523, 523, 587, 494, 494, 523, 392, 330, 523];

  HB.packs.moments["valentines/city-rooftop/pup"] = {
    id: "spaghetti-night",
    hint: "Psst... the raccoon has a table ready",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, hearts, burst, banner, floatText, state, hero, FEET } = env;
      const { pn, after, tune, seat, seated, release, tick, glint } = HB.valentinesKit(env);
      const { coon, busy } = HB.packs.sceneries["city-rooftop"].stage;
      const RACCOON = HB.packs.sceneries["city-rooftop"].sprites.raccoon;
      const TX = 56, TOP = FEET - 6, WALL = 88, NOSE = 21;
      let phase = "ready", waiter = 0, waiterUp = false, drop = -1, plate = -1, noodle = false;

      const lean = (gap) => seat(TX - gap - NOSE, TX + gap - (hero.width - 1 - NOSE), false);
      function slurp(gap, left) {
        phase = "wait";
        plate = left;
        sfx.play([{ freq: 300, dur: 0.32, type: "sine", vol: 0.1, slide: 700 }]);
        floatText("SLURP!", TX, TOP - 20, "Y");
        lean(gap);
        after(1.1, () => { phase = left === 1 ? "slurp" : "boop"; });
      }
      const ACTS = {
        walk() {
          phase = "wait";
          waiterUp = true;
          tune(WALTZ, { gap: 0.24, type: "sawtooth", vol: 0.035, dur: 0.2 });
          after(0.7, () => floatText("BON APPETIT!", TX + 4, WALL - 22, "W"));
          after(1.1, () => { drop = 0; });
          after(2.4, () => { noodle = true; slurp(5, 1); });
        },
        slurp() { slurp(1, 2); },
        boop() {
          phase = "wait";
          noodle = false;
          sfx.play([{ freq: 880, dur: 0.08, type: "square", vol: 0.06 }, { freq: 1175, dur: 0.2, type: "triangle", vol: 0.12, at: 0.08 }]);
          floatText("BOOP!", TX, TOP - 20, "p");
          hearts(TX, TOP - 8, 6);
          burst(TX, TOP - 6, 26, { colors: ["E", "p", "W"], min: 12, max: 40, up: 30 });
          busy.fill(4);
          after(0.9, () => { banner("SPAGHETTI NIGHT!", "p", 2.6); hero.say("♥", 2.4); pn().say("♥", 2.4); });
          after(2.6, () => floatText("BRAVO!", TX, WALL - 22, "W"));
          after(4.2, () => { waiterUp = false; release(); phase = "ready"; });
        },
      };

      const laid = () => phase !== "ready";
      function drawTable(ctx) {
        draw(ctx, TABLE, TX - 9, TOP);
        if (plate < 0 && !laid()) { draw(ctx, RESERVED, TX - 3, TOP - 5); glint(ctx, TX + 7, TOP - 6); }
        if (plate >= 0) draw(ctx, PLATES[plate], TX - 6, TOP - 5);
      }

      return {
        click(x, y) {
          if (laid() || !pn() || !inBox(x, y, TX - 10, TOP - 7, TABLE_W + 2, 16)) return false;
          env.momentFound();
          phase = "walk"; plate = -1; drop = -1;
          coon.state = "hide"; coon.t = 20;
          sfx.play([{ freq: 1568, dur: 0.3, type: "triangle", vol: 0.1 }, { freq: 1568, dur: 0.3, type: "triangle", vol: 0.08, at: 0.16 }]);
          lean(9);
          return true;
        },
        update(dt) {
          tick(dt);
          waiter = REDUCED ? +waiterUp : env.clamp(waiter + (waiterUp ? dt : -dt) * 4, 0, 1);
          if (drop >= 0) {
            drop += dt * 2.2;
            if (drop >= 1 || REDUCED) { drop = -1; plate = 0; sfx.play([{ freq: 1320, dur: 0.06, type: "square", vol: 0.05 }]); }
          }
          if (ACTS[phase] && seated()) ACTS[phase]();
        },
        drawBack(ctx) {
          if (waiter <= 0) return;
          const art = [...CHEF_HAT.map((r) => `..${r}..`), ...RACCOON], show = Math.round(waiter * art.length), sway = REDUCED ? 0 : Math.round(Math.sin(env.beat(3, env.TAU)));
          draw(ctx, art.slice(0, show), TX - 5 + sway, WALL - show);
          if (waiter < 1) return;
          draw(ctx, BOW_TIE, TX - 1 + sway, WALL - 1);
          draw(ctx, CANDLE.slice(REDUCED || Math.floor(env.beat(6, 2)) % 2 ? 0 : 1), TX + 8 + sway, WALL - (REDUCED || Math.floor(env.beat(6, 2)) % 2 ? 6 : 5));
        },
        drawMid(ctx) { if (!laid()) drawTable(ctx); },
        drawFront(ctx) {
          if (!laid()) return;
          drawTable(ctx);
          if (drop >= 0) draw(ctx, PLATES[0], TX - 6, WALL - 6 + (TOP - 5 - WALL + 6) * drop - Math.sin(drop * Math.PI) * 6);
          const p = pn();
          if (!noodle || !p) return;
          const x0 = Math.round(hero.x + 19), x1 = Math.round(p.x + 4), y = TOP - 3;
          for (let x = x0; x <= x1; x++) {
            const u = x1 === x0 ? 0 : ((x - x0) / (x1 - x0)) * 2 - 1, sag = Math.round((1 - u * u) * Math.min(2, (x1 - x0) / 5));
            dot(ctx, x, y + sag, "Y"); dot(ctx, x, y + sag + 1, "O");
          }
        },
        next() { return laid() || !pn() ? null : [TX, TOP + 3]; },
      };
    },
  };
})(window.HB);
