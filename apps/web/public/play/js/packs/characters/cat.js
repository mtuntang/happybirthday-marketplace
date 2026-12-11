/* ==========================================================================
   CHARACTER PACK: cat
   Everything the engine needs to know about the character: its sprites, the
   anchor points where hats, shades, the tail and legs attach, its face, what
   it says, its sounds, and the treat a present gives it. Palette keys come
   from the base palette (sprites.js). The engine draws it facing RIGHT and
   mirrors it. Coordinates are in sprite pixels from the body's top-left
   corner. Poses: sit (idle), walk, jump and sleep.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* ---------------------------------------------------------------- CAT --
     24 x 14 upper body, facing RIGHT: chibi proportions (big round head,
     small body), lilac fur lit from the top-left, pointy ears with pink
     insides, 2x2 shiny eyes at (11-12, 5-6) and (15-16, 5-6), a button nose
     at (13-14, 7) and a little "w" mouth. Legs/tail are separate so poses
     can be composed.                                                     */
  const CAT_TOP = [
    "........K..........K....",
    ".......KpK........KpK...",
    "......KpppK......KpppK..",
    "......KDpDKKKKKKKKDpDK..",
    "......KgDDDDPDDPDDDDPK..",
    "......KgDDDKWDDKWDDDPK..",
    "......KgDDDKKDDKKDDDPK..",
    "......KDDDpWWmmWWpDDPK..",
    "......KDDDDWKWWKWDDDPK..",
    ".......KDDWWWWWWWWDPK...",
    ".KKKKKKKKKKKKKKKKKKK....",
    "KgDDDDDDDDWWWWWK........",
    "KDDDDDDDDDWWWWK.........",
    ".KPPPPPPPPPWWWK.........",
  ];
  const LEGS = {
    stand: [
      ".KDK.KPK.KWKKWK.........",
      ".KDK.KPK.KWKKWK.........",
      ".KKK.KKK.KKKKKK.........",
    ],
    splay: [
      ".KDK..KPK.KWK.KWK.......",
      "KDK....KPKKWK...KWK.....",
      "KKK....KKKKKK...KKK.....",
    ],
    jump: [
      "KDK..........KWK........",
      "KK.............KK.......",
      "........................",
    ],
    sleep: [
      ".KKKKKKKKKKKKWWWWK......",
    ],
  };
  /* curled tail, drawn at (-3, +6) relative to the body */
  const TAIL = [
    [
      "..KK..",
      ".KWWK.",
      ".KDDK.",
      "..KDDK",
      "...KDK",
    ],
    [
      ".KK...",
      "KWWK..",
      "KDDK..",
      ".KDDK.",
      "..KDDK",
    ],
  ];
  /* drawn at (10, 5) relative to the body */
  const SHADES = [
    "KKKKKKKK",
    ".KC..KC.",
  ];
  const FISH = [
    "K..KKK..",
    "KKKCSSK.",
    "KBBSSKSK",
    "KKKSBBK.",
    "K..KKK..",
  ];

  HB.packs.characters.cat = {
    id: "cat",
    trick: "fetch",    // the signature goal: the built-in ball game (or { id, goal, create }: see the header)
    noun: "cat",       // what occasion copy calls this character
    plural: "cats",
    look: "a lilac cat", // how the stage's screen-reader label describes it
    sendoff: "purrs", // "with love & ..." on the wish card
    treatName: "FISH",
    sprites: { body: CAT_TOP, legs: LEGS, tail: TAIL, shades: SHADES, treat: FISH },

    width: 24,         // body sprite width
    height: 16,        // body top to the ground line when standing
    // offscreen buffer the character is composited in: margin around the body
    // (room for the tail and hats) and total height
    buffer: { ox: 5, oy: 10, h: 30 },

    anchors: {
      head: 14,                              // x of the face centre
      mouth: { right: 15, left: 8 },         // x of the mouth from the body's left edge, by facing
      carry: { right: 13, left: 6, y: 8 },   // where a carried ball is drawn
      hat: { x: 11, y: -4 },
      crown: { x: 10, y: -2 },
      shades: { x: 10, y: 5 },
      tail: { x: -3, y: 6 },
      legs: { y: 14, sleepY: 16 },
      hit: { x: -2, y: -5, w: 28, h: 24 },   // tap box around the body
      shadowW: 18,                           // ground shadow width when standing
      speech: { y: -17, dx: 4 },             // bubble above the head, and how far it sits to the side
      hearts: { dy: -4 },                    // hearts rise from above the head
      cheer: { dy: -12 },                    // "crowned" text above the head
      snore: { dx: 6, dy: 3 },               // sleep Z, beside the head
      crumbs: { x: 19, y: 9 },               // bits that fly while eating
      hatLanding: { dx: -4, dy: -2 },        // where a flying hat lands, from the head x and body top
      treatStop: 18,                         // how far left of a treat it stops to eat
    },

    // 2x2 eyes and the open mouth, drawn over the body
    face: {
      eyes: { xs: [11, 15], y: 5, lid: "D" },
      mouth: { xs: [13, 14], y: 8, open: ["K", "m"] },
    },

    // sounds as data: notes of { freq, dur, slide, vol, at, type }, played by audio.js
    sounds: {
      voice: [                                // mee-ow: up, then down
        { freq: 520, dur: 0.12, slide: 380, vol: 0.2, type: "triangle" },
        { freq: 900, dur: 0.2, slide: -480, vol: 0.2, type: "triangle", at: 0.12 },
      ],
      alert: [                                // woken up: a short, sharp mrp
        { freq: 650, dur: 0.05, slide: 500, vol: 0.18, type: "triangle" },
        { freq: 1150, dur: 0.06, slide: -250, vol: 0.14, type: "triangle", at: 0.05 },
      ],
    },

    voice: {
      alert: "!",                              // woken up, a balloon pops nearby
      idle: ["MEOW!", "MRRP!", "MEW!"],
      pet: ["PRRR", "♥", "MRRP!"],
      fireworks: ["WOW!", "!", "OOH"],
      jetRoll: ["WOW!", "COOL!"],
      jetPass: ["ZOOM!", "WOW!", "MEOW!"],
      throw: ["!", "BALL!", "MRRP!"],
      gotBall: "GOT IT!",
      fetchAgain: "AGAIN!",
      fetchMany: "AGAIN!!",
      eaten: "YUM!",
      cheer: "MEOW MEOW",                      // a line in the wish pool
    },
  };
})(window.HB);
