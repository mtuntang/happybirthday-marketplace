/**
 * What a card may hold. The schema reads every saved card with these numbers, so they only ever go up: a smaller one would
 * break cards that people already sent. To allow less from now on, check the smaller number where a new card or upload is
 * accepted, and leave this file alone. `saved-cards.test.ts` fails when a saved card would no longer open.
 * The limits on uploads are in `assets.ts` (`assetPolicy`). They apply to new files only, so they may go down.
 */
export const CARD_LIMITS = {
  /** Widths in the pixel font: a letter is 1, an emoji is 3. */
  nameWidth: 20,
  firstWordsWidth: 30,
  age: 120,
  wish: 240,
  from: 24,
  hint: 80,
  /** Also the `maxlength` of `#keybox-input` in play/index.html. */
  answer: 40,
  paragraphs: 10,
  paragraph: 500,
  signOff: 40,
  items: 24,
  photoText: 200,
} as const;
