window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const MIC = [".KKK.", "KgWgK", "KWgWK", "KgWgK", ".KKK.", "..K..", "..g..", "..K..", "..g..", "..K..", "..g..", "..K..", "..g..", ".KKK.", "KEEEK"];
  const BOOT = ["KKKKK...", "KOYOK...", "KOOOK...", "KOOOKKK.", "KOOOOOOK", "KPPPPPPK", ".KKKKKK."];
  const NOTE = ["..cccc", "..cccc", "..c..c", "..c..c", ".cc.cc", "ccc.cc", "cc...."];
  const NOTE_SMALL = ["..cc", "..c.", "..c.", "ccc.", "cc.."];
  const OFF_KEY = [440, 415, 622, 587, 330];
  const REPLY = [523, 659, 784];
  const CHORUS = [523, 523, 659, 784, 784, 659, 698, 880, 880, 698, 784, 1047, 988, 880, 784, 659, 698, 587, 523, 0, 1047];
  const OWL = 4;

  HB.packs.moments["valentines/city-rooftop/cat"] = {
    id: "rooftop-serenade",
    hint: "Psst... is this microphone on?",
    create(env) {
      const { REDUCED, draw, inBox, sfx, hearts, burst, banner, floatText, hero, FEET } = env;
      const { pn, after, tune, seat, seated, release, tick, glint } = HB.valentinesKit(env);
      const { tank, coon, busy, winAt } = HB.packs.sceneries["city-rooftop"].stage;
      const MX = 54, SPOT = MX - 14, notes = [];
      let phase = "ready", light = false, boot = null, choir = 0, beat = 0;

      const window6 = (i) => { const w = winAt(i); return [w.x + 5, w.y]; };
      const sing = (x, y, color) => notes.push({ x, y, color, t: 0, ph: notes.length });
      const bonk = () => [hero.headX, hero.y + 1];

      function perform() {
        phase = "sing";
        light = true;
        hero.say("LA LA LAAA!", 2.2);
        sfx.play(OFF_KEY.map((freq, i) => ({ freq, dur: 0.34, type: "sawtooth", vol: 0.05, slide: i % 2 ? -160 : 180, at: i * 0.38 })));
        for (let i = 0; i < 5; i++) after(i * 0.38, () => sing(hero.headX + 5, hero.y - 2, i % 2 ? "E" : "Y"));
        after(2.3, () => { const [x, y] = window6(OWL); floatText("PIPE DOWN!", x, y - 6, "W"); busy[OWL] = 1.2; boot = { t: 0, x, y }; sfx.play([{ freq: 900, dur: 0.6, type: "sine", vol: 0.06, slide: -600 }]); });
        after(4.6, () => { const p = pn(); p.jump(); p.say("MEOW ♥", 1.8); tune(REPLY, { gap: 0.2 }); for (let i = 0; i < 3; i++) after(i * 0.2, () => sing(p.headX - 5, p.y - 2, "p")); });
        after(6.4, () => {
          choir = 5.2;
          hero.say("LA LA LA!", 2);
          tune(CHORUS, { gap: 0.24, vol: 0.09 });
          tune(CHORUS.map((f) => f / 2), { gap: 0.24, vol: 0.05, type: "square" });
          for (let i = 0; i < 6; i++) after(i * 0.28, () => { busy[i] = 5; });
          after(1.2, () => { tank.wake = 5; });
          after(1.6, () => { coon.state = "peek"; coon.t = 5; });
          after(2.2, () => banner("ROOFTOP SERENADE!", "p", 2.8));
          after(3, () => { hero.jump(); pn().jump(); });
        });
        after(11.6, () => {
          const p = pn(), [x, y] = window6(OWL);
          hearts((hero.headX + p.headX) / 2, hero.y - 2, 6);
          burst(MX, FEET - 22, 26, { colors: ["E", "p", "W", "Y"], min: 14, max: 44, up: 30 });
          floatText("ENCORE!", x, y - 6, "Y");
        });
        after(13.4, () => { light = false; release(); phase = "ready"; });
      }

      return {
        click(x, y) {
          if (phase !== "ready" || !pn() || !inBox(x, y, MX - 6, FEET - 17, 13, 20)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ noise: true, freq: 900, dur: 0.05, vol: 0.12, q: 1 }, { noise: true, freq: 900, dur: 0.05, vol: 0.12, q: 1, at: 0.18 }]);
          floatText("TAP TAP", MX, FEET - 24, "W");
          seat(SPOT - 14, MX + 14);
          return true;
        },
        update(dt) {
          tick(dt);
          if (phase === "walk" && seated()) perform();
          if (boot && (boot.t += dt * 1.5) >= 1) {
            const [x, y] = bonk();
            boot = null;
            floatText("BONK!", x, y - 12, "Y");
            sfx.play([{ freq: 180, dur: 0.12, type: "square", vol: 0.1, slide: -80 }]);
            burst(x, y, 10, { colors: ["Y", "W"], min: 12, max: 30, up: 14 });
            env.ground.drop({ sprite: BOOT, x: x - 8, y: y - 4, vx: -12, vy: -50, life: 14 });
            hero.say("...", 1.4);
          }
          if (choir > 0) {
            choir -= dt; beat -= dt;
            if (beat <= 0) {
              beat = 0.2;
              const i = Math.floor(choir * 5) % 8, p = pn();
              if (i < 6) sing(...window6(i), ["Y", "p", "S", "G", "W", "E"][i]);
              else sing((i === 6 ? hero : p).headX, hero.y - 3, i === 6 ? "Y" : "p");
            }
          }
          for (const n of notes) n.t += dt;
          while (notes.length && notes[0].t > 2.4) notes.shift();
        },
        drawMid(ctx) {
          if (light) {
            ctx.save(); ctx.fillStyle = env.P.Y;
            for (const [half, alpha] of [[20, 0.12], [13, 0.12]]) {
              ctx.globalAlpha = alpha;
              for (let y = 10; y <= FEET + 2; y++) { const w = Math.round(3 + (half - 3) * ((y - 10) / (FEET - 8))); ctx.fillRect(SPOT + 4 - w, y, w * 2, 1); }
            }
            ctx.restore();
          }
          draw(ctx, MIC, MX - 2, FEET - MIC.length + 2);
          if (phase === "ready") glint(ctx, MX + 6, FEET - 14);
        },
        drawFront(ctx) {
          for (const n of notes) {
            const x = n.x + (REDUCED ? 0 : Math.sin(env.beat(4, env.TAU, n.t) + n.ph) * 3), y = n.y - n.t * 16;
            draw(ctx, n.t < 1.6 ? NOTE : NOTE_SMALL, x - 2, y - 6, { swaps: { c: n.color } });
          }
          if (boot) { const [x, y] = bonk(), u = boot.t; draw(ctx, BOOT, boot.x + (x - 4 - boot.x) * u, boot.y + (y - 5 - boot.y) * u - Math.sin(u * Math.PI) * 14, { flip: !REDUCED && Math.floor(u * 6) % 2 === 1 }); }
        },
        next() { return phase === "ready" && pn() ? [MX, FEET - 8] : null; },
      };
    },
  };
})(window.HB);
