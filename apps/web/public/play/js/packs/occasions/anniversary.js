/* ==========================================================================
   OCCASION PACK: anniversary
   Art and copy for one occasion: the centerpiece and where its candles go,
   the hat the character wears, what the presents hold, the flyer, the song,
   and every line of text. The mechanics (goals, presents, candles, the
   flyby) live in the engine and never change; this pack only dresses them.
   Copy that names the character takes it as `c` (see the character pack).
   Here the age is the number of years together.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* tiny top hat, 6 wide and 8 tall like every hat, so it fits between a bunny's ears */
  const HAT = [
    ".KKKK.",
    "KDDDPK",
    "KDDDPK",
    "KDDDPK",
    "KpppmK",
    "KDDDPK",
    "KDDDPK",
    "KKKKKK",
  ];
  /* flower crown: a pink and a white blossom on a leafy band */
  const CROWN = [
    "..p..W..",
    ".pYp.WYW",
    "..p.L.W.",
    "KGLGGLGK",
    ".KGGGGK.",
    "..KKKK..",
  ];
  /* candle: 'a' stripe colour is swapped per candle */
  const CANDLE = ["aW", "Wa", "aW", "Wa", "aW", "Wa"];
  /* 4-wide flame centred over a 2-wide candle; 3 flicker frames */
  const FLAME = [
    [".Y..", ".YY.", "YWWY", "OWWO", ".OO."],
    ["..Y.", ".YY.", "YWWY", "OWWO", ".OO."],
    ["..Y.", ".YW.", "YWWY", "OYWO", ".OO."],
  ];

  /* Two-tier cake, 26 x 15: cream icing, a pearl border, a rose heart on the top
     tier. Built from rows so the right-edge shading stays exact: light from the
     top-left, the last two columns of every row but the top surfaces in shadow. */
  const CAKE_W = 26, CAKE_H = 15;
  const SHADE = { W: "g", p: "m", Y: "O", R: "P", O: "R" };
  function buildCake() {
    const grid = Array.from({ length: CAKE_H }, () => Array(CAKE_W).fill("."));
    // a tier is an outline box with rounded top corners; `rows` fill its inside, `lit` rows get no shadow
    const tier = (x0, y0, inner, rows, lit = 0) => {
      const x1 = x0 + inner + 1, y1 = y0 + rows.length + 1;
      for (let x = x0 + 1; x < x1; x++) { grid[y0][x] = "K"; grid[y1][x] = "K"; }
      rows.forEach((row, i) => {
        const y = y0 + 1 + i;
        grid[y][x0] = "K"; grid[y][x1] = "K";
        row.split("").forEach((ch, j) => {
          const shaded = i >= lit && j >= inner - 2;
          grid[y][x0 + 1 + j] = shaded ? SHADE[ch] || ch : ch;
        });
      });
    };
    const withAt = (base, ch, cols) => base.split("").map((c, i) => (cols.includes(i) ? ch : c)).join("");
    const drips = [2, 8, 14, 20];
    tier(0, 6, 24, [
      "W".repeat(24),                            // the ledge the top tier stands on
      "pWp".repeat(8),                           // pearl border
      withAt("p".repeat(24), "m", drips),        // icing, drip starts
      withAt("Y".repeat(24), "p", drips),        // drips into sponge
      "Y".repeat(24),
      "W".repeat(24),                            // cream layer
      "R".repeat(24),                            // jam
    ], 1);
    tier(3, 0, 18, [
      "W".repeat(18),                            // top surface
      "WWYWWY".repeat(3),                        // pearls
      "WWWWWWWWRWRWWWWWWW",                      // a heart
      "WWWWWWWWRRRWWWWWWW",
      "WWWWWWWWWRWWWWWWWW",
      "p".repeat(18),                            // ribbon
    ], 1);
    return grid.map((r) => r.join(""));
  }
  const CAKE = buildCake();
  const PLATE = ["K" + "W".repeat(26) + "K", ".K" + "g".repeat(24) + "K."];

  /* Biplane, side view facing RIGHT (40x15): two cream wings with rose bands, a pilot
     with a streaming scarf, a heart on the fuselage and a spinning prop at the nose.
     The tow rope ties on at the tail (left edge, row 8). */
  const BIPLANE = [
    "............KKKKKKKKKKKKKKKKKKKK........",
    "...........KWWppWWWWppWWWWppWWWgK.......",
    "...KWK......KKKKKKKKKKKKKKKKKKKK........",
    "...KWWW........K......KKK...K.........K.",
    "...KpWgK.......Km....KWWWK..K.........g.",
    "...KWWgK.......K.pmpmKpWKK..K.........g.",
    "...KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.g.",
    "KKKKKWWWWWWWWWWWWRWRWWWWWWWWWWWWWKYYK.g.",
    "KKWWWgggWppppppppRRRpppppppppppppKOOKKg.",
    "..KKKKKKggggggggggRggggggggggggggKOOK.g.",
    "........KKKKKKKKKKKKKKKKKKKKKKKKKKKKK.g.",
    "...........KWWppWWWWppWWWWppWWgK......g.",
    "............KKKKKKKKKKKKKKKKKKK.......g.",
    "......................KKKK............K.",
    "......................KggK..............",
  ];

  const up = (s) => s.toUpperCase();

  HB.packs.occasions.anniversary = {
    id: "anniversary",
    // the goals, in the order of the goals sheet. "trick" is the character's signature goal.
    goals: ["wish", "pop", "pet", "gifts", "fw", "trick", "topgun"],
    sprites: { hat: HAT, crown: CROWN, candle: CANDLE, flame: FLAME, cake: CAKE, plate: PLATE, flyer: BIPLANE, table: HB.buildTable("D") },

    // what the character wears from the start; `anchor` names a point in the character pack
    hat: { sprite: HAT, anchor: "hat" },

    /* The centerpiece stands on the table. `layout` places its parts from the
       table's top-left; `anchor` is where candles, the wind and the poke box
       are measured from. `candles` returns the slots for the years together:
       1-7 stick candles, 8 or more one number candle per digit, none given 5.
       They stand on the top tier, which is 18 px wide, so crowded sticks zigzag. */
    centerpiece: {
      layout(table) {
        const plate = { x: table.x + 4, y: table.y - 2 };
        const cake = { x: table.x + 5, y: plate.y - (CAKE_H - 1) };
        return { anchor: cake, parts: [{ sprite: PLATE, ...plate }, { sprite: CAKE, ...cake }] };
      },
      hit: { x: -2, y: -2, w: 30, h: 32 },
      candles(years, anchor) {
        const cx = anchor.x, cy = anchor.y, out = [];
        if (years && years >= 8) {
          // number candles, one per digit
          const digits = String(years).slice(0, 3).split("");
          const w = digits.length * 7 - 1;
          const x0 = Math.round(cx + 13 - w / 2);
          digits.forEach((d, i) => out.push({ kind: "digit", ch: d, x: x0 + i * 7, y: cy - 10, w: 6, color: i % 2 ? "D" : "m", lit: true }));
        } else {
          const n = years || 5;
          const stripes = ["m", "Y", "p", "D", "R", "L", "S"];
          const slot = 18 / n;
          for (let i = 0; i < n; i++) {
            const zig = n > 4 && i % 2 ? -2 : 0;
            out.push({ kind: "stick", x: cx + 4 + Math.floor(slot * (i + 0.5)) - 1, y: cy - 6 + zig, w: 2, color: stripes[i % stripes.length], lit: true });
          }
        }
        return out;
      },
    },

    /* The three presents, left to right. `kind` picks the mechanic:
       treat (the character's treat drops), hat (a hat flies to the character
       and stays), balloons (a bunch floats up). `x` is the present's left edge. */
    gifts: [
      { kind: "treat", swaps: { a: "P", b: "D", c: "g", r: "p", s: "m" }, x: (table) => table.x - 13,
        text: (c) => `A ${c.treatName}!`, color: "W" },
      { kind: "hat", swaps: { a: "O", b: "Y", c: "W", r: "m", s: "R" }, x: (table) => table.x - 26,
        hat: { sprite: CROWN, anchor: "crown" },
        text: () => "A FLOWER CROWN?", color: "p", worn: (c) => `PRETTY ${up(c.noun)}!` },
      { kind: "balloons", swaps: { a: "m", b: "p", c: "W", r: "Y", s: "R" }, x: (table, width) => width - 14,
        text: () => "SURPRISE!", color: "p" },
    ],

    // The wrapped present on the lock screen: box [base, light, shade], its polka dots, ribbon [base, light, shade].
    lockGift: { box: ["D", "g", "P"], dots: "W", ribbon: ["R", "p", "m"] },

    /* A biplane tows the banner. `tow.y` is where the rope leaves the sprite and
       `tow.bannerY` where the banner's top sits, both from the sprite's top.
       `nozzle.y` is the row the exhaust puffs leave from. */
    flyer: {
      sprite: BIPLANE, w: 40, h: 15,
      tow: { y: 8, bannerY: 3, rope: "D" },
      nozzle: { y: 8 },
      trail: ["W", "p", "g", "C", "p"],
      flame: ["W", "g", "g", "C", "S"],
      banner: { edge: "K", fill: "W", trim: "p", ink: "m" },
      // the pass: a low prop drone that swells and fades, and one sliding note (see sfx.flyer)
      sound: {
        noise: { from: 1400, to: 450, q: 0.9, peak: 0.25 },
        tone: { freq: 230, type: "sawtooth", vol: 0.03, slide: -90 },
      },
    },

    /* The ground-bass tune of Pachelbel's Canon in D (c. 1680, public domain), at
       half-note pace: the walk down and up, then down again, and a slow close. */
    song: {
      beat: 0.35,
      notes: { D4: 294, E4: 330, Fs4: 370, G4: 392, A4: 440, B4: 494, Cs5: 554, D5: 587, E5: 659, Fs5: 740 },
      melody: [
        ["Fs5", 2], ["E5", 2], ["D5", 2], ["Cs5", 2], ["B4", 2], ["A4", 2], ["B4", 2], ["Cs5", 2],
        ["D5", 2], ["Cs5", 2], ["B4", 2], ["A4", 2], ["G4", 2], ["Fs4", 2], ["G4", 2], ["E4", 2],
        ["Fs4", 2], ["E4", 2], ["D4", 4],
      ],
    },

    copy: {
      // in the party
      celebrate: "HAPPY ANNIVERSARY!",
      relit: "RELIGHT THE SPARK!",
      allOut: "ALL OUT! RELIGHT?",
      centerpiecePokes: ["NOT YET!", "AFTER THE WISH", "SO SWEET"],
      barrelRoll: "LOVE LOOP!",
      flyerText: (name) => (name ? `HAPPY ANNIVERSARY ${name}!` : "HAPPY ANNIVERSARY!"),
      snapshotFile: "happy-anniversary",
      // `name` is null when the recipient has none (or the font cannot draw it)
      wishes: (c, name) =>
        [
          "YAY!", "FOREVER ♥", "MY FAVORITE", "MORE CAKE!", c.voice.cheer,
          "STILL YOU", "HUGS!", "SO LOVED", "CHEERS!", "WISH BIG", "TO US!",
          "ALWAYS ♥", "♥ ♥ ♥", "XOXO",
        ].concat(name ? [`HI ${name}!`, `${name} ♥`] : []),
      // `n` holds the thresholds the engine counts to, so copy and rule cannot drift
      goals: (c, n) => ({
        wish:   { name: "MAKE A WISH", desc: "Blow out every candle on the cake" },
        pop:    { name: "POP STAR",    desc: `Pop ${n.pop} balloons` },
        pet:    { name: `GOOD ${up(c.noun)}`, desc: `Pet the ${c.noun} ${n.pet} times` },
        gifts:  { name: "UNWRAPPED",   desc: "Open every present" },
        fw:     { name: "SKY PAINTER", desc: `Launch ${n.fw} sky sparkles` },
        fetch:  { name: "FETCH!",      desc: `Throw the ball for the ${c.noun} ${n.fetch} times` },
        topgun: { name: "LOVE LOOP",   desc: "Make the biplane do a loop-de-loop" },
      }),

      // around the party
      startTitle: ["Happy", "Anniversary!"],   // one entry per line of the title screen
      // `c` is the character pack, `s` the scenery pack
      stageLabel: (c, s) =>
        `Pixel-art anniversary party: ${c.look} in a tiny top hat, a tiered cake with candles, presents, balloons and ${s.label}. ` +
        `A biplane flies by towing an anniversary banner. Click things to interact; arrow keys walk the ${c.noun}, space jumps.`,
      flyerButton: "Biplane flyby",
      goalsIntro: "Finish <b>all</b> the party goals to unlock a special anniversary reward!",
      title: (name) => (name ? `Happy Anniversary, ${name}!` : "Happy Anniversary!"),
      subtitle: (years) => (years ? `${years} ${years === 1 ? "year" : "years"} together, and counting!` : "a little pixel party, made with love"),
      collageTitle: (name) => (name ? `Happy Anniversary, ${name} ♥` : "Happy Anniversary ♥"),
      cardMessage: (c) =>
        "Here's to another year of laughing together, cozy nights in and all the adventures still to come. " +
        `Thank you for being my favorite person (the ${c.noun} agrees).`,
      cardFrom: (c) => `with love & ${c.sendoff}`,
      // `ground` is what the scenery's floor is made of; `sceneryHint` is its own tip, or undefined
      hints: (c, { coarse, ground, sceneryHint }) => [
        "Tap the balloons to pop them",
        `Tap the ${c.noun} for pets`,
        `Tap the ${ground} and the ${c.noun} trots over`,
        "Tap the ball to play fetch!",
        "Open the presents!",
        "Blow out the candles and make a wish!",
        "Tap the sky for sparkle bursts",
        "Tap the biplane for a loop-de-loop!",
        ...(coarse
          ? ["Tap high in the sky for sparkles"]
          : [`Arrow keys walk the ${c.noun}, space jumps, J calls the biplane`]),
        `The ${c.noun} naps if you go quiet...`,
        ...(sceneryHint ? [sceneryHint] : []),
        "Finish every party goal for a special reward",
      ],

      // the lock screen
      lock: {
        bubbles: (shortDate) => ({
          wait: ["NOT YET!", `OPENS ${shortDate}!`, "NO PEEKING!", "PATIENCE, LOVE", "SOON!"],
          day: ["JUST FOR YOU ♥", "USE THE KEY!", "ONLY FOR YOU ♥", "WHO GOES THERE?", "KEY PLEASE!"],
        }),
        msgs: (dateLabel) => ({
          wait: `THIS PRESENT UNLOCKS ON <b>${dateLabel}</b> ♥`,
          day: [
            "THIS PRESENT IS FOR ONE <b>VERY SPECIAL PERSON</b> ONLY. IF THAT'S YOU, USE THE <b>KEY BOX</b> →",
            "SORRY, <b>SWEETHEARTS ONLY</b>! THE CHAINS WON'T BUDGE WITHOUT THE KEY →",
            "ONLY MY <b>FAVORITE PERSON</b> KNOWS THE PASSWORD. TRY THE <b>KEY BOX</b> →",
            "NO KEY, NO CAKE! <b>USE THE KEY BOX</b> TO OPEN YOUR PRESENT →",
          ],
        }),
        bigDay: "IT'S OUR DAY!",
        dayCount: "★ SWEETHEARTS ONLY ★",
        welcome: "WELCOME, SWEETHEART!",
        unwrapping: "<b>HAPPY ANNIVERSARY!</b> UNWRAPPING...",
      },
    },
  };
})(window.HB);
