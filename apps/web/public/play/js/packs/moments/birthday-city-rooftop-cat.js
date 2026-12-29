/* ==========================================================================
   MOMENT: birthday + city-rooftop + cat   BOX SURPRISE
   A wrapped box sits on the deck. Tap it: the cat hops in and the lid drops. The box then
   scoots across the deck by itself while the neighbours lean out of their windows to stare
   (the joke). It comes home, the lid flies off and the cat pops up in a bow, with confetti.
   Hooks: docs/architecture.md, "Combos".
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BOX = [
    "KKKKKKKKKKKKKKK",
    "KSSSSSSYSSSSSSK",
    "KSCSSSSYSSSSSSK",
    "KSSSSSSYSSSSSSK",
    "KSSSSSSYSSSSSSK",
    "KBBBBBBYBBBBBBK",
    "KKKKKKKKKKKKKKK",
  ];
  const LID = [
    ".KKKKKKKKKKKKKKK.",
    "KSCSSSSSYYYSSSSSK",
    "KKKKKKKKKKKKKKKKK",
  ];
  const BOW = ["pp.pp", "ppKpp", ".KpK."];
  const GIGGLE = [988, 1175, 1319, 1175, 1568];

  HB.packs.moments["birthday/city-rooftop/cat"] = {
    id: "box-surprise",
    hint: "Psst... that box is awfully interesting",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET } = env;
      const { busy, winAt } = HB.packs.sceneries["city-rooftop"].stage;
      const TX = 56, SPOT = TX - 15, BODY = HB.pack.character.sprites.body;
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      let phase = "ready", t = 0, resend = 0, lid = 0, rise = 0, bow = false, lidFly = null;

      const bx = () => TX + (phase === "scoot" && !REDUCED ? Math.round(Math.sin(Math.min(1, t / SCOOT) * Math.PI * 2) * 34) : 0);
      const SCOOT = 5;
      const by = () => FEET - 5 - (phase === "scoot" && !REDUCED && Math.floor(env.beat(6, 2, t)) % 2 ? 1 : 0);
      const stare = (i, text) => { const w = winAt(i); floatText(text, w.x + 5, w.y - 6, "W"); busy[i] = 4; };

      function scoot() {
        phase = "scoot"; t = 0;
        hero.hide(true);
        sfx.play([{ freq: 330, dur: 0.1, type: "square", vol: 0.07 }, { freq: 247, dur: 0.14, type: "square", vol: 0.07, at: 0.1 }]);
        floatText("RUSTLE", TX + 7, FEET - 14, "W");
        after(0.8, () => { stare(4, "HOO?"); stare(1, "?!"); });
        after(1.8, () => { stare(0, "MEOW?"); stare(2, "??"); stare(3, "HUH?"); });
        after(2.8, () => { stare(5, "SHH!"); stare(4, "HOO...?"); });
        after(SCOOT + 0.4, pop);
      }
      function pop() {
        phase = "pop"; t = 0;
        sfx.play([{ freq: 220, dur: 0.1, type: "square", vol: 0.1, slide: 600 }, { noise: true, freq: 1200, dur: 0.2, vol: 0.12, q: 0.6 }]);
        lidFly = { x: TX - 8, y: FEET - 8, vx: 22, vy: -70 };
        floatText("SURPRISE!", TX + 7, FEET - 28, "Y");
        bow = true;
        burst(TX + 7, FEET - 10, 34, { colors: ["Y", "p", "C", "L", "O", "S"], min: 14, max: 50, up: 40 });
        after(0.4, () => { sfx.play(GIGGLE.map((freq, i) => ({ freq, dur: 0.12, type: "triangle", vol: 0.08, at: i * 0.09 }))); busy.fill(4); });
        after(1.2, () => banner("SURPRISE PARTY!", "p", 2.4));
        after(3, () => { hearts(TX + 7, FEET - 20, 5); });
        after(3.6, () => { phase = "out"; hero.hide(false); hero.jump(); hero.say("MEOW ♥", 1.8); bow = false; });
        after(4.8, () => { hero.busy(0); lid = 0; rise = 0; lidFly = null; phase = "ready"; });
      }

      return {
        click(x, y) {
          if (phase !== "ready" || !inBox(x, y, TX - 9, FEET - 14, 19, 18)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ noise: true, freq: 900, dur: 0.05, vol: 0.12, q: 1 }, { noise: true, freq: 900, dur: 0.05, vol: 0.12, q: 1, at: 0.16 }]);
          floatText("PSST!", TX + 7, FEET - 16, "W");
          return true;
        },
        update(dt) {
          t += dt;
          const due = timers.filter((x) => (x.s -= dt) <= 0);
          for (const x of due) { timers.splice(timers.indexOf(x), 1); x.fn(); }
          if (phase === "ready") return;
          if (phase === "walk") {
            hero.busy(2);
            if ((resend -= dt) <= 0) {
              resend = 0.3;
              if (Math.abs(hero.x - SPOT) < 3 && hero.state === "idle") { phase = "hop"; hero.face(1); hero.jump(); after(0.45, scoot); }
              else if (hero.state !== "jump") hero.walkTo(SPOT + 1.3 * Math.sign(SPOT - hero.x));
            }
          }
          if (phase === "hop") hero.busy(2);
          // the reward's print brings the cat back mid-act: end the act where it stands
          if ((phase === "scoot" || phase === "pop") && !hero.away) { phase = "ready"; timers.length = 0; bow = false; lidFly = null; hero.busy(0); }
          if (phase === "pop") rise = Math.min(1, rise + dt * 3);
          if (lidFly) { lidFly.x += lidFly.vx * dt; lidFly.vy += 160 * dt; lidFly.y += lidFly.vy * dt; if (lidFly.y > FEET + 6) lidFly = null; }
          lid = phase === "scoot" && !REDUCED ? Math.round(Math.sin(env.beat(9, env.TAU, t)) * 0.5 + 0.5) : 0;
        },
        drawMid(ctx) {
          const x = bx(), y = by();
          if (phase === "pop" || phase === "out") {
            const top = y - 2 - Math.round(rise * 9);
            draw(ctx, BODY.slice(0, 11), x - 9, top);
            if (bow) draw(ctx, BOW, x + 8, top - 2);
          }
          draw(ctx, BOX, x, y - 1);
          if (phase === "ready" || phase === "walk" || phase === "hop" || phase === "scoot") draw(ctx, LID, x - 1, y - 4 - lid);
          if (phase === "ready" && (REDUCED || Math.floor(env.beat(1.5, 3)) % 3 === 0)) for (const [i, j] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) dot(ctx, x + 17 + i, y - 5 + j, i || j ? "W" : "Y");
        },
        drawFront(ctx) {
          if (lidFly) draw(ctx, LID, lidFly.x, lidFly.y, { flip: !REDUCED && Math.floor(lidFly.y / 6) % 2 === 1 });
        },
        next() { return phase === "ready" ? [TX + 7, FEET - 4] : null; },
      };
    },
  };
})(window.HB);
