/* ==========================================================================
   MOMENT: birthday + meadow + pup   (js/packs/moments/<occasion>-<scenery>-<character>.js)
   One optional file per combo: the one thing that only this combination does,
   found by play. It is never a goal and never counts toward the reward. The
   file is loaded only for the combo it is named for; boot.js ignores a missing
   file, so most combos have none. This one is a documented stub (a pack agent
   fills it in); it draws nothing and says nothing.

   Register under the combo's key "<occasion>/<scenery>/<character>". A file
   that registers under another key throws at boot (packs.js).

     HB.packs.moments["birthday/meadow/pup"] = {
       id: "mole-party",            // required, a short name for tests and logs
       hint: "Psst... dig somewhere",  // optional: shown once in the hint line after 60 s without a tap
                                    // (the `idle` event), unless env.momentFound() already ran
       create(env) {                // once per card, like a scenery's or a game's
         return {                   // every hook is optional
           layout() {},             // each resize, after the scenery's
           update(dt) {},           // each 60 Hz step
           drawBack(ctx, t) {}, drawMid(ctx, t) {}, drawFront(ctx, t) {}, // the scenery's layers, drawn after it and before the games
           click(x, y) { return false; }, // a world tap: after the scenery, before the occasion's games; true = taken
           next() { return null; },       // [x, y] to tap to move the moment along, or null (tests and hints use it)
         };
       },
     };

   What `env` gives a moment, beyond the scenery's own members (docs/architecture.md, "Combos"):
     env.on(name, fn)   engine events: step, land, candleOut, giftOpen, flyby, pet, tap, idle, drop
     env.ground         { material, dig(x), drop(item), print(x, facing), clearPrints(a, b) }
     env.partner        the second animal (anniversary), or null
     env.intent         { tone, pace }
     env.hero           x, y, headX, facing, state, width, walkTo, jump, say, face(dir), busy(seconds)
     env.momentFound()  call it when the player has found the moment: no hint will show
     env.unlock/say/hearts/banner/floatText/burst/sfx/particles ... as for any game
   Keep a card nobody has touched quiet: start nothing until the player acts (a tap, a pet, an event).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  HB.packs.moments["birthday/meadow/pup"] = {
    id: "stub",
    create() {
      return {};
    },
  };
})(window.HB);
