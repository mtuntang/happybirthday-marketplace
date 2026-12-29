/* ==========================================================================
   MOMENT: valentines + moon + pup   HEART CRATER
   A love note lies in the dust. Tap it: one pup clears its throat to read it out, and a meteor lands in
   the middle of the sentence. Twice (the joke). The third one is big and pink, and when the dust
   settles it has said it for them: a crater in the shape of a heart.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const NOTE = ["KKKKKKKKKKK", "KWWWWWWWWWK", "KWRRWRRWWWK", "KWRRRRRWggK", "KWWRRRWWWWK", "KWWWRWWgggK", "KKKKKKKKKKK"];
  const ROCK = ["..KKKK..", ".KgggDK.", "KgWggDDK", "KggDgggK", "KgggggDK", "KDggDgDK", ".KDDDDK.", "..KKKK.."];
  const HEART = [".KKK...KKK.", "KpRRK.KRRRK", "KpWRRKRRRmK", "KpRRRRRRRmK", "KRRRRRRRRmK", ".KRRRRRRmK.", "..KRRRRmK..", "...KRRmK...", "....KmK....", ".....K....."];

  HB.packs.moments["valentines/moon/pup"] = {
    id: "heart-crater",
    hint: "Psst... there is a note in the dust",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET } = env;
      const { earth, aliens } = HB.packs.sceneries.moon.stage, SC = HB.packs.sceneries.moon;
      const TX = 60;
      let rock = null, holes = 0, crater = 0, shakeT = 0, flash = 0;
      const kit = HB.moonKit(env, () => { rock = null; holes = 0; crater = 0; });
      const { pn, after, play, thud, tune } = kit;

      const speak = (line, then) => { hero.say(line, 1.3); sfx.play([{ freq: 440, dur: 0.1, type: "square", vol: 0.04 }, { freq: 520, dur: 0.1, type: "square", vol: 0.04, at: 0.14 }]); after(0.95, then); };
      function meteor(big, then) {
        const x0 = TX + 74, y0 = -env.SKY - 10;
        sfx.play([{ freq: big ? 900 : 1500, dur: 0.6, type: "sine", vol: 0.08, slide: big ? -700 : -1200 }]);
        play(big ? 0.9 : 0.55, (u) => { rock = { x: x0 + (TX - x0) * u, y: y0 + (FEET - y0) * u, big }; }, () => {
          rock = null; shakeT = big ? 0.7 : 0.35;
          thud(big ? 0.24 : 0.18);
          floatText(big ? "KABOOOM!" : "BOOM!", TX, FEET - 26, big ? "p" : "Y");
          burst(TX, FEET, big ? 46 : 24, { colors: big ? ["p", "m", "W", "R"] : ["W", "g", "D"], min: 16, max: big ? 62 : 44, up: 30 });
          hero.jump(); pn()?.jump();
          then();
        });
      }
      function read() {
        speak("I LO...", () => meteor(false, () => { holes = 1;
          after(1.5, () => speak("I LOVE Y...", () => meteor(false, () => { holes = 2;
            after(1.3, () => { hero.say("...", 1.2); });
            after(2.7, () => meteor(true, () => { holes = 0; flash = 1; play(1.4, (u) => { crater = u; }, answer); }));
          })));
        }));
      }
      function answer() {
        tune([523, 659, 784, 1047, 1319], { gap: 0.14 });
        pn()?.say("ME TOO!", 2.2);
        after(1.2, () => {
          banner("I LOVE YOU TOO!", "p", 2.8);
          hero.say("♥", 2.4); pn()?.say("♥", 2.4);
          hearts(TX, FEET - 14, 7); earth.smile = 4; aliens.forEach((a) => { a.hi = 3.5; });
        });
        after(6, kit.end);
      }
      const inHeart = (x, y) => { const a = x / 12, b = -y / 7.5 + 0.12; return (a * a + b * b - 0.62) ** 3 - a * a * b ** 3 * 1.15 <= 0; };

      return {
        click(x, y) {
          if (kit.acting || !pn() || !inBox(x, y, TX - 7, FEET - 7, 15, 14)) return false;
          kit.begin([TX - 42, TX + 18], read);
          floatText("AHEM...", TX, FEET - 16, "W");
          return true;
        },
        update(dt) { shakeT = Math.max(0, shakeT - dt); flash = Math.max(0, flash - dt * 2); kit.tick(dt); },
        drawMid(ctx) {
          if (!kit.acting) { draw(ctx, NOTE, TX - 5, FEET - 4); if (pn()) kit.glint(ctx, TX + 6, FEET - 5); }
          for (let i = 0; i < holes; i++) { const cx = TX + (i ? 7 : -6), cy = FEET + 1 + i * 3; for (let y = -3; y <= 3; y++) for (let x = -8; x <= 8; x++) { const d = (x / 7) ** 2 + (y / 2.4) ** 2; if (d <= 1) dot(ctx, cx + x, cy + y, SC.shadow); else if (d < 1.5) dot(ctx, cx + x, cy + y, SC.tapSpark); } }
          if (!crater) return;
          const glow = REDUCED || Math.sin(env.beat(4, env.TAU)) > 0;
          for (let y = -9; y <= 9; y++) for (let x = -14; x <= 14; x++) {
            const inside = inHeart(x, y), rim = !inside && (inHeart(x - 1, y) || inHeart(x + 1, y) || inHeart(x, y - 1) || inHeart(x, y + 1));
            if (inside) dot(ctx, TX + x, FEET + 3 + y, crater < 0.5 ? SC.shadow : inHeart(x * 1.35, y * 1.35) ? (glow ? "p" : "m") : "m");
            else if (rim) dot(ctx, TX + x, FEET + 3 + y, "W");
          }
          if (shakeT > 0 && !REDUCED) for (let i = 0; i < 12; i++) dot(ctx, TX - 40 + ((i * 47 + Math.floor(state.t * 30) * 13) % 80), FEET - 2 - (i % 4), "g");
        },
        drawFront(ctx) {
          if (flash > 0.5 && !REDUCED) { ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = env.P.p; ctx.fillRect(0, -env.SKY, env.LW, env.SKY + env.LH); ctx.restore(); }
          if (!rock) return;
          for (let k = 4; k < 30; k++) for (let j = -2; j <= 2; j++) if ((k + j + Math.floor(state.t * 20)) % 3 && Math.abs(j) < 3 - k / 14) dot(ctx, rock.x + k * 0.6, rock.y - k * 0.95 + j, rock.big ? (k < 14 ? "W" : "p") : k < 12 ? "Y" : "O");
          if (rock.big) draw(ctx, HEART, rock.x - 5, rock.y - 5); else draw(ctx, ROCK, rock.x - 4, rock.y - 4);
        },
        next() { return kit.acting || !pn() ? null : [TX, FEET - 1]; },
      };
    },
  };
})(window.HB);
