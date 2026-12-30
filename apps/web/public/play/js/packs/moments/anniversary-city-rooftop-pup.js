/* ==========================================================================
   MOMENT: anniversary + city-rooftop + pup   JAZZ WALTZ
   A boombox waits on the deck. Tap it: the two pups square up to dance, the first lead lands on
   a paw (the joke) and the bear in his window strikes up some jazz. Second try, they swap sides
   in step, hop on the beat and finish nose to nose. Hushed: no shouting, only the bear.
   Hooks: docs/architecture.md, "Combos".
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BOOMBOX = [
    ".KKKKKKKKKKK.",
    "KDDDDDDDDDDDK",
    "KDKKKDYDKKKDK",
    "KDKgKDDDKgKDK",
    "KDKKKDDDKKKDK",
    "KDDDDDDDDDDDK",
    ".KKKKKKKKKKK.",
  ];
  const NOTE = ["..cc", "..c.", "..c.", "cc..", "cc.."];
  const TUNE = [392, 466, 523, 587, 523, 466, 392, 349, 392, 466, 523, 698, 659, 523, 466, 392];
  // (hero, partner) offsets from the dance floor's centre, one pair per beat of the waltz
  const STEPS = [[-14, 10], [-4, 0], [8, -12], [-4, 0], [-14, 10], [-4, 0], [8, -12], [-14, 10]];

  HB.packs.moments["anniversary/city-rooftop/pup"] = {
    id: "jazz-waltz",
    hint: "Psst... the bear is playing something slow",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, state, FEET } = env;
      const { BOX, plink, hero, pn, after, tick } = HB.anniversaryKit(env);
      const { busy, winAt } = HB.packs.sceneries["city-rooftop"].stage;
      const FLOOR = () => Math.round(env.LW * 0.5) + 22;
      let phase = "ready", resend = 0, step = 0, beat = 0, notes = [];

      const spot = (i) => [FLOOR() + STEPS[i][0] - 12 + 1.3, FLOOR() + STEPS[i][1] - 12 + 1.3];
      const there = (a, b) => Math.abs(hero.x - a) < 3 && Math.abs(pn().x - b) < 3 && hero.state === "idle" && pn().state === "idle";
      const sendTo = (i) => { const [a, b] = spot(i), p = pn(); hero.walkTo(a, false); p.walkTo(b, false); hero.face(b > a ? 1 : -1); p.face(b > a ? -1 : 1); };
      const jazz = (list, gap = 0.3, vol = 0.07) => sfx.play(list.flatMap((freq, i) => [{ freq, dur: 0.26, type: "triangle", vol, at: i * gap }, ...(i % 2 ? [] : [{ freq: freq / 2, dur: 0.4, type: "sine", vol: vol * 1.2, at: i * gap }])]));
      const note = (x, y) => notes.push({ x, y, t: 0 });

      function oof() {
        phase = "oof";
        const p = pn();
        hero.jump(); p.jump();
        sfx.play([{ freq: 200, dur: 0.14, type: "square", vol: 0.1, slide: -70 }, { freq: 900, dur: 0.12, type: "square", vol: 0.07, slide: 400, at: 0.1 }]);
        floatText("OOF!", p.headX, p.y - 8, "W");
        p.say("YIP!", 1.2);
        after(0.8, () => { hero.say("SORRY...", 1.2); });
        after(1.8, () => {
          const w = winAt(1);
          floatText("JAZZ?", w.x + 5, w.y - 6, "W");
          busy[1] = 14;
          jazz(TUNE);
          phase = "dance"; step = 0; beat = 0.1;
        });
      }
      function finish() {
        phase = "done";
        const p = pn();
        sfx.play([523, 659, 784, 1047].map((freq, i) => ({ freq, dur: 0.4, type: "sine", vol: 0.07, at: i * 0.1 })));
        banner("SLOW DANCE", "p", 2.6);
        hero.say("♥", 2.2); p.say("♥", 2.2);
        hearts((hero.headX + p.headX) / 2, hero.y - 6, 6);
        burst(FLOOR(), FEET - 14, 20, { colors: ["W", "p", "Y", "D"], min: 10, max: 34, up: 26 });
        hero.jump(); p.jump();
        after(3, () => { hero.busy(0); p.busy(0); busy[1] = 0; phase = "ready"; });
      }

      return {
        click(x, y) {
          if (phase !== "ready" || !pn() || !inBox(x, y, FLOOR() - 8, FEET - 10, 17, 14)) return false;
          env.momentFound();
          phase = "gather";
          plink(sfx, BOX[2]);
          floatText("PLAY!", FLOOR(), FEET - 14, "Y");
          return true;
        },
        update(dt) {
          tick(dt);
          for (const n of notes) n.t += dt;
          notes = notes.filter((n) => n.t < 1.6);
          const p = pn();
          if (phase === "ready" || !p) return;
          hero.busy(2); p.busy(2);
          if (phase === "gather" && (resend -= dt) <= 0) {
            resend = 0.3;
            const [a, b] = spot(0);
            if (there(a, b)) { hero.face(1); p.face(-1); phase = "lead"; after(0.5, () => { hero.say("MAY I?", 1.1); }); after(1.6, () => { sendTo(1); phase = "stepping"; after(1.0, oof); }); }
            else { if (hero.state !== "jump") sendTo(0); }
          }
          if (phase === "dance") {
            beat -= dt;
            if (beat <= 0) {
              if (step >= STEPS.length) { finish(); return; }
              beat = REDUCED ? 0.6 : 0.62;
              if (!REDUCED) { sendTo(step); if (step % 2) { hero.jump(); p.jump(); } }
              note(FLOOR() + (step % 2 ? 8 : -10), FEET - 28);
              step++;
              if (REDUCED && step >= 3) step = STEPS.length;
            }
          }
          if (phase === "oof" || phase === "stepping") { hero.face(1); p.face(-1); }
        },
        drawMid(ctx) {
          draw(ctx, BOOMBOX, FLOOR() - 6, FEET - 5);
          if (phase === "ready" && (REDUCED || Math.floor(env.beat(1.5, 3)) % 3 === 0)) for (const [i, j] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) dot(ctx, FLOOR() + 9 + i, FEET - 8 + j, i || j ? "W" : "Y");
          if (phase === "dance" && !REDUCED) { const k = Math.floor(env.beat(6, 2)) % 2; dot(ctx, FLOOR() - 3, FEET - 3 + k, "Y"); dot(ctx, FLOOR() + 3, FEET - 3 + k, "Y"); }
        },
        drawFront(ctx) {
          for (const n of notes) draw(ctx, NOTE, n.x + (REDUCED ? 0 : Math.round(Math.sin(env.beat(5, env.TAU, n.t)) * 2)), n.y - n.t * 10, { swaps: { c: n.t < 1.2 ? "W" : "g" } });
        },
        next() { return phase === "ready" && pn() ? [FLOOR(), FEET - 2] : null; },
      };
    },
  };
})(window.HB);
