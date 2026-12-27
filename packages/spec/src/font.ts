/**
 * Glyphs the engine's 3x5 bitmap font can draw (`G` in
 * apps/web/public/play/js/font.js), as the capitals the font folds text to. A
 * test compares this list with the file, so the two cannot drift.
 *
 * The font is capitals only. It draws the letters of the Western, Central and
 * Northern European languages and Turkish (Latin-1 Supplement and Latin
 * Extended-A, plus Romanian S and T with comma below); lowercase input folds to
 * these. Greek, Cyrillic and emoji are not drawn.
 */
export const FONT_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?.,'-+:/&*♥ " +
  "ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞß" +
  "ĂĄĆČĎĐĘĚĞİĹĽŁŃŇŐŒŔŘŚŞŠŢŤŮŰŸŹŻŽ" +
  "ȘȚ";

const SUPPORTED = new Set(FONT_CHARS);

/**
 * Composed (NFC) form, so "e" followed by a combining accent is the one letter
 * "é". The schema applies it to names and opening lines, and `fontSupports`
 * applies it before checking, so decomposed input from a keyboard or a paste is
 * accepted and stored composed.
 */
export const toNfc = (text: string): string => text.normalize("NFC");

/**
 * What the font draws for `text`: composed, then upper case one letter at a time.
 * A letter whose upper case is not a single letter stays as it is ("ß" is "SS",
 * "ﬁ" is "FI"), so drawing never makes a string longer and a count of
 * characters is a count of glyphs. Mirrors `HB.font.fold` in font.js.
 */
export function foldForFont(text: string): string {
  return [...toNfc(text)]
    .map((ch) => {
      const up = ch.toUpperCase();
      return [...up].length === 1 ? up : ch;
    })
    .join("");
}

/** Mirrors `HB.font.supports` in font.js. */
export function fontSupports(text: string): boolean {
  return [...foldForFont(text)].every((ch) => SUPPORTED.has(ch));
}
