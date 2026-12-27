/* ==========================================================================
   MOMENT: birthday + city-rooftop + bunny   UP, UP AND AWAY
   A bunch of balloons is tied to a sandbag on the deck. Tap it: the bunny grabs the strings
   and the bunch lifts it past the windows (the neighbours wave) until the balloons catch on the
   string lights and pop, one by one. The last one lowers it softly home and is let go with a heart.
   Hooks: docs/architecture.md, "Combos".
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BAG = ["..KKK..", ".KZZZK.", "KZHZZZK", "KZZZZZK", ".KKKKK."];
  const WIRE_Y = 9;
  const RAMPS = ["pink", "yellow", "mint", "blue", "coral"];
  const SPREAD = [[-9, 4], [-4, -3], [1, -6], [6, -2], [11, 5]];
  const POPS = [0.9, 1.6, 2.3, 3.0];

  HB.packs.moments["birthday/city-rooftop/bunny"] = {
    id: "up-up-and-away",
    hint: "Psst... those balloons look strong",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET } = env;
      const { busy, winAt } = HB.packs.sceneries["city-rooftop"].stage;
      const { sprites, anchors } = HB.pack.character, hat = HB.pack.occasion.hat;
      const TX = 56, SPOT = TX - 14;
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      let phase = "ready", resend = 0, x0 = 0, y0 = 0, y = 0, T = 0, alive = [], last = true, rising = 0;
      const ytop = () => 36;

      const pet = (ctx, x, top) => {
        for (const [s, dx, dy] of [[sprites.body, 0, 0], [sprites.legs.stand, 0, anchors.legs.y], [sprites.tail[0], anchors.tail.x, anchors.tail.y]]) draw(ctx, s, x + dx, top + dy);
        if (hat) draw(ctx, hat.sprite, x + anchors[hat.anchor].x, top + anchors[hat.anchor].y);
      };
      const px = () => x0 + (REDUCED ? 0 : Math.round(30 * Math.max(0, Math.min(1, (y0 - y) / (y0 - ytop())) ) + Math.sin(T * 2.4) * 2));
      const holdAt = () => [px() + 14, y + 20];

      function lift() {
        phase = "up"; T = 0;
        x0 = hero.x; y0 = hero.y; y = y0;
        hero.hide(true);
        alive = [0, 1, 2, 3, 4];
        sfx.play([{ freq: 300, dur: 0.5, type: "sine", vol: 0.09, slide: 700 }]);
        floatText("WHOA!", x0 + 14, y0 - 10, "Y");
        [0.6, 1.4, 2.2].forEach((s, i) => after(s, () => { const w = winAt([4, 3, 1][i]); floatText(["HOO!", "BYE!", "WAVE!"][i], w.x + 5, w.y - 6, "W"); busy[[4, 3, 1][i]] = 3; }));
        after(REDUCED ? 0.4 : 3.2, () => { phase = "pop"; rising = 0; if (REDUCED) y = ytop(); POPS.forEach((s, i) => after(s, () => popOne(i))); after(POPS[3] + 0.5, () => { phase = "down"; }); });
      }
      function popOne(i) {
        const [bx, by] = balloonAt(alive[0]);
        alive.shift();
        sfx.play([{ noise: true, freq: 1800, dur: 0.1, vol: 0.14, q: 0.7 }, { freq: 500, dur: 0.08, type: "square", vol: 0.06, slide: -300 }]);
        burst(bx + 4, by + 4, 10, { colors: [RAMPS[i] === "yellow" ? "Y" : "p", "W", "C"], min: 10, max: 30, up: 12 });
        floatText(["POP!", "POP!", "POP!", "POP!"][i], bx, by - 6, "W");
        if (!REDUCED) y += 5;
      }
      function land() {
        phase = "landed";
        hero.hide(false);
        hero.jump();
        sfx.play([{ freq: 220, dur: 0.1, type: "triangle", vol: 0.1 }, { freq: 330, dur: 0.1, type: "triangle", vol: 0.08, at: 0.08 }]);
        after(0.5, () => { last = false; const [bx, by] = [x0 + 14, y0 - 8]; floatText("♥", bx, by - 12, "p"); hearts(x0 + 14, y0 - 6, 5); banner("HAPPY BIRTHDAY!", "p", 2.6); burst(x0 + 14, y0 - 20, 24, { colors: ["Y", "p", "C", "L", "O"], min: 14, max: 44, up: 30 }); busy.fill(4); sfx.play([523, 659, 784, 1047].map((freq, i) => ({ freq, dur: 0.2, type: "triangle", vol: 0.08, at: i * 0.12 }))); });
        after(2.4, () => { hero.busy(0); alive = []; last = true; phase = "ready"; });
      }
      function balloonAt(i) {
        const [hx, hy] = holdAt(), [dx, dy] = SPREAD[i];
        const bob = REDUCED ? 0 : Math.round(Math.sin(T * 3 + i) * 1);
        return [hx + dx - 4, hy - 34 + dy + bob];
      }

      return {
        click(x, yy) {
          if (phase !== "ready" || !inBox(x, yy, TX - 8, FEET - 22, 17, 26)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ freq: 880, dur: 0.1, type: "triangle", vol: 0.08 }, { freq: 1175, dur: 0.14, type: "triangle", vol: 0.08, at: 0.08 }]);
          floatText("TUG TUG", TX, FEET - 28, "W");
          return true;
        },
        update(dt) {
          T += dt;
          const due = timers.filter((q) => (q.s -= dt) <= 0);
          for (const q of due) { timers.splice(timers.indexOf(q), 1); q.fn(); }
          if (phase === "ready") return;
          hero.busy(2);
          if (phase === "walk" && (resend -= dt) <= 0) {
            resend = 0.3;
            if (Math.abs(hero.x - SPOT) < 3 && hero.state === "idle") { phase = "grab"; hero.face(1); hero.jump(); after(0.5, lift); }
            else if (hero.state !== "jump") hero.walkTo(SPOT + 1.3 * Math.sign(SPOT - hero.x));
          }
          if (["up", "pop", "down"].includes(phase) && !hero.away) { phase = "ready"; timers.length = 0; alive = []; last = true; hero.busy(0); return; }
          if (phase === "up" && !REDUCED) y = y0 + (ytop() - y0) * (1 - (1 - Math.min(1, T / 3.2)) ** 2);
          if (phase === "down") { y = REDUCED ? y0 : Math.min(y0, y + dt * 24); if (y >= y0) land(); }
        },
        drawMid(ctx) {
          if (phase === "ready" || phase === "walk" || phase === "grab") {
            draw(ctx, BAG, TX - 3, FEET - 3);
            const t = REDUCED ? 0 : state.t;
            RAMPS.forEach((name, i) => {
              const [dx, dy] = SPREAD[i], sway = Math.round(Math.sin(t * 1.4 + i) * 1);
              for (let k = 0; k < 14 + (dy < 0 ? 6 : 0); k++) dot(ctx, TX + dx / 2 + sway * (k / 14) + 1, FEET - 4 - k, "g");
              draw(ctx, HB.SPRITES.BALLOON, TX + dx - 4 + sway, FEET - 30 + dy, { swaps: { a: HB.BALLOON_RAMPS[name][0], b: HB.BALLOON_RAMPS[name][1], c: HB.BALLOON_RAMPS[name][2] } });
            });
          }
          if (["landed"].includes(phase) && last) draw(ctx, BAG, TX - 3, FEET - 3);
        },
        drawFront(ctx) {
          if (["up", "pop", "down"].includes(phase)) {
            const x = px(), [hx, hy] = holdAt();
            pet(ctx, x, y);
            alive.forEach((i) => {
              const [bx, by] = balloonAt(i);
              for (let k = 0; k <= 30; k++) { const u = k / 30; dot(ctx, Math.round(bx + 4 + (hx - bx - 4) * u), Math.round(by + 10 + (hy - by - 10) * u), "g"); }
              draw(ctx, HB.SPRITES.BALLOON, bx, by, { swaps: { a: HB.BALLOON_RAMPS[RAMPS[i]][0], b: HB.BALLOON_RAMPS[RAMPS[i]][1], c: HB.BALLOON_RAMPS[RAMPS[i]][2] } });
            });
          }
        },
        next() { return phase === "ready" ? [TX, FEET - 6] : null; },
      };
    },
  };
})(window.HB);
