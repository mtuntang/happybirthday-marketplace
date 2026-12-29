/* ==========================================================================
   MOMENT: christmas + city-rooftop + cat   STAR CAT
   A tiny tree stands on the deck with three baubles. Tap it: the cat looks you in the eye and
   bats the baubles off one at a time while the neighbours gasp (the joke). Then the star slides
   off the top and lands on the cat's head. The tree lights up around its new topper.
   Hooks: docs/architecture.md, "Combos".
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const HALF = [0, 1, 2, 3, 2, 3, 4, 3, 4, 5, 4, 5, 6];
  const TREE = [
    ...HALF.map((h) => {
      const pad = 6 - h, inner = 1 + 2 * h;
      const fill = Array.from({ length: inner }, (_, j) => (j === 0 ? "L" : j >= inner - 2 ? "T" : "G")).join("");
      return ".".repeat(pad) + "K" + fill + "K" + ".".repeat(pad);
    }),
    ".....KZZZK.....",
    ".....KKKKK.....",
  ];
  const STAR = ["...K...", "..KYK..", "KKKYKKK", "KYYWYYK", ".KYYYK.", ".KYKYK.", "..K.K.."];
  const ORN = [".KK.", "KRWK", "KRRK", ".KK."];
  // where each bauble hangs on the tree (top-left), its colour and the pitch of its tink
  const BAUBLES = [{ x: 2, y: 8, c: "R", f: 1319 }, { x: 9, y: 10, c: "S", f: 1568 }, { x: 5, y: 5, c: "Y", f: 1760 }];
  const WISH = [392, 523, 523, 587, 523, 494, 440, 440, 440, 587, 659, 587, 523, 494, 392];

  HB.packs.moments["christmas/city-rooftop/cat"] = {
    id: "star-cat",
    hint: "Psst... that little tree looks very bat-able",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET } = env;
      const { busy, winAt } = HB.packs.sceneries["city-rooftop"].stage;
      const TX = 68, SPOT = TX - 24, TOP = FEET - TREE.length - 1;
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      let phase = "ready", resend = 0, on = [true, true, true], fallen = [], star = "tree", flight = null, lights = false;

      const gasp = (i, text) => { const w = winAt(i); floatText(text, w.x + 5, w.y - 6, "W"); busy[i] = 3; };
      function bat(i) {
        if (!REDUCED) hero.jump();
        after(REDUCED ? 0 : 0.28, () => {
          on[i] = false;
          const b = BAUBLES[i];
          fallen.push({ x: TX + b.x, y: TOP + b.y, vx: 16 + i * 4, vy: -26, c: b.c, f: b.f, bounces: 0, rest: REDUCED });
          if (REDUCED) { const f = fallen[fallen.length - 1]; f.x = TX + 17 + i * 6; f.y = FEET - 3; }
          sfx.play([{ noise: true, freq: 700, dur: 0.05, vol: 0.1, q: 0.8 }]);
          gasp([1, 4, 3][i], ["NOOO!", "HOO!", "HUH?!"][i]);
        });
      }
      function dropStar() {
        phase = "star";
        const x0 = TX + 4, y0 = TOP - 7;
        flight = { t: 0, dur: REDUCED ? 0.05 : 0.9, x0, y0 };
        star = "air";
        sfx.play([{ freq: 1568, dur: 0.5, type: "sine", vol: 0.07, slide: -700 }]);
      }
      function crowned() {
        star = "head";
        sfx.play([{ freq: 880, dur: 0.1, type: "square", vol: 0.09 }, { freq: 1319, dur: 0.3, type: "triangle", vol: 0.1, at: 0.08 }]);
        floatText("BONK!", hero.headX, hero.y - 12, "Y");
        hero.say("MROW?", 1.4);
        after(1.2, () => {
          lights = true; phase = "glow";
          sfx.play(WISH.map((freq, i) => ({ freq, dur: 0.2, type: "triangle", vol: 0.07, at: i * 0.2 })));
          banner("STAR CAT!", "Y", 2.8);
          busy.fill(5);
          hearts(hero.headX, hero.y - 6, 5);
          burst(TX + 6, TOP + 6, 26, { colors: ["Y", "W", "R", "G", "S"], min: 14, max: 44, up: 20 });
        });
        after(4.8, () => { star = "tree"; on = [true, true, true]; fallen = []; lights = false; hero.say("♥", 1.6); hero.busy(0); phase = "ready"; });
      }
      function start() {
        phase = "bat";
        hero.face(1);
        hero.say("...", 1.1);
        [1.4, 2.8, 4.2].forEach((s, i) => after(REDUCED ? 0.4 * (i + 1) : s, () => bat(i)));
        after(REDUCED ? 1.8 : 5.8, dropStar);
      }

      return {
        click(x, y) {
          if (phase !== "ready" || !inBox(x, y, TX - 3, TOP - 8, 19, TREE.length + 12)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ freq: 1568, dur: 0.1, type: "triangle", vol: 0.09 }, { freq: 2093, dur: 0.2, type: "triangle", vol: 0.09, at: 0.08 }]);
          floatText("ORNAMENTS!", TX + 6, TOP - 10, "R");
          return true;
        },
        update(dt) {
          const due = timers.filter((q) => (q.s -= dt) <= 0);
          for (const q of due) { timers.splice(timers.indexOf(q), 1); q.fn(); }
          for (const f of fallen) {
            if (f.rest) continue;
            f.vy += 150 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
            if (f.y > FEET - 2) {
              f.y = FEET - 2; f.bounces++;
              sfx.play([{ freq: f.f, dur: 0.14, type: "triangle", vol: 0.08 }, { freq: f.f * 1.5, dur: 0.1, type: "triangle", vol: 0.04, at: 0.05 }]);
              if (f.bounces >= 3) { f.rest = true; f.vx = 0; } else { f.vy *= -0.45; f.vx *= 0.6; }
            }
          }
          if (phase === "ready") return;
          hero.busy(2);
          if (phase === "walk" && (resend -= dt) <= 0) {
            resend = 0.3;
            if (Math.abs(hero.x - SPOT) < 3 && hero.state === "idle") start();
            else if (hero.state !== "jump") hero.walkTo(SPOT + 1.3 * Math.sign(SPOT - hero.x));
          }
          if (flight) {
            flight.t += dt / flight.dur;
            if (flight.t >= 1) { flight = null; crowned(); }
          }
        },
        drawMid(ctx) {
          draw(ctx, TREE, TX, TOP);
          if (lights) for (let i = 0; i < 9; i++) { const y = TOP + 3 + i, h = HALF[Math.min(12, i + 3)], x = TX + 7 + ((i * 5) % 7) - 3; if (Math.abs(x - TX - 7) < h) dot(ctx, x, y, ["R", "Y", "S", "W"][(i + (REDUCED ? 0 : Math.floor(state.t * 4))) % 4]); }
          if (star === "tree") draw(ctx, STAR, TX + 4, TOP - 7);
          BAUBLES.forEach((b, i) => { if (on[i]) draw(ctx, ORN, TX + b.x, TOP + b.y, { swaps: { R: b.c } }); });
          if (phase === "ready" && (REDUCED || Math.floor(env.beat(1.5, 3)) % 3 === 0)) for (const [i, j] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) dot(ctx, TX + 15 + i, TOP + 10 + j, i || j ? "W" : "Y");
        },
        drawFront(ctx) {
          for (const f of fallen) draw(ctx, ORN, f.x, f.y - 3, { swaps: { R: f.c } });
          if (star === "head") draw(ctx, STAR, hero.headX - 3, hero.y - 7);
          if (flight) {
            const u = Math.min(1, flight.t), tx = hero.headX - 3, ty = hero.y - 7;
            draw(ctx, STAR, flight.x0 + (tx - flight.x0) * u, flight.y0 + (ty - flight.y0) * u - Math.sin(u * Math.PI) * 10, { flip: !REDUCED && u > 0.2 && Math.floor(u * 8) % 2 === 1 });
          }
        },
        next() { return phase === "ready" ? [TX + 6, FEET - 6] : null; },
      };
    },
  };
})(window.HB);
