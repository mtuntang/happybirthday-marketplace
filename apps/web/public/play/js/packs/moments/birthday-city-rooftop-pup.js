/* ==========================================================================
   MOMENT: birthday + city-rooftop + pup   FLAPJACK FLIP
   A frying pan waits on the deck. Tap it: the pup trots over and the frog in his window
   flips a pancake out over the street. It lands on the pup's face (the joke). The frog
   tosses a candle after it, the street hums a tune, and the pup blows out a wish.
   Hooks: docs/architecture.md, "Combos".
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const PAN = [
    ".KKKKKKKKK.....",
    "KgPPPPPPPKKKKKK",
    "KPPPPPPPPPZZZZK",
    ".KPPPPPPPKKKKKK",
    "..KKKKKKK......",
  ];
  const CAKE = [
    "..KKKKKKK..",
    ".KYYYWWYOK.",
    "KYYYYYYYYOK",
    "KOOYYYYYOOK",
    ".KKKKKKKKK.",
  ];
  const CANDLE = ["KpK", "KWK", "KpK", "KWK", "KpK"];
  const FLAME = [[".Y.", "YWY", ".O."], [".Y.", ".WY", ".O."]];
  const JINGLE = [523, 523, 587, 523, 698, 659, 0, 523, 523, 587, 523, 784, 698];

  HB.packs.moments["birthday/city-rooftop/pup"] = {
    id: "flapjack-flip",
    hint: "Psst... the frog is flipping something",
    create(env) {
      const { REDUCED, draw, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET } = env;
      const { busy, winAt } = HB.packs.sceneries["city-rooftop"].stage;
      const TX = 56, SPOT = TX - 12;
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      let phase = "ready", flight = null, onHead = false, candle = null, lit = false, resend = 0;

      const frog = () => { const w = winAt(3); return [w.x + 8, w.y + 3]; };
      const face = () => [hero.headX, hero.y + 6];
      const tune = (notes, vol = 0.07) => sfx.play(notes.map((freq, i) => ({ freq, dur: 0.2, type: "triangle", vol, at: i * 0.24 })).filter((n) => n.freq));
      const send = (what, dur, from, to, rise) => { flight = { what, t: 0, dur: REDUCED ? 0.05 : dur, from, to, rise }; };

      function flip() {
        phase = "flip";
        hero.face(1);
        busy[3] = 4;
        floatText("FLIP!", frog()[0], frog()[1] - 8, "W");
        sfx.play([{ freq: 330, dur: 0.3, type: "sine", vol: 0.08, slide: 500 }]);
        send("cake", 1.4, frog(), face(), 34);
      }
      function land() {
        onHead = true; phase = "blind";
        floatText("FLAP!", hero.headX, hero.y - 8, "Y");
        sfx.play([{ noise: true, freq: 500, dur: 0.1, vol: 0.12, q: 0.8 }, { freq: 150, dur: 0.12, type: "square", vol: 0.08, slide: -60 }]);
        hero.say("MMPH!", 1.6);
        if (REDUCED) { after(0.8, toss); return; }
        after(0.5, () => hero.walkTo(SPOT - 14));
        after(1.3, () => hero.walkTo(SPOT + 10));
        after(2.1, () => { phase = "settle"; });
      }
      function toss() {
        phase = "toss";
        busy[3] = 3;
        floatText("HERE!", frog()[0], frog()[1] - 8, "W");
        send("candle", 0.9, frog(), [hero.headX, hero.y - 2], 20);
      }
      function wish() {
        phase = "wish";
        lit = true;
        sfx.play([{ freq: 1319, dur: 0.12, type: "triangle", vol: 0.09 }, { freq: 1760, dur: 0.25, type: "triangle", vol: 0.09, at: 0.1 }]);
        busy.fill(4);
        tune(JINGLE);
        hero.face(1);
        after(3.4, () => {
          lit = false;
          sfx.play([{ noise: true, freq: 1400, dur: 0.25, vol: 0.1, q: 0.5 }]);
          burst(hero.headX, hero.y - 6, 12, { colors: ["g", "W"], min: 6, max: 20, up: 22 });
          hero.say("♥", 2);
        });
        after(4, () => {
          banner("HAPPY FLAPJACKS!", "p", 2.6);
          hearts(hero.headX, hero.y - 4, 5);
          burst(hero.headX, hero.y - 10, 26, { colors: ["Y", "p", "C", "L", "O"], min: 14, max: 44, up: 28 });
        });
        after(5.2, () => { onHead = false; candle = null; floatText("NOM!", hero.headX, hero.y - 8, "Y"); hero.jump(); });
        after(6.4, () => { hero.busy(0); phase = "ready"; });
      }

      return {
        click(x, y) {
          if (phase !== "ready" || !inBox(x, y, TX - 9, FEET - 10, 21, 14)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ freq: 1568, dur: 0.08, type: "square", vol: 0.07 }, { freq: 2093, dur: 0.12, type: "square", vol: 0.07, at: 0.07 }]);
          floatText("SIZZLE!", TX + 4, FEET - 14, "Y");
          return true;
        },
        update(dt) {
          const due = timers.filter((t) => (t.s -= dt) <= 0);
          for (const t of due) { timers.splice(timers.indexOf(t), 1); t.fn(); }
          if (phase === "ready") return;
          hero.busy(2);
          if ((phase === "walk" || phase === "settle") && (resend -= dt) <= 0) {
            resend = 0.3;
            if (Math.abs(hero.x - SPOT) < 3 && hero.state === "idle") { if (phase === "walk") flip(); else toss(); }
            else if (hero.state !== "jump") hero.walkTo(SPOT + 1.3 * Math.sign(SPOT - hero.x));
          }
          if (flight) {
            flight.t += dt / flight.dur;
            if (flight.t >= 1) {
              const what = flight.what; flight = null;
              if (what === "cake") land();
              else { candle = true; wish(); }
            }
          }
        },
        drawMid(ctx) {
          draw(ctx, PAN, TX - 8, FEET - 4);
          if (phase === "ready" && (REDUCED || Math.floor(env.beat(1.5, 3)) % 3 === 0)) { const gx = TX + 5, gy = FEET - 8; for (const [i, j] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) env.dot(ctx, gx + i, gy + j, i || j ? "W" : "Y"); }
        },
        drawFront(ctx) {
          if (flight) {
            const u = Math.min(1, flight.t), [x0, y0] = flight.from, [x1, y1] = flight.to;
            const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * flight.rise;
            if (flight.what === "cake") draw(ctx, CAKE, x - 5, y, { flip: !REDUCED && Math.floor(u * 8) % 2 === 1 });
            else draw(ctx, CANDLE, x - 1, y, { flip: false });
          }
          if (onHead) {
            const x = hero.headX, y = hero.y + 2;
            draw(ctx, CAKE, x - 5, y);
            if (candle) {
              draw(ctx, CANDLE, x - 1, y - 5);
              if (lit) draw(ctx, FLAME[REDUCED ? 0 : Math.floor(env.beat(8, 2)) % 2], x - 1, y - 8);
            }
          }
        },
        next() { return phase === "ready" ? [TX + 2, FEET - 3] : null; },
      };
    },
  };
})(window.HB);
