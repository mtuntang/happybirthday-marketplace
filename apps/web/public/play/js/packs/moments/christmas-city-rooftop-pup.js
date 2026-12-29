/* ==========================================================================
   MOMENT: christmas + city-rooftop + pup   TANGLED LIGHTS
   A coil of string lights lies on the deck. Tap it: the pup grabs the end and zooms back and
   forth until it is wrapped in bulbs. The plug finds a socket, the whole city goes dark and the
   pup glows like a tree (the joke). It shakes the lights off and every window comes back on.
   Hooks: docs/architecture.md, "Combos".
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const COIL = [
    "...KKKKKKKK....",
    "..KRKYKGKSKR...",
    ".KGKKKKKKKKYK..",
    "KYKKRKYKSKKKGK.",
    ".KSKKKKKKKKRK..",
    "..KKGKYKRKSK.KK",
    "....KKKKKKK.KWK",
  ];
  const BULBS = ["R", "Y", "G", "S"];
  const STRANDS = [[[3, 4], [20, 10]], [[4, 9], [21, 5]], [[11, 2], [12, 14]]];
  const CHIME = [1047, 1319, 1568, 2093];

  HB.packs.moments["christmas/city-rooftop/pup"] = {
    id: "tangled-lights",
    hint: "Psst... somebody left the lights in a heap",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET, P } = env;
      const { busy, winAt } = HB.packs.sceneries["city-rooftop"].stage;
      const TX = 56, SPOT = TX + 8, LEGS = [SPOT + 36, SPOT, SPOT + 36, SPOT];
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      let phase = "ready", leg = 0, wraps = 0, dark = 0, darkTo = 0, flash = 0, resend = 0, glow = 0;

      function zap() {
        phase = "dark";
        flash = 0.3; darkTo = REDUCED ? 0.55 : 0.78; glow = 1;
        sfx.play([{ noise: true, freq: 2500, dur: 0.3, vol: 0.14, q: 0.4 }, { freq: 120, dur: 0.4, type: "sawtooth", vol: 0.1, slide: -80 }]);
        floatText("ZZT!", hero.headX, hero.y - 8, "Y");
        hero.say("OOPS!", 1.4);
        after(0.9, () => { for (const [i, s] of [[4, "OOH!"], [3, "DARK!"], [1, "HEY!"], [5, "MY SHOW!"]]) { const w = winAt(i); floatText(s, w.x + 5, w.y - 6, "W"); busy[i] = 3; } });
        after(2.8, () => hero.say("♥", 1.6));
        after(3.4, relight);
      }
      function relight() {
        phase = "relight";
        darkTo = 0; wraps = 0; glow = 0;
        sfx.play(CHIME.map((freq, i) => ({ freq, dur: 0.3, type: "triangle", vol: 0.09, at: i * 0.1 })));
        banner("LIGHTS ON!", "Y", 2.4);
        busy.fill(4);
        hero.jump();
        burst(hero.headX, hero.y + 4, 28, { colors: ["R", "Y", "G", "S", "W"], min: 14, max: 46, up: 24 });
        hearts(hero.headX, hero.y - 4, 4);
        after(2.2, () => { hero.busy(0); phase = "ready"; leg = 0; });
      }

      const cordTo = () => [hero.x + 12, hero.y + 9];

      return {
        click(x, y) {
          if (phase !== "ready" || !inBox(x, y, TX - 8, FEET - 10, 21, 14)) return false;
          env.momentFound();
          phase = "walk"; leg = 0; wraps = 0;
          sfx.play([{ freq: 1760, dur: 0.06, type: "square", vol: 0.06 }, { freq: 2349, dur: 0.1, type: "square", vol: 0.06, at: 0.06 }]);
          floatText("TANGLE!", TX + 6, FEET - 14, "Y");
          return true;
        },
        update(dt) {
          const due = timers.filter((q) => (q.s -= dt) <= 0);
          for (const q of due) { timers.splice(timers.indexOf(q), 1); q.fn(); }
          if (flash > 0) flash = Math.max(0, flash - dt);
          dark += (darkTo - dark) * Math.min(1, dt * (REDUCED ? 30 : 6));
          if (phase === "ready") return;
          hero.busy(2);
          if (phase === "walk" || phase === "run") {
            if ((resend -= dt) <= 0) {
              resend = 0.25;
              const goal = phase === "walk" ? SPOT : LEGS[leg];
              if (Math.abs(hero.x - goal) < 3 && hero.state === "idle") {
                if (phase === "walk") { phase = "run"; floatText("GRAB!", hero.headX, hero.y - 8, "W"); sfx.play([{ freq: 988, dur: 0.08, type: "triangle", vol: 0.08 }]); if (REDUCED) { wraps = 3; leg = 4; } }
                else { wraps = Math.min(3, wraps + 1); leg++; sfx.play([{ freq: 1500 + leg * 220, dur: 0.1, type: "triangle", vol: 0.07 }]); }
                if (leg >= LEGS.length || (REDUCED && phase === "run")) { zap(); return; }
              } else if (hero.state !== "jump") hero.walkTo(goal + 1.3 * Math.sign(goal - hero.x), phase === "run");
            }
          }
        },
        drawMid(ctx) {
          if (phase === "ready" || phase === "walk") {
            draw(ctx, COIL, TX - 7, FEET - 6);
            if (phase === "ready" && (REDUCED || Math.floor(env.beat(1.5, 3)) % 3 === 0)) for (const [i, j] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) dot(ctx, TX + 10 + i, FEET - 9 + j, i || j ? "W" : "Y");
          }
          if (phase === "run") draw(ctx, COIL.slice(0, 5), TX - 7, FEET - 4);
        },
        drawFront(ctx) {
          const lit = phase === "dark" || phase === "relight";
          if (phase === "run" && !hero.away) {
            const [x1, y1] = cordTo(), x0 = TX + 3, y0 = FEET - 3, n = Math.max(2, Math.abs(x1 - x0));
            for (let i = 0; i <= n; i++) {
              const u = i / n, x = Math.round(x0 + (x1 - x0) * u), y = Math.round(y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * 3);
              dot(ctx, x, y, i % 4 === 0 ? BULBS[(i >> 2) % 4] : "K");
            }
          }
          if (dark > 0.01) { ctx.save(); ctx.globalAlpha = dark; ctx.fillStyle = P.K; ctx.fillRect(-2, -env.SKY - 2, env.LW + 4, env.SKY + 124); ctx.restore(); }
          if (wraps > 0 && !hero.away) {
            const pulse = lit && !REDUCED ? Math.floor(state.t * 5) : 0;
            if (lit && glow) {
              ctx.save(); ctx.globalAlpha = 0.2; ctx.fillStyle = P.Y;
              for (const r of [14, 9]) for (let y = -r; y <= r; y++) { const half = Math.round(Math.sqrt(r * r - y * y) * 1.5); ctx.fillRect(hero.x + 12 - half, hero.y + 8 + y, half * 2, 1); }
              ctx.restore();
            }
            STRANDS.slice(0, wraps).forEach(([[ax, ay], [bx, by]], s) => {
              const n = 6;
              for (let i = 0; i <= n; i++) {
                const u = i / n, x = hero.x + Math.round(ax + (bx - ax) * u), y = hero.y + Math.round(ay + (by - ay) * u);
                const c = BULBS[(i + s + pulse) % 4];
                dot(ctx, x, y, c); dot(ctx, x + 1, y, c); dot(ctx, x, y + 1, i % 2 ? "K" : c); dot(ctx, x + 1, y + 1, "K");
              }
            });
          }
          if (flash > 0) { ctx.save(); ctx.globalAlpha = Math.min(0.85, flash * 3); ctx.fillStyle = P.W; ctx.fillRect(-2, -env.SKY - 2, env.LW + 4, env.SKY + 124); ctx.restore(); }
        },
        next() { return phase === "ready" ? [TX + 3, FEET - 3] : null; },
      };
    },
  };
})(window.HB);
