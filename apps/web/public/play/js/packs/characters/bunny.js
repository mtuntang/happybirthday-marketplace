/* ==========================================================================
   CHARACTER PACK: bunny
   Everything the engine needs to know about the character: its sprites, the
   anchor points where hats, shades, the tail and legs attach, its face, what
   it says, its sounds, and the treat a present gives it. Palette keys come
   from the base palette (sprites.js). The engine draws it facing RIGHT and
   mirrors it. Coordinates are in sprite pixels from the body's top-left
   corner. Poses: sit (idle), hop (walk), jump and sleep.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* --------------------------------------------------------------- BUNNY --
     24 x 19 upper body, facing RIGHT: chibi proportions (big round head, small
     body), cream fur lit from the top-left, two long ears (5 px wide, 8 px
     tall) with pink insides, 2x2 shiny eyes at (11-12, 10-11) and (15-16,
     10-11), a rose nose at (13-14, 12), blush at (10, 12) and (17, 12). The
     6 px gap between the ears (cols 11-16) is where the hat sits. Legs and
     the cotton tail are separate so poses can be composed.                  */
  const BUNNY_TOP = [
    ".......KKK........KKK...",
    "......KWWWK......KWWgK..",
    "......KWppK......KWppK..",
    "......KWppK......KWppK..",
    "......KWppK......KWppK..",
    "......KWpmK......KWpmK..",
    "......KWpmK......KWpmK..",
    "......KWWgK......KgWgK..",
    "......KWWWKKKKKKKKWWgK..",
    "......KWWWWWWWWWWWWWgK..",
    "......KWWWWKWWWKWWWWgK..",
    "......KWWWWKKWWKKWWWgK..",
    "......KWWWpWWmmWWpWWgK..",
    "......KWWWWWKWWKWWWWgK..",
    ".......KWWWWWWWWWWWgK...",
    ".KKKKKKKKKKKKKKKKKKK....",
    "KWWWWWWWWWWWWWWK........",
    "KWWWWWWWWWWWWgK.........",
    ".KggggggggggggK.........",
  ];
  const LEGS = {
    stand: [
      ".KWK.KgK.KWKKWK.........",
      ".KWK.KgK.KWKKWK.........",
      ".KKK.KKK.KKKKKK.........",
    ],
    splay: [
      ".KWK..KgK.KWK.KWK.......",
      "KWK....KgKKWK...KWK.....",
      "KKK....KKKKKK...KKK.....",
    ],
    jump: [
      "KWK..........KWK........",
      "KK.............KK.......",
      "........................",
    ],
    sleep: [
      ".KKKKKKKKKKKKWWWWK......",
    ],
  };
  /* cotton tail, drawn at (-4, +14) relative to the body */
  const TAIL = [
    [
      ".KKK..",
      "KWWWK.",
      "KWWgK.",
      ".KggK.",
      "..KK..",
    ],
    [
      "..KK..",
      ".KWWK.",
      "KWWWgK",
      ".KggK.",
      "..KK..",
    ],
  ];
  /* drawn at (10, 10) relative to the body */
  const SHADES = [
    "KKKKKKKK",
    ".KC..KC.",
  ];
  const CARROT = [
    "..KKKKK.KK",
    ".KOYOORKGK",
    "KOOORRRKLG",
    ".KRRRRKGGK",
    "..KKKKK.KK",
  ];

  HB.packs.characters.bunny = {
    id: "bunny",
    noun: "bunny",       // what occasion copy calls this character
    plural: "bunnies",
    look: "a cream bunny with long ears", // how the stage's screen-reader label describes it
    sendoff: "nose wiggles", // "with love & ..." on the wish card
    treatName: "CARROT",
    sprites: { body: BUNNY_TOP, legs: LEGS, tail: TAIL, shades: SHADES, treat: CARROT },

    width: 24,         // body sprite width
    height: 21,        // body top to the ground line when standing: the ears make it taller than the cat
    // offscreen buffer the character is composited in: margin around the body
    // (room for the tail) and total height
    buffer: { ox: 5, oy: 4, h: 30 },

    anchors: {
      head: 14,                              // x of the face centre
      mouth: { right: 15, left: 8 },         // x of the mouth from the body's left edge, by facing
      carry: { right: 13, left: 6, y: 13 },  // where a carried ball is drawn
      hat: { x: 11, y: 1 },                  // between the ears
      crown: { x: 10, y: 3 },
      shades: { x: 10, y: 10 },
      tail: { x: -4, y: 14 },
      legs: { y: 19, sleepY: 21 },
      hit: { x: -2, y: 0, w: 28, h: 25 },    // tap box around the body
      shadowW: 18,                           // ground shadow width when standing
      speech: { y: -13, dx: 4 },             // bubble above the head, and how far it sits to the side
      hearts: { dy: -4 },                    // hearts rise from above the ears
      cheer: { dy: -12 },                    // "crowned" text above the ears
      snore: { dx: 6, dy: 9 },               // sleep Z, beside the head
      crumbs: { x: 19, y: 14 },              // bits that fly while eating
      hatLanding: { dx: -4, dy: 3 },         // where a flying hat lands, from the head x and body top
      treatStop: 18,                         // how far left of a treat it stops to eat
    },

    // 2x2 eyes and the open mouth, drawn over the body
    face: {
      eyes: { xs: [11, 15], y: 10, lid: "W" },
      mouth: { xs: [13, 14], y: 13, open: ["K", "m"] },
    },

    // sounds as data: notes of { freq, dur, slide, vol, at, type }, played by audio.js
    sounds: {
      voice: [                                // a soft squeak: two quick high sine peeps
        { freq: 1300, dur: 0.05, slide: 450, vol: 0.14, type: "sine" },
        { freq: 1750, dur: 0.07, slide: -500, vol: 0.12, type: "sine", at: 0.06 },
      ],
      alert: [                                // woken up: one startled squeak
        { freq: 1100, dur: 0.06, slide: 800, vol: 0.14, type: "sine" },
      ],
    },

    voice: {
      alert: "!",                              // woken up, a balloon pops nearby
      idle: ["BOING!", "SNIFF SNIFF", "SQUEAK!"],
      pet: ["SQUEAK!", "♥", "SNIFF SNIFF"],
      fireworks: ["WOW!", "!", "OOH"],
      jetRoll: ["WOW!", "COOL!"],
      jetPass: ["ZOOM!", "WOW!", "BOING!"],
      throw: ["!", "BALL!", "BOING!"],
      gotBall: "GOT IT!",
      fetchAgain: "AGAIN!",
      fetchMany: "AGAIN!!",
      eaten: "CRUNCH!",
      cheer: "BOING BOING",                   // a line in the wish pool
    },
  };
})(window.HB);
