/* ==========================================================================
   PACKS — resolves the three packs the spec names into HB.pack, which the
   engine reads: HB.pack.character, HB.pack.occasion, HB.pack.scenery.
   boot.js loaded the pack files; each registered itself in HB.packs.
   Loaded after sprites.js and BEFORE audio, lock, ui and party.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const KINDS = { character: "characters", occasion: "occasions", scenery: "sceneries" };

  HB.pack = {};
  for (const [kind, dir] of Object.entries(KINDS)) {
    const id = HB.spec[kind];
    const pack = HB.packs[dir][id];
    if (!pack) throw new Error(`no ${kind} pack "${id}" (js/packs/${dir}/${id}.js did not register it)`);
    if (pack.id !== id) throw new Error(`js/packs/${dir}/${id}.js registered a pack with id "${pack.id}"`);
    HB.validateSprites(`${kind} ${id}`, pack.sprites);
    HB.pack[kind] = pack;
  }

  // A scenery may add palette keys but never redefine one: sprites keep their colours.
  for (const [key, color] of Object.entries(HB.pack.scenery.palette)) {
    if (key in HB.PALETTE) throw new Error(`scenery "${HB.pack.scenery.id}" redefines palette key "${key}"`);
    HB.PALETTE[key] = color;
  }
})(window.HB);
