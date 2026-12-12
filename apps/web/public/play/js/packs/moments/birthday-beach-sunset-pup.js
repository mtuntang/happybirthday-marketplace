/* ==========================================================================
   MOMENT: birthday + beach-sunset + pup   BURIED TREASURE
   An X marks the sand. Tap it: the pup digs three times, a chest bursts open
   into confetti and a frisbee. Tap the frisbee and it sails out over the
   waves; the pup fetches it back, as often as you like.
   (Hook reference: docs/architecture.md, "Combos".)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BODY = [
    "KKKKKKKKKKKKK",
    "KZZZZYYYZZZZK",
    "KZZZZYKYZZZZK",
    "KMMMMYYYMMMMK",
    "KKKKKKKKKKKKK",
  ];
  const TOP = [
    "..KKKKKKKKK..",
    ".KZZZZZZZZZK.",
    "KZZIZZZZZIZZK",
    "KKKKKKYKKKKKK",
  ];
  const OPEN_TOP = [
    ".KKKKKKKKKKK.",
    "KZZZZZZZZZZZK",
    "KMMMMMMMMMMMK",
    ".KKKKKKKKKKK.",
  ];
  const OPEN_BODY = [
    "KYYWYYYYYWYYK",
    "KZZZZYYYZZZZK",
    "KZZZZYKYZZZZK",
    "KMMMMYYYMMMMK",
    "KKKKKKKKKKKKK",
  ];
  const FRISBEE = [".KKKKK.", "KSWWWSK", ".KKKKK."];
  const CRUNCH = [{ noise: true, freq: 700, dur: 0.12, vol: 0.12, q: 0.6 }];
  const CREAK = [{ freq: 180, dur: 0.18, type: "sawtooth", vol: 0.05, slide: 260 }];
  const FANFARE = [523, 659, 784, 1047, 784, 1047, 1319].map((freq, i) => ({ freq, dur: 0.12, type: "square", vol: 0.08, at: i * 0.08 }));
  const WHIZ = [{ freq: 600, dur: 0.5, type: "triangle", vol: 0.05, slide: 500 }];

  HB.packs.moments["birthday/beach-sunset/pup"] = {
    id: "buried-treasure",
    hint: "Psst... X marks the spot",
    create(env) {
      const { hero, GROUND, FEET, sfx, burst, banner, draw, dot, REDUCED } = env;
      let X = 60, digs = 0, phase = "x", pending = null, t = 0, found = false;
      // phase: x -> digging -> open -> (frisbee) rest -> flight -> chase -> carry -> rest
      let fris = null, rise = 0, landX = 0;

      const center = () => hero.x + hero.width / 2;
      const layout = () => { X = Math.round(env.clamp(env.LW * 0.34, 36, env.table.x - 60)); };

      function dig() {
        digs++;
        env.ground.dig(center());
        hero.busy(1.4); hero.say(digs === 3 ? "WOOF!!" : "DIG!", 0.8);
        sfx.play(CRUNCH);
        if (digs === 3) setTimeout(openChest, REDUCED ? 100 : 500);
        else { phase = "digging"; setTimeout(dig, REDUCED ? 150 : 850); }
      }

      function openChest() {
        phase = "open"; rise = 0;
        sfx.play(CREAK); sfx.play(FANFARE);
        banner("TREASURE!", "Y", 2.6, true);
        burst(X, FEET - 4, 60, { min: 25, max: 85, up: 55 });
        burst(X, FEET - 8, 20, { min: 15, max: 50, up: 40, colors: ["Y", "O", "W"] });
        hero.jump(); hero.say("TREASURE!", 1.4);
        fris = { x: X + 14, y: FEET - 2, mode: "pop", t: 0 };
        if (!found) { found = true; env.momentFound(); }
        setTimeout(() => { if (fris) { fris.mode = "rest"; phase = "rest"; fris.y = FEET - 1; } }, REDUCED ? 100 : 900);
      }

      function throwIt() {
        const dir = fris.x > env.LW * 0.4 ? -1 : 1;
        landX = Math.round(env.clamp(fris.x + dir * 58, 16, env.table.x - 40));
        fris.mode = "flight"; fris.t = 0; fris.x0 = fris.x; phase = "flight";
        sfx.play(WHIZ);
        hero.busy(5); hero.say("!", 0.6);
        hero.face(landX - center());
        hero.walkTo(landX - hero.width / 2, true);
      }

      HB.packs.moments["birthday/beach-sunset/pup"].peek = () => ({ phase, digs, fris: fris && [Math.round(fris.x), fris.mode], X });

      return {
        layout,

        update(dt) {
          t += dt;
          if (pending) {
            pending.t += dt;
            if (pending.t > 6) pending = null;
            else if (Math.abs(center() - pending.x) < 5 && hero.state === "idle") {
              pending.settle += dt;
              if (pending.settle > 0.2) { pending = null; dig(); }
            }
          }
          if (phase === "digging" && hero.state === "idle" && !pending) { /* wait for the next tap */ }
          if (phase === "open") rise = Math.min(1, rise + dt * 2.5);
          if (!fris) return;
          if (fris.mode === "pop") { fris.t += dt; fris.y = FEET - 2 - Math.round(Math.sin(Math.min(1, fris.t / 0.8) * Math.PI) * 22); }
          else if (fris.mode === "flight") {
            fris.t += dt;
            const k = Math.min(1, fris.t / 1.3);
            fris.x = fris.x0 + (landX - fris.x0) * k;
            fris.y = Math.round(FEET - 1 - Math.sin(k * Math.PI) * 48);
            if (!REDUCED && Math.floor(fris.t * 20) % 3 === 0) burst(fris.x + 3, fris.y + 1, 1, { min: 2, max: 8, colors: ["W"] });
            if (k >= 1) { fris.mode = "land"; fris.t = 0; env.ground.dig(fris.x); phase = "chase"; }
          } else if (fris.mode === "land") {
            hero.busy(3);
            if (Math.abs(center() - fris.x - 3) < 8 && hero.state === "idle") {
              fris.mode = "carry"; phase = "carry"; sfx.play([{ freq: 880, dur: 0.06, type: "triangle", vol: 0.08 }]);
              hero.say("GOT IT!", 0.8);
              hero.face(X - center());
              hero.walkTo(X + 24 - hero.width / 2, true);
            } else if (hero.state === "idle") { hero.walkTo(fris.x + 3 - hero.width / 2, true); }
          } else if (fris.mode === "carry") {
            hero.busy(2);
            fris.x = hero.headX + hero.facing * 6 - 3;
            fris.y = hero.y + 7;
            if (Math.abs(center() - (X + 24)) < 6 && hero.state === "idle") {
              fris.mode = "rest"; fris.x = X + 24 - 3; fris.y = FEET - 1; phase = "rest";
              env.hearts(hero.headX, hero.y, 3); hero.say("GOOD PUP!", 1.2);
            }
          }
        },

        drawMid(ctx) {
          if (phase === "x" || phase === "digging") {
            // the X, a dark sand-brown cross
            for (let i = 0; i < 5; i++) { dot(ctx, X - 2 + i, FEET + 2 + i * 0.8, "M"); dot(ctx, X + 2 - i, FEET + 2 + i * 0.8, "M"); }
          }
          if (digs > 0) { // the hole and its pile
            const w = 3 + digs * 2;
            for (let i = -w; i <= w; i++) { dot(ctx, X + i, FEET + 3, "I"); if (Math.abs(i) < w - 1) dot(ctx, X + i, FEET + 4, "M"); }
            for (let i = 0; i < digs * 3; i++) dot(ctx, X + w + 2 + (i % 5), FEET + 2 - Math.floor(i / 5), i % 3 ? "H" : "Y");
          }
          if (phase !== "x" && phase !== "digging") {
            const up = REDUCED ? 1 : rise;
            const y = FEET + 4 - 5 + Math.round((1 - up) * 5);
            draw(ctx, OPEN_BODY, X - 6, y - 4 + 1);
            draw(ctx, OPEN_TOP, X - 6, y - 8 - Math.round(up * 2));
          }
          if (fris && fris.mode !== "pop" && fris.mode !== "flight" && fris.mode !== "carry") draw(ctx, FRISBEE, Math.round(fris.x), Math.round(fris.y) - 2);
        },

        drawFront(ctx) {
          if (fris && (fris.mode === "pop" || fris.mode === "flight" || fris.mode === "carry")) {
            const tilt = REDUCED ? 0 : Math.floor(t * 12) % 2;
            draw(ctx, FRISBEE, Math.round(fris.x), Math.round(fris.y) - tilt);
          }
          if (phase === "open" && !REDUCED && Math.floor(t * 6) % 2) { dot(ctx, X - 4, FEET - 9, "W"); dot(ctx, X + 5, FEET - 10, "Y"); dot(ctx, X, FEET - 14, "W"); }
        },

        click(x, y) {
          if (fris && fris.mode === "rest" && env.inBox(x, y, fris.x - 4, fris.y - 7, 14, 16)) { throwIt(); return true; }
          if (phase === "x" && !pending && env.inBox(x, y, X - 12, FEET - 8, 24, 20)) {
            pending = { x: X - 6, t: 0, settle: 0 };
            hero.walkTo(X - hero.width / 2 - 6); hero.busy(3);
            return true;
          }
          return false;
        },

        next() {
          if (phase === "x" || phase === "digging") return [X, FEET + 3];
          if (fris && fris.mode === "rest") return [Math.round(fris.x + 3), Math.round(fris.y)];
          return null;
        },
      };
    },
  };
})(window.HB);
