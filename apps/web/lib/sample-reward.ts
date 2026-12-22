// What the landing page's demo shows as the reward. It is a sample for the visitor's eyes only.
import type { CollageReward, Draft, LetterReward } from "../app/design/draft";

/**
 * The photos and the clip in the demo, in the order they appear. Another clip is one more line like the first:
 * the engine plays any `src` that ends in `.mp4`, `.webm` or `.mov` as a muted, looping clip (ui.js, `buildCollage`).
 * Nothing loads until the reward is shown, because the engine builds its items then. All of it is AI-made and the page says so.
 */
export const SAMPLE_ITEMS: CollageReward["items"] = [
  { src: "/sample/candles.mp4", alt: "Blowing on trick candles that will not go out, and laughing" },
  { src: "/sample/dog.webp", alt: "Laughing and hugging a fluffy dog on the sofa" },
  { src: "/sample/beach.webp", alt: "Holding back windblown hair on a pebble beach" },
  { src: "/sample/noodles.webp", alt: "About to eat a big bowl of noodles with chopsticks" },
  { src: "/sample/cake.webp", alt: "Smiling beside a strawberry cake on the table" },
];

/** Words any sender could type into the builder's letter. They fit every occasion, so changing it leaves the letter true. */
export const SAMPLE_LETTER: LetterReward = {
  kind: "letter",
  paragraphs: ["I wanted to tell you something I don't say enough.", "Thank you for being you. I'm so glad you're in my life, and I hope today is full of good things."],
  sign: "with love ♥",
};

export type RewardChoice = "collage" | "letter";

/**
 * The card the demo plays: the visitor's valid `draft` with a sample reward in place of its own.
 * The photos' `/sample/...` paths are refused by the CardSpec schema on purpose (a saved card may only name its own
 * uploads), so this is called after validation and its result goes to the preview and nowhere else: not to the
 * `/design` link, not to the draft in localStorage and not to a save.
 */
export function withSampleReward(draft: Draft, choice: RewardChoice): Draft {
  return { ...draft, reward: choice === "letter" ? SAMPLE_LETTER : { kind: "collage", items: SAMPLE_ITEMS } };
}
