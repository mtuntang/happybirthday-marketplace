import { EMOJI_KEYS } from "./emoji-set";

/**
 * Glyphs the engine's 3x5 bitmap font can draw (`G` in
 * apps/web/public/play/js/font.js), as the capitals the font folds text to. A
 * test compares this list with the file, so the two cannot drift.
 *
 * The font is capitals only. It draws the letters of the Western, Central and
 * Northern European languages and Turkish (Latin-1 Supplement and Latin
 * Extended-A, plus Romanian S and T with comma below); lowercase input folds to
 * these. It also draws the emoji of `emoji-set.ts` as 11x11 pictures, three
 * letters wide (see `fontWidth`). Greek and Cyrillic are not drawn.
 */
export const FONT_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?.,'-+:/&*♥ " +
  "ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞß" +
  "ĂĄĆČĎĐĘĚĞİĹĽŁŃŇŐŒŔŘŚŞŠŢŤŮŰŸŹŻŽ" +
  "ȘȚ";

const SUPPORTED = new Set(FONT_CHARS);
const EMOJI_SET = new Set(EMOJI_KEYS.split(" "));

/** How many letter widths an emoji takes: its picture is 11 px, which is 3 * 4 - 1. */
export const EMOJI_WIDTH = 3;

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

/**
 * One emoji as a person sees it: a keycap, a flag (two regional indicators, or a black flag with tag letters), or a
 * pictograph with its skin tone, its variation selector and the ones joined to it by U+200D (a family, a couple).
 * Mirrors `EMOJI` in font.js.
 */
const EMOJI =
  /[0-9#*]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|\u{1F3F4}[\u{E0020}-\u{E007E}]+\u{E007F}|(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}(?=[\uFE0F\u200D]))(?:\uFE0F|\p{Emoji_Modifier})*(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})*)*/uy;

function split(s: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; ) {
    EMOJI.lastIndex = i;
    const m = EMOJI.exec(s);
    const tok = m ? m[0] : String.fromCodePoint(s.codePointAt(i)!);
    out.push(tok);
    i += tok.length;
  }
  return out;
}

/** Text as the font reads it: each token is one letter (one code point) or one whole emoji. Mirrors `HB.font.tokens`. */
export const fontTokens = (text: string): string[] => split(foldForFont(text));

/**
 * The key of an emoji in the sheet, or null when the token is not an emoji. A character that has a text style and an
 * emoji style is the emoji only with U+FE0F after it: "♥" stays the letter, "♥" followed by U+FE0F is the emoji. A key is the code points in lower-case hex joined by "-", without U+FE0F and, in a sequence,
 * without skin tones, because a tone falls back to the plain emoji. Mirrors `emojiKey` in font.js.
 */
export function emojiKey(token: string): string | null {
  EMOJI.lastIndex = 0;
  const whole = EMOJI.exec(token);
  if (!whole || whole[0].length !== token.length) return null; // "♥", "©" and "❤" alone are plain characters, not emoji
  const cps = [...token].map((c) => c.codePointAt(0)!);
  let kept = cps.filter((c) => c !== 0xfe0f);
  if (kept.length > 1) kept = kept.filter((c) => c < 0x1f3fb || c > 0x1f3ff);
  return kept.map((c) => c.toString(16)).join("-");
}

const isEmoji = (token: string): boolean => {
  const key = emojiKey(token);
  return key !== null && EMOJI_SET.has(key);
};

/** Can this string be drawn with the font? Mirrors `HB.font.supports` in font.js. */
export function fontSupports(text: string): boolean {
  return fontTokens(text).every((tok) => SUPPORTED.has(tok) || isEmoji(tok));
}

/** The room the string takes, in letter widths: a letter is 1 and an emoji is 3. Mirrors `HB.font.units` in font.js. */
export function fontWidth(text: string): number {
  return fontTokens(text).reduce((sum, tok) => sum + (isEmoji(tok) ? EMOJI_WIDTH : 1), 0);
}

/** The parts of `text` the font cannot draw, once each, in order, as typed: a letter, or a whole emoji that the sheet lacks. */
export function unsupportedParts(text: string): string[] {
  return [...new Set(split(toNfc(text)).filter((tok) => !SUPPORTED.has(foldForFont(tok)) && !isEmoji(tok)))];
}

/** The words for a string that is too wide. The note about emoji comes only when the string holds one. */
export function tooWideMessage(text: string, max: number): string {
  const emoji = fontTokens(text).some(isEmoji);
  return `at most ${max} characters${emoji ? `, and an emoji counts as ${EMOJI_WIDTH}` : ""}`;
}
