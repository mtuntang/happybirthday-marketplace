/* ==========================================================================
   MOMENT: birthday + meadow + pup   MOLE PARTY
   Tap the grass: the pup trots over and digs a molehill. A mole in a party hat
   pops up and toots a horn. Three digs and the whole family climbs out in a
   conga line. Nothing is drawn or started until the player taps the ground.
   (Hook reference: docs/architecture.md, "Combos".)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* a mole in a party hat, 9 x 10: hat, face with a pink nose, little feet */
  const MOLE = [
    "....Y....",
    "...KpK...",
    "..KpmpK..",
    ".KDDDDDK.",
    "KDKDDDKDK",
    "KDDDpDDDK",
    "KDgDDDgDK",
    ".KDDDDDK.",
    ".KDDDDDK.",
    "..KK.KK..",
  ];
  const MOLE_FEET = [
    "....Y....",
    "...KpK...",
    "..KpmpK..",
    ".KDDDDDK.",
    "KDKDDDKDK",
    "KDDDpDDDK",
    "KDgDDDgDK",
    ".KDDDDDK.",
    ".KDDDDDK.",
    ".KK...KK.",
  ];
  /* the horn: a little striped cone at the mole's mouth */
  const HORN = ["..KKK", "KYYRK", "KYRKK", ".KKK."];
  const MOUND = [
    "...KKKKK...",
    ".KKRRRRRKK.",
    "KRRRRRRPPPK",
    "KPPPPPPPPPK",
  ];
  const TOOT = [{ freq: 392, dur: 0.11, type: "square", vol: 0.1 }, { freq: 523, dur: 0.2, type: "square", vol: 0.1, at: 0.12 }];
  const FANFARE = [392, 523, 659, 784, 659, 784, 1047].map((freq, i) => ({ freq, dur: 0.12, type: "square", vol: 0.09, at: i * 0.09 }));

  HB.packs.moments["birthday/meadow/pup"] = {
    id: "mole-party",
    hint: "Psst... tap the grass and see what the pup digs up",
    create(env) {
      const { hero, GROUND, FEET, sfx, burst, floatText, banner, draw, REDUCED } = env;
      const mounds = [];       // { x, moles: n }
      const moles = [];        // { x, y0, t, mode: "pop" | "conga", i, dir }
      let pending = null, digs = 0, conga = 0, found = false;

      const free = (x) => x > 10 && x < env.table.x - 36;
      const center = () => hero.x + hero.width / 2;

      function dig(x) {
        digs++;
        env.ground.dig(x);
        hero.busy(1.4);
        hero.say("DIG DIG!", 1);
        const mx = Math.round(env.clamp(x + hero.facing * 17, 14, env.table.x - 38));
        setTimeout(() => env.ground.dig(x), 220);
        setTimeout(() => {
          mounds.push({ x: mx });
          if (mounds.length > 3) mounds.shift();
          burst(mx, FEET - 2, 10, { min: 15, max: 40, up: 25, colors: ["R", "P", "O", "G"] });
          moles.push({ x: mx, t: 0, mode: "pop", life: digs % 3 === 0 ? 1.7 : 2.5 });
          if (digs % 3 === 0) { conga = 1; moles[moles.length - 1].lead = true; }
        }, REDUCED ? 100 : 480);
      }

      function pop(m) {
        sfx.play(TOOT);
        floatText(["TOOT!", "PARTY!", "HONK!"][digs % 3], m.x, FEET - 17, "p");
        if (!found) { found = true; env.momentFound(); }
      }

      HB.packs.moments["birthday/meadow/pup"].peek = () => ({ digs, pend: pending ? [Math.round(pending.x), +pending.t.toFixed(1), +pending.settle.toFixed(2)] : null, mounds: mounds.length, moles: moles.length, conga: moles.filter((m) => m.mode === "conga").length });

      return {
        update(dt) {
          if (pending) {
            pending.t += dt;
            hero.busy(1);
            if (pending.t > 5) pending = null;
            else if (Math.abs(center() - pending.x) < 5 && hero.state === "idle") {
              pending.settle += dt;
              if (pending.settle > 0.25) { const x = center(); pending = null; dig(x); }
            }
          }
          for (let i = moles.length - 1; i >= 0; i--) {
            const m = moles[i];
            m.t += dt;
            if (m.mode === "pop") {
              if (!m.tooted && m.t > 0.3) { m.tooted = true; pop(m); }
              if (m.lead && !m.spawned && m.t > 0.9) {
                m.spawned = true;
                banner("MOLE PARTY!", "p", 2.6, true);
                sfx.play(FANFARE);
                hero.say("WOW!", 1.4); hero.jump();
                const dir = m.x < env.LW / 2 - 20 ? -1 : 1;
                for (let k = 0; k < 6; k++) moles.push({ x: m.x, t: -k * 0.42, mode: "conga", dir, k, y: 0 });
                burst(m.x, FEET - 14, 36, { min: 25, max: 70, up: 40 });
                m.lead = false;
              }
              if (m.t > m.life) moles.splice(i, 1);
            } else if (m.t > 0) {
              m.x += m.dir * 22 * dt;
              if (Math.floor(m.t * 8) % 4 === 0 && !m.blown && m.k % 2 === 0) { m.blown = true; sfx.play([{ freq: 440 + m.k * 60, dur: 0.07, type: "square", vol: 0.05 }]); }
              if (Math.floor(m.t * 8) % 4 !== 0) m.blown = false;
              if (m.x < -12 || m.x > env.LW + 12) moles.splice(i, 1);
            }
          }
          if (conga && !moles.some((m) => m.mode === "conga" || m.lead)) {
            if (!moles.length) conga = 0;
          }
        },

        drawMid(ctx, t) {
          for (const m of moles) {
            if (m.mode === "pop") {
              const k = Math.min(1, Math.max(0, m.t / 0.3)), out = m.t > m.life - 0.3 ? Math.min(1, (m.t - m.life + 0.3) / 0.15) : 0;
              const rise = REDUCED ? 8 : Math.round(8 * (k - out));
              draw(ctx, MOLE, m.x - 4, FEET + 1 - rise - 2 + (REDUCED ? 0 : Math.round(Math.sin(m.t * 18) * (m.tooted ? 0.6 : 0))));
              if (m.tooted && out < 0.5) draw(ctx, HORN, m.x + 3, FEET - 8 - 2 + (Math.floor(m.t * 8) % 2));
            }
          }
          for (const d of mounds) draw(ctx, MOUND, d.x - 5, FEET - 2);
          for (const m of moles) {
            if (m.mode !== "conga" || m.t <= 0) continue;
            const hop = REDUCED ? 0 : Math.floor(m.t * 8 + m.k) % 2;
            draw(ctx, hop ? MOLE_FEET : MOLE, m.x - 4, FEET - 9 - hop, { flip: false });
            if (!REDUCED && Math.floor(m.t * 8 + m.k) % 4 < 2) draw(ctx, HORN, m.x + (m.dir > 0 ? 3 : -8), FEET - 7 - hop, { flip: m.dir < 0 });
          }
        },

        click(x, y) {
          if (y < GROUND + 2 || !free(x)) return false;
          if (!pending && !conga) pending = { x, t: 0, settle: 0 };
          else if (pending) { pending.x = x; pending.t = 0; }
          return false; // the pup still trots over
        },

        next() {
          if (conga && moles.length) return null;
          return [Math.round(36 + (digs % 3) * 34), GROUND + 12];
        },
      };
    },
  };
})(window.HB);
