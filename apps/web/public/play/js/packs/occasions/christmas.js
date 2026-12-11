/* ==========================================================================
   OCCASION PACK: christmas
   Art and copy for one occasion: the centerpiece and where its candles go,
   the hat the character wears, what the presents hold, the flyer, the song,
   and every line of text. The mechanics (goals, presents, candles, the
   flyby) live in the engine and never change; this pack only dresses them.
   Copy that names the character takes it as `c` (see the character pack).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const HAT = [
    "KKK...",
    "KWWK..",
    "KWWRK.",
    ".KRRRK",
    ".KRRmK",
    "KRRRmK",
    "KWWWgK",
    "KKKKKK",
  ];
  const CROWN = [
    "...KK...",
    "..KWYK..",
    "KKKYYKKK",
    "KWYYYYYK",
    ".KYYYYK.",
    ".KYKKYK.",
  ];
  /* candle: 'a' stripe colour is swapped per candle */
  const CANDLE = ["aW", "Wa", "aW", "Wa", "aW", "Wa"];
  /* 4-wide flame centred over a 2-wide candle; 3 flicker frames */
  const FLAME = [
    [".Y..", ".YY.", "YWWY", "OWWO", ".OO."],
    ["..Y.", ".YY.", "YWWY", "OWWO", ".OO."],
    ["..Y.", ".YW.", "YWWY", "OYWO", ".OO."],
  ];

  /* Advent wreath: 26 x 12, a ring of pine with a cream dish showing through its
     hole. Built from an ellipse so the shading stays exact: light from the top-left,
     deep green to the bottom-right. Berries and the bow are drawn on top. */
  const WREATH_W = 26, WREATH_H = 12;
  const inRing = (x, y) => {
    const nx = (x - 12.5) / 13, ny = (y - 5.5) / 6;
    return nx * nx + ny * ny <= 1;
  };
  const inHole = (x, y) => {
    const nx = (x - 12.5) / 6.6, ny = (y - 5.9) / 2.7;
    return nx * nx + ny * ny <= 1;
  };
  // the outer edge's y at column x, so candles can stand on the ring's top
  const wreathTop = (x) => {
    for (let y = 0; y < WREATH_H; y++) if (inRing(x, y)) return y;
    return 3;
  };
  function buildWreath() {
    const BERRIES = [[4, 3], [9, 1], [17, 1], [22, 4], [5, 8], [20, 9]];
    const BOW = [
      ".KK..KK.",
      "KRRKKRRK",
      "KRmRRmRK",
      ".KKmmKK.",
      "..KRRK..",
    ];
    const rows = [];
    for (let y = 0; y < WREATH_H; y++) {
      let row = "";
      for (let x = 0; x < WREATH_W; x++) {
        if (!inRing(x, y)) { row += "."; continue; }
        const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inRing(x + dx, y + dy));
        if (inHole(x, y)) {
          const rim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inHole(x + dx, y + dy));
          row += rim ? "K" : x + y < 13 ? "W" : "g";
          continue;
        }
        if (edge) { row += "K"; continue; }
        const lit = (12.5 - x) / 13 + (5.5 - y) / 6; // > 0 toward the top-left
        const speck = ((x * 7 + y * 13) % 5) === 0;
        let ch = lit > 0.55 ? "L" : lit < -0.45 ? "T" : "G";
        if (speck) ch = lit > 0 ? "L" : "T";
        row += ch;
      }
      rows.push(row.split(""));
    }
    for (const [bx, by] of BERRIES) {
      rows[by][bx] = "R"; rows[by][bx + 1] = "R"; rows[by + 1][bx] = "R"; rows[by + 1][bx + 1] = "m";
    }
    BOW.forEach((r, dy) => r.split("").forEach((ch, dx) => { if (ch !== ".") rows[WREATH_H - 5 + dy][9 + dx] = ch; }));
    return rows.map((r) => r.join(""));
  }
  const WREATH = buildWreath();
  const PLATE = ["K" + "W".repeat(26) + "K", ".K" + "g".repeat(24) + "K."];

  /* Santa's sleigh and one reindeer, side view facing RIGHT (40x15). The rope ties
     on at the back (left edge); the runners leave a trail of star dust. */
  const SLEIGH = [
    "...KKK.....KKKKK...............P.P.P.P..",
    "..KCYSK...KRRRRmK...............P...P...",
    "..KSYSK..KRRRRRmK...............P...P...",
    "..KSYSDKKRWWWWWWWK.............KKKKKKK..",
    "..KDggDPWWKWKOKWK.............KOOOOOOOK.",
    "..KDgDDDWWRWWpWWKK.KKK........KOOOOOKOK.",
    ".KYDDDDPPKRWWWWRRRKRRYK.......KOOOOOKOK.",
    ".KRDPPPPPKRRRRRRRRDDDDDDDDDDDDDOOOOWWWKm",
    ".KYYYDDYYKYYYYYYYYYYYYK.......KOOOOWWWKm",
    ".KRRRRRRRRRRRRRRRRRRRRK.KKKKKKKKKKKKKK..",
    "..KRRRRRRRRRRRmmmmmmmKWKOOOOOOOORWWWK...",
    "K..KKmmmmmmmmmmmmmmKK.WKOOOOOOOOOWWWK...",
    "YKKKKKYYKKKKKKKKYYKKKKYKKRRRRRRRRRRK....",
    "KYYYYYYYYYYYYYYYYYYYYYKKRK.KRK...KRK.KRK",
    ".KKKKKKKKKKKKKKKKKKKKK.KKK.KKK...KKK.KKK",
  ];

  const up = (s) => s.toUpperCase();

  HB.packs.occasions.christmas = {
    id: "christmas",
    // the goals, in the order of the goals sheet. "trick" is the character's signature goal.
    goals: ["wish", "pop", "pet", "gifts", "fw", "trick", "topgun"],
    sprites: { hat: HAT, crown: CROWN, candle: CANDLE, flame: FLAME, wreath: WREATH, plate: PLATE, flyer: SLEIGH, table: HB.buildTable("R") },

    // what the character wears from the start; `anchor` names a point in the character pack
    hat: { sprite: HAT, anchor: "hat" },

    /* The centerpiece stands on the table. `layout` places its parts from the
       table's top-left; `anchor` is where candles, the wind and the poke box
       are measured from. `candles` returns the slots for the recipient's age:
       1-7 stick candles, 8 or more one number candle per digit, none given 5.
       They stand on the wreath's top edge, so each slot's height follows it. */
    centerpiece: {
      layout(table) {
        const plate = { x: table.x + 4, y: table.y - 2 };
        const wreath = { x: table.x + 5, y: plate.y - 11 };
        return { anchor: wreath, parts: [{ sprite: PLATE, ...plate }, { sprite: WREATH, ...wreath }] };
      },
      hit: { x: -2, y: -2, w: 28, h: 30 },
      candles(age, anchor) {
        const cx = anchor.x, cy = anchor.y, out = [];
        if (age && age >= 8) {
          // number candles, one per digit
          const digits = String(age).slice(0, 3).split("");
          const w = digits.length * 8 - 2;
          const x0 = Math.round(cx + 13 - w / 2);
          digits.forEach((d, i) => {
            const x = x0 + i * 8;
            out.push({ kind: "digit", ch: d, x, y: cy + wreathTop(x - cx + 3) - 7, w: 6, color: i % 2 ? "G" : "R", lit: true });
          });
        } else {
          const n = age || 5;
          const stripes = ["R", "G", "Y", "m", "L", "S", "O"];
          const slot = 22 / n;
          for (let i = 0; i < n; i++) {
            const x = cx + 2 + Math.floor(slot * (i + 0.5)) - 1;
            out.push({ kind: "stick", x, y: cy + wreathTop(x - cx + 1) - 3, w: 2, color: stripes[i % stripes.length], lit: true });
          }
        }
        return out;
      },
    },

    /* The three presents, left to right. `kind` picks the mechanic:
       treat (the character's treat drops), hat (a hat flies to the character
       and stays), balloons (a bunch floats up). `x` is the present's left edge. */
    gifts: [
      { kind: "treat", swaps: { a: "m", b: "R", c: "p", r: "W", s: "g" }, x: (table) => table.x - 13,
        text: (c) => `A ${c.treatName}!`, color: "W" },
      { kind: "hat", swaps: { a: "T", b: "G", c: "L", r: "Y", s: "O" }, x: (table) => table.x - 26,
        hat: { sprite: CROWN, anchor: "crown" },
        text: (c) => `A STAR FOR THE ${up(c.noun)}?`, color: "Y", worn: (c) => `STAR ${up(c.noun)}!` },
      { kind: "balloons", swaps: { a: "B", b: "S", c: "C", r: "R", s: "m" }, x: (table, width) => width - 14,
        text: () => "HO HO HO!", color: "p" },
    ],

    // The wrapped present on the lock screen: box [base, light, shade], its polka dots, ribbon [base, light, shade].
    lockGift: { box: ["R", "W", "m"], dots: "W", ribbon: ["G", "L", "T"] },

    /* Santa's sleigh and a reindeer tow the banner. `tow.y` is where the rope leaves
       the sprite and `tow.bannerY` where the banner's top sits, both from the
       sprite's top. `nozzle.y` is the row the star dust leaves from. */
    flyer: {
      sprite: SLEIGH, w: 40, h: 15,
      tow: { y: 10, bannerY: 5, rope: "D" },
      nozzle: { y: 12 },
      trail: ["W", "Y", "C", "L", "S"],
      flame: ["W", "Y", "Y", "C", "S"],
      banner: { edge: "K", fill: "W", trim: "R", ink: "T" },
      // the pass: sleigh bells, a short bright note every 0.11 s (see sfx.flyer)
      sound: { jingle: { notes: [2093, 2637, 2349, 3136, 2637], gap: 0.11, len: 0.08, type: "triangle", vol: 0.07 } },
    },

    /* "We Wish You a Merry Christmas" (traditional, public domain), 3/4 */
    song: {
      beat: 0.45,
      notes: { D4: 294, E4: 330, Fs4: 370, G4: 392, A4: 440, B4: 494, C5: 523, D5: 587 },
      melody: [
        ["D4", 1],
        ["G4", 1], ["G4", 0.5], ["A4", 0.5], ["G4", 0.5], ["Fs4", 0.5],
        ["E4", 1], ["E4", 1], ["E4", 1],
        ["A4", 1], ["A4", 0.5], ["B4", 0.5], ["A4", 0.5], ["G4", 0.5],
        ["Fs4", 1], ["D4", 1], ["D4", 1],
        ["B4", 1], ["B4", 0.5], ["C5", 0.5], ["B4", 0.5], ["A4", 0.5],
        ["G4", 1], ["E4", 1], ["D4", 0.5], ["D4", 0.5],
        ["E4", 1], ["A4", 1], ["Fs4", 1],
        ["G4", 3],
      ],
    },

    copy: {
      // in the party
      celebrate: "MERRY CHRISTMAS!",
      relit: "LIGHT IT UP!",
      allOut: "ALL OUT! RELIGHT?",
      centerpiecePokes: ["NOT YET!", "AFTER THE WISH", "SO PRETTY"],
      barrelRoll: "LOOP-DE-LOOP!",
      flyerText: (name) => (name ? `MERRY CHRISTMAS ${name}!` : "MERRY CHRISTMAS!"),
      snapshotFile: "merry-christmas",
      // `name` is null when the recipient has none (or the font cannot draw it)
      wishes: (c, name) =>
        [
          "YAY!", "HO HO HO!", "SNOW DAY!", "MORE COCOA!", c.voice.cheer,
          "LEVEL UP!", "HUGS!", "SO COZY", "PEACE & JOY", "WISH BIG",
          "JINGLE BELLS", "♥ ♥ ♥", "NICE LIST!",
        ].concat(name ? [`HI ${name}!`, `MERRY ${name}!`] : []),
      // `n` holds the thresholds the engine counts to, so copy and rule cannot drift
      goals: (c, n) => ({
        wish:   { name: "MAKE A WISH", desc: "Blow out every candle on the wreath" },
        pop:    { name: "POP STAR",    desc: `Pop ${n.pop} balloons` },
        pet:    { name: `GOOD ${up(c.noun)}`, desc: `Pet the ${c.noun} ${n.pet} times` },
        gifts:  { name: "UNWRAPPED",   desc: "Open every present" },
        fw:     { name: "SKY PAINTER", desc: `Launch ${n.fw} sky sparkles` },
        fetch:  { name: "FETCH!",      desc: `Throw the ball for the ${c.noun} ${n.fetch} times` },
        topgun: { name: "SLEIGH RIDE", desc: "Make Santa's sleigh do a loop-de-loop" },
      }),

      // around the party
      startTitle: ["Merry", "Christmas!"],   // one entry per line of the title screen
      // `c` is the character pack, `s` the scenery pack
      stageLabel: (c, s) =>
        `Pixel-art Christmas party: ${c.look} in a Santa hat, an advent wreath with candles, presents, balloons and ${s.label}. ` +
        `Santa's sleigh and a reindeer fly by towing a Christmas banner. Click things to interact; arrow keys walk the ${c.noun}, space jumps.`,
      flyerButton: "Sleigh flyby",
      goalsIntro: "Finish <b>all</b> the party goals to unlock a special Christmas reward!",
      title: (name) => (name ? `Merry Christmas, ${name}!` : "Merry Christmas!"),
      subtitle: (age) => (age ? `${age} years of Christmas magic!` : "a cozy pixel Christmas, just for you"),
      collageTitle: (name) => (name ? `Merry Christmas, ${name} ♥` : "Merry Christmas ♥"),
      cardMessage: (c) =>
        "Wishing you a season full of cocoa, cozy naps, twinkly lights " +
        `and people (and ${c.plural}) who think you're the very best.`,
      cardFrom: (c) => `with love & ${c.sendoff}`,
      // `ground` is what the scenery's floor is made of; `sceneryHint` is its own tip, or undefined
      hints: (c, { coarse, ground, sceneryHint }) => [
        "Tap the balloons to pop them",
        `Tap the ${c.noun} for pets`,
        `Tap the ${ground} and the ${c.noun} trots over`,
        "Tap the ball to play fetch!",
        "Open the presents!",
        "Blow out the wreath candles!",
        "Tap the sky for sparkle bursts",
        "Tap Santa's sleigh for a loop-de-loop!",
        ...(coarse
          ? ["Tap high in the sky for sparkles"]
          : [`Arrow keys walk the ${c.noun}, space jumps, J calls the sleigh`]),
        `The ${c.noun} naps if you go quiet...`,
        ...(sceneryHint ? [sceneryHint] : []),
        "Finish every party goal for a special reward",
      ],

      // the lock screen
      lock: {
        bubbles: (shortDate) => ({
          wait: ["NO PEEKING!", `OPENS ${shortDate}!`, "NOT YET!", "SANTA SAYS WAIT", "SOON!"],
          day: ["HO HO HO!", "USE THE KEY!", "ONLY FOR YOU ♥", "WHO GOES THERE?", "KEY PLEASE!"],
        }),
        msgs: (dateLabel) => ({
          wait: `THIS PRESENT UNLOCKS ON <b>${dateLabel}</b> ♥`,
          day: [
            "THIS PRESENT IS FOR ONE <b>VERY SPECIAL PERSON</b> ONLY. IF THAT'S YOU, USE THE <b>KEY BOX</b> →",
            "SORRY, <b>NICE LIST ONLY</b>! THE CHAINS WON'T BUDGE WITHOUT THE KEY →",
            "ONLY THE <b>CHRISTMAS STAR</b> KNOWS THE PASSWORD. TRY THE <b>KEY BOX</b> →",
            "NO KEY, NO COCOA! <b>USE THE KEY BOX</b> TO OPEN YOUR PRESENT →",
          ],
        }),
        bigDay: "IT'S CHRISTMAS!",
        dayCount: "★ NICE LIST ONLY ★",
        welcome: "WELCOME, CHRISTMAS STAR!",
        unwrapping: "<b>MERRY CHRISTMAS!</b> UNWRAPPING...",
      },
    },
  };
})(window.HB);
