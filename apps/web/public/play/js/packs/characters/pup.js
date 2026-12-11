/* ==========================================================================
   CHARACTER PACK: pup
   Everything the engine needs to know about the character: its sprites, the
   anchor points where hats, shades, the tail and legs attach, its face, what
   it says, and the treat a present gives it. Palette keys come from the base
   palette (sprites.js). The engine draws it facing RIGHT and mirrors it.
   Coordinates are in sprite pixels from the body's top-left corner.

   WHAT THE PACK MAY ADD (all optional; leaving them out keeps the engine's own
   behaviour, which is what this pack does today)
     trick: "fetch" | { id, goal: (n) => ({ name, desc }), create(env) => Game }
       The goal the occasion's "trick" slot stands for. "fetch" is the built-in
       ball game. A custom trick is a Game like an occasion's `games` entry
       (see the occasion pack) and unlocks its own `id`.
     gait: { period: { walk, run }, bob: [dy per step frame], legs: [pose names], speed: [pace per step frame] }
       How it walks: seconds per step frame, the body's vertical offset on each
       frame, the sprites.legs poses it cycles, and a pace multiplier per frame
       (0 = rest on the ground between hops). Absent = the engine's walk:
       { period: { walk: 0.13, run: 0.08 }, bob: [0, -1], legs: ["stand", "splay"], speed: [1] }.
     create(env) => { update?(dt), drawFront?(ctx, t), onPet?(count), onIdle?(), pose?(state) }
       Reactions. onPet runs on each pet with the running count; returning
       true replaces the default hearts, line and hop. onIdle runs when the
       idle timer fires; returning true replaces the engine's idle move.
       pose(state) returns null (the engine's pose) or { body, legs?, legY?,
       tail?, dy?, face?, hat? } to draw a pose of its own: tail null hides
       the tail, face false skips the eye/mouth overlay, hat false hides the
       hat. drawFront draws over the character.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* ---------------------------------------------------------------- PUP --
     24 x 14 upper body, facing RIGHT: chibi proportions (big head, small
     body), droopy salmon ears, 2x2 shiny eyes at (11-12, 4-5) and
     (15-16, 4-5), button nose at (13-14, 6). Legs/tail are separate so
     poses can be composed.                                              */
  const DOG_TOP = [
    "...........KKKKKK.......",
    ".........KKOYYOOOKK.....",
    ".......KKKOYYOOOOOKKK...",
    "......KRRKOOOOOOOOKRRK..",
    "......KRRKOKWOOKWOKRRK..",
    "......KRRKOKKOOKKOKRRK..",
    "......KRRKpWWKKWWpKRRK..",
    "......KRRKOWWWWWWOKRRK..",
    "......KRRKKOWWWWOKKRRK..",
    ".KKKKKKKKKKKKKKKK..KK...",
    "KYYYYOOOOWWWWWWK........",
    "KOOOOOOOOWWWWWK.........",
    "KROOOOOOOOWWWK..........",
    ".KRRRRRRRRWWWWK.........",
  ];
  const LEGS = {
    stand: [
      ".KOK.KRK.KgKKWK.........",
      ".KOK.KRK.KgKKWK.........",
      ".KKK.KKK.KKKKKK.........",
    ],
    splay: [
      ".KOK..KRK.KgK.KWK.......",
      "KOK....KRKKgK...KWK.....",
      "KKK....KKKKKK...KKK.....",
    ],
    jump: [
      "KOK..........KWK........",
      "KK.............KK.......",
      "........................",
    ],
    sleep: [
      ".KKKKKKKKKKKWWWWK.......",
    ],
  };
  /* waggy tail, drawn at (-3, +5) relative to the body */
  const TAIL = [
    [
      ".KKK..",
      "KOYOK.",
      "KOKOK.",
      ".K.KOK",
      "....KO",
    ],
    [
      "......",
      ".KKK..",
      "KOYOK.",
      "KOKKOK",
      ".K..KO",
    ],
  ];
  /* drawn at (10, 4) relative to the body */
  const SHADES = [
    "KKKKKKKK",
    ".KC..KC.",
  ];
  const BONE = [
    ".K....K.",
    "KWKKKKWK",
    ".KWWWWK.",
    "KgKKKKgK",
    ".K....K.",
  ];

  HB.packs.characters.pup = {
    id: "pup",
    trick: "fetch",    // the signature goal: the built-in ball game (or { id, goal, create }: see the header)
    noun: "pup",       // what occasion copy calls this character
    plural: "pups",
    look: "a peach puppy", // how the stage's screen-reader label describes it
    sendoff: "tail wags", // "with love & ..." on the wish card
    treatName: "BONE",
    sprites: { body: DOG_TOP, legs: LEGS, tail: TAIL, shades: SHADES, treat: BONE },

    width: 24,         // body sprite width
    height: 16,        // body top to the ground line when standing
    // offscreen buffer the character is composited in: margin around the body
    // (room for the tail and hats) and total height
    buffer: { ox: 5, oy: 10, h: 30 },

    anchors: {
      head: 14,                              // x of the face centre
      mouth: { right: 15, left: 8 },         // x of the mouth from the body's left edge, by facing
      carry: { right: 13, left: 6, y: 7 },   // where a carried ball is drawn
      hat: { x: 11, y: -7 },
      crown: { x: 10, y: -5 },
      shades: { x: 10, y: 4 },
      tail: { x: -3, y: 5 },
      legs: { y: 14, sleepY: 16 },
      hit: { x: -2, y: -7, w: 28, h: 25 },   // tap box around the body
      shadowW: 18,                           // ground shadow width when standing
      speech: { y: -18, dx: 4 },             // bubble above the head, and how far it sits to the side
      hearts: { dy: -4 },                    // hearts rise from above the head
      cheer: { dy: -14 },                    // "crowned" text above the head
      snore: { dx: 6, dy: 2 },               // sleep Z, beside the head
      crumbs: { x: 20, y: 9 },               // bits that fly while eating
      hatLanding: { dx: -4, dy: -5 },        // where a flying hat lands, from the head x and body top
      treatStop: 18,                         // how far left of a treat it stops to eat
    },

    // 2x2 eyes and the open mouth, drawn over the body
    face: {
      eyes: { xs: [11, 15], y: 4, lid: "O" },
      mouth: { xs: [13, 14], y: 7, open: ["K", "m"] },
    },

    // sounds as data: notes of { freq, dur, slide, vol, at, type }, played by audio.js
    sounds: {
      voice: [
        { freq: 520, dur: 0.07, slide: -180, vol: 0.25 },
        { freq: 440, dur: 0.09, slide: -200, vol: 0.25, at: 0.1 },
      ],
      alert: [{ freq: 700, dur: 0.06, slide: 300, vol: 0.2 }],   // woken up, startled
    },

    voice: {
      alert: "!",                              // woken up, a balloon pops nearby
      idle: ["WOOF!", "ARF!", "YIP!"],
      pet: ["WOOF!", "♥", "ARF!"],
      fireworks: ["WOW!", "!", "OOH"],
      jetRoll: ["WOW!", "COOL!"],
      jetPass: ["ZOOM!", "WOW!", "WOOF!"],
      throw: ["!", "BALL!", "WOOF!"],
      gotBall: "GOT IT!",
      fetchAgain: "AGAIN!",
      fetchMany: "AGAIN!!",
      eaten: "YUM!",
      cheer: "WOOF WOOF",                      // a line in the wish pool
    },
  };
})(window.HB);
