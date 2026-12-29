window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const JUDGE = [
    "..KKKKK..",
    ".KBBBBBK.",
    "KBWWBWWBK",
    "KBWKBKWBK",
    "KBWWOWWBK",
    "KBBWWWBBK",
    "KBWWWWWBK",
    "KBWWWWWBK",
    "KKBWWWBKK",
    ".KOOKOOK.",
  ];
  const WALTZ = [523, 784, 784, 494, 784, 784, 440, 698, 698, 523, 698, 698, 587, 880, 880, 494, 784, 784, 523, 659, 784, 1047];
  const LAP = Math.PI * 2;

  HB.packs.moments["valentines/snowy-night/bunny"] = {
    id: "skating-pair",
    hint: "Psst... the pond has frozen over",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, hearts, burst, banner, floatText, state, hero, FEET } = env;
      const { pn, after, tune, seat, seated, release, tick, glint, drawPet } = HB.valentinesKit(env);
      const CX = 56, CY = FEET + 5, RX = 32, RY = 6, LAPS = 2;
      const JUDGES = [[-30, "10"], [36, "10"], [48, "♥"]];
      let phase = "ready", u = 0, spin = 0, scores = 0;

      const eight = (q) => [CX + Math.sin(q) * 21, CY + 1 + Math.sin(2 * q) * 3];
      const pair = () => (phase === "skate" ? [[...eight(u), Math.cos(u) >= 0 ? 1 : -1], [...eight(u + Math.PI), Math.cos(u) >= 0 ? -1 : 1]] : [[CX - 10, CY + 1, 1], [CX + 11, CY + 1, -1]].map(([x, y, f]) => [x, y, spin > 0 && Math.floor(spin * 9) % 2 ? -f : f]));

      function finale() {
        phase = "pose";
        spin = REDUCED ? 0 : 1.5;
        sfx.play([{ freq: 440, dur: 1.2, type: "sine", vol: 0.08, slide: 900 }]);
        after(1.5, () => { hearts(CX, CY - 26, 6); burst(CX, CY - 14, 30, { colors: ["W", "C", "p"], min: 14, max: 46, up: 26 }); });
        after(2.2, () => floatText("THE JUDGES SAY...", CX + 6, CY - 46, "W"));
        JUDGES.forEach((_, i) => after(3.4 + i * 0.7, () => { scores++; sfx.play([{ freq: [659, 784, 1047][i], dur: 0.25, type: "square", vol: 0.07 }]); }));
        after(5.8, () => { banner("FOREVER & EVER!", "p", 2.8); hearts(CX, CY - 26, 6); tune([784, 988, 1175, 1568], { gap: 0.12 }); });
        after(8.6, finish);
      }
      function finish() {
        phase = "ready"; scores = 0; spin = 0;
        const p = pn();
        hero.hide(false); p.hide(false);
        release();
        hero.jump(); p.jump();
      }

      return {
        click(x, y) {
          if (phase !== "ready") return hero.away && y > 88;
          if (!pn() || !inBox(x, y, CX - RX + 4, CY - RY, RX * 2 - 8, RY * 2 + 1)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ freq: 1568, dur: 0.3, type: "sine", vol: 0.1 }, { freq: 2093, dur: 0.4, type: "sine", vol: 0.07, at: 0.12 }]);
          seat(CX - 22, CX - 1);
          return true;
        },
        update(dt) {
          tick(dt);
          if (phase === "walk" && seated()) { phase = "skate"; u = 0; hero.hide(true); pn().hide(true); tune(WALTZ, { gap: 0.27, vol: 0.08 }); }
          if ((phase === "skate" || phase === "pose") && !hero.away) { finish(); return; }
          if (spin > 0) spin = Math.max(0, spin - dt);
          if (phase !== "skate") return;
          u = REDUCED ? LAPS * LAP : u + dt * 2;
          if (u >= LAPS * LAP) finale();
        },
        drawMid(ctx) {
          for (let y = -RY; y <= RY; y++) {
            const half = Math.round(RX * Math.sqrt(1 - (y * y) / (RY * RY + 2)));
            for (let x = -half; x <= half; x++) dot(ctx, CX + x, CY + y, Math.abs(x) > half - 2 || Math.abs(y) === RY ? "W" : (x - y * 2 + 64) % 17 < 2 ? "C" : y > 2 ? "B" : "S");
          }
          const drawn = phase === "skate" ? Math.min(u, LAP) : phase === "pose" ? LAP : 0;
          for (let q = 0; q < drawn; q += 0.05) for (const at of [q, q + Math.PI]) { const [x, y] = eight(at); dot(ctx, x, y, "W"); }
          if (phase === "ready") glint(ctx, CX + 14, CY - 3);
          JUDGES.forEach(([dx, score], i) => {
            if (i >= scores) return;
            const x = CX + dx, y = FEET - 9, w = score.length * 4 + 4;
            draw(ctx, JUDGE, x - 4, y);
            for (let r = 0; r < 9; r++) for (let c = 0; c < w; c++) dot(ctx, x - (w >> 1) + c, y - 10 + r, r === 0 || r === 8 || c === 0 || c === w - 1 ? "K" : "W");
            HB.font.text(ctx, score, x - (w >> 1) + 2, y - 8, { color: score === "♥" ? "E" : "K", outline: null });
          });
          if (!hero.away) return;
          const [a, b] = pair(), order = a[1] > b[1] ? [[b, true], [a, false]] : [[a, false], [b, true]];
          for (const [[x, y, facing], isPartner] of order) {
            drawPet(ctx, isPartner, Math.round(x - hero.width / 2), Math.round(y), facing);
            if (!REDUCED && phase === "skate" && Math.floor(env.beat(12, 2)) % 2) dot(ctx, x - facing * 8, y, "W");
          }
        },
        next() { return phase === "ready" && pn() ? [CX - 6, CY + 2] : null; },
      };
    },
  };
})(window.HB);
