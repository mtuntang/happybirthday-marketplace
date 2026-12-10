/**
 * Glyphs the engine's 3x5 bitmap font can draw (`G` in
 * apps/web/public/play/js/font.js). A test compares this list with the file,
 * so the two cannot drift. The font folds lowercase to uppercase, so a name is
 * checked after `toUpperCase()`, the same way `font.supports` does.
 */
export const FONT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?.,'-+:/&*♥ ";

const SUPPORTED = new Set(FONT_CHARS);

/** Mirrors `HB.font.supports` in font.js. */
export function fontSupports(text: string): boolean {
  return [...text.toUpperCase()].every((ch) => SUPPORTED.has(ch));
}
