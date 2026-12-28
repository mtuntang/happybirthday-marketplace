/* ==========================================================================
   MOMENT: christmas + moon + bunny   SPECIAL DELIVERY
   A carrot waits on a plate for Santa. Tap it: a flying saucer in a Santa hat comes for the carrot,
   and its beam takes the bunny as well (the joke). The aliens stare. A moment later the saucer brings
   the bunny back, with a present as an apology.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const PLATE = ["...G.G...", "...KGK...", "..KOYOK..", "...KOK...", "KWWWWWWWK", ".KKKKKKK."];
  const SAUCER = [
    "...........KKKKKKK...........",
    ".........KKCCCCCCCKK.........",
    "........KCCKGGGKCCCCK........",
    "........KCWKGGGGGKCCK........",
    "........KCGKGKGKGKGCK........",
    ".....KKKKKKKKKKKKKKKKKKK.....",
    "..KKKgggWWWWWWWWWWWWWgggKKK..",
    ".KggggggggggggggggggggggggK..",
    "KgRggggYggggGggggRggggYgggGK.",
    ".KKKKPPPPPPPPPPPPPPPPPPPKKK..",
    ".....KKKKKKKKKKKKKKKKKKK.....",
  ];
  const HAT = ["...KKK...", "..KRRRKK.", ".KRRRRKWK", ".KRRRRRK.", "KWWWWWWWK", "KKKKKKKKK"];
  const GIFT = ["..KKK.KKK..", ".KYYKYKYYK.", "KKKKKYKKKKK", "KGGGGYGGGGK", "KGGGGYGGGGK", "KYYYYYYYYYK", "KGGGGYGGGGK", "KGGGGYGGGGK", "KKKKKKKKKKK"];
  const CARROT = ["G.G", "KGK", "OYO", "OOO", ".O."];
  const PILE = [
    "......G.G.G......",
    ".......GGG.......",
    "......KKGKK......",
    "......KOYOK......",
    "..G.G.KOYOK.G.G..",
    "..GGG.KOOOK.GGG..",
    ".KKGKKKKOKKKKGKK.",
    ".KOYOKKKOKKKOYOK.",
    ".KOYOOKKKKKOOYOK.",
    "..KOOOK...KOOOK..",
    "...KOK.....KOK...",
    "....K.......K....",
  ];

  HB.packs.moments["christmas/moon/bunny"] = {
    id: "special-delivery",
    hint: "Psst... somebody up there is hungry",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET } = env;
      const { aliens, earth } = HB.packs.sceneries.moon.stage;
      const TX = 72, SPOT = TX - 27, HOVER = 44;
      let ship = null, beam = false, rider = null, plate = true, gift = null, carrots = false;
      const kit = HB.moonKit(env, () => { ship = null; beam = false; rider = null; plate = true; gift = null; carrots = false; });
      const { after, play, tune, home } = kit, ease = (u) => u * u * (3 - 2 * u);
      const hum = () => sfx.play([0, 0.25, 0.5, 0.75].map((at, i) => ({ freq: i % 2 ? 520 : 390, dur: 0.24, type: "sine", vol: 0.07, at, slide: i % 2 ? -120 : 120 })));
      const fly = (x0, y0, x1, y1, dur, then) => { hum(); play(dur, (u) => { const k = ease(u); ship = { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k }; }, then); };

      function arrive() {
        const [bx, by] = home(), far = env.LW + 24, mid = Math.round((bx + TX) / 2);
        fly(far, 10 - env.SKY * 0.4, mid, HOVER, 1.8, () => {
          floatText("HO HO BEEP!", mid, HOVER - 24, "W");
          after(0.9, () => {
            beam = true; hum();
            kit.out(true); rider = { x: bx, y: by, turn: 0 };
            floatText("HEY!", bx, by - 24, "Y");
            play(1.9, (u) => { rider = { x: bx + (mid - bx) * u, y: by + (HOVER + 8 - by) * u, turn: Math.floor(u * 4.9), carrot: { x: TX + (mid - TX) * u, y: FEET - 4 + (HOVER + 8 - FEET) * Math.min(1, u * 1.15) } }; plate = false; }, () => {
              beam = false; rider = null;
              fly(mid, HOVER, -26, 4 - env.SKY * 0.4, 1.1, () => {
                ship = null;
                aliens.forEach((a, i) => { a.hi = 1.5; if (!i) floatText("UM...", a.x, a.y - 20, "W"); });
                after(1.8, () => fly(-26, 4 - env.SKY * 0.4, mid, HOVER, 1.5, () => bring(mid, bx, by)));
              });
            });
          });
        });
      }
      function bring(mid, bx, by) {
        beam = true; hum();
        play(1.5, (u) => { rider = { x: mid + (bx - mid) * u, y: HOVER + 8 + (by - HOVER - 8) * u, turn: 0 }; gift = { x: mid + (TX + 4 - mid) * u, y: HOVER + 8 + (FEET - 6 - HOVER) * u - 2 * u }; }, () => {
          beam = false; rider = null; kit.out(false);
          floatText("SORRY! BEEP!", mid, HOVER - 24, "W");
          after(0.9, () => fly(mid, HOVER, env.LW + 26, -env.SKY - 10, 1.6, () => { ship = null; }));
          after(1.7, () => {
            gift = null; carrots = true;
            tune([784, 988, 1175, 1568]);
            burst(TX + 4, FEET - 6, 28, { colors: ["O", "Y", "G", "R"], min: 14, max: 44, up: 32 });
            banner("MERRY MARS-MAS!", "Y", 3);
            earth.smile = 4; aliens.forEach((a) => { a.hi = 3.5; });
            hero.jump(); hero.say("♥", 2.4); hearts(hero.headX, hero.y - 6, 5);
            after(4.6, kit.end);
          });
        });
      }

      return {
        click(x, y) {
          if (kit.acting || !inBox(x, y, TX - 6, FEET - 7, 13, 13)) return false;
          kit.begin([SPOT], arrive);
          tune([988, 1319], { gap: 0.1 });
          floatText("FOR SANTA!", TX, FEET - 16, "O");
          return true;
        },
        update: kit.tick,
        drawMid(ctx) {
          if (plate) draw(ctx, PLATE, TX - 4, FEET - 3);
          if (!kit.acting) kit.glint(ctx, TX + 5, FEET - 4);
          if (carrots) draw(ctx, PILE, TX - 4, FEET - 8);
          if (!beam || !ship) return;
          ctx.save();
          ctx.fillStyle = env.P.Y;
          for (let y = Math.round(ship.y) + 6; y < FEET + 2; y++) {
            const half = 7 + Math.round((y - ship.y) * 0.32);
            ctx.globalAlpha = REDUCED || (y + Math.floor(state.t * 14)) % 6 > 1 ? 0.28 : 0.45;
            ctx.fillRect(Math.round(ship.x) - half, y, half * 2 + 1, 1);
          }
          ctx.restore();
        },
        drawFront(ctx) {
          if (rider) kit.drawPet(ctx, 0, rider.x, rider.y, { turn: rider.turn });
          if (rider?.carrot) draw(ctx, CARROT, rider.carrot.x - 1, rider.carrot.y - 2);
          if (gift) draw(ctx, GIFT, gift.x - 5, gift.y - 4);
          if (ship) { const y = ship.y - 5 + (REDUCED ? 0 : Math.round(Math.sin(state.t * 4))); draw(ctx, SAUCER, ship.x - 14, y); draw(ctx, HAT, ship.x - 4, y - 5); }
        },
        next() { return kit.acting ? null : [TX, FEET - 1]; },
      };
    },
  };
})(window.HB);
