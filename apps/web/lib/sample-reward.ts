// What the landing page's demo shows as the reward. It is a sample for the visitor's eyes only.
import type { CollageReward, Draft, LetterReward } from "../app/design/draft";

/**
 * The photos and the clip in the demo, in the order they appear. Another clip is one more line like the second:
 * the engine plays any `src` that ends in `.mp4`, `.webm` or `.mov` as a muted, looping clip (ui.js, `buildCollage`).
 * There are more than four on purpose, so the visitor sees the print's frames take turns.
 * Nothing loads until the reward is shown, because the engine builds its items then.
 */
export const SAMPLE_ITEMS: CollageReward["items"] = [
  { src: "/sample/dog.webp", alt: "Laughing and hugging a fluffy dog on the sofa" },
  { src: "/sample/candles.mp4", alt: "Blowing on trick candles that will not go out, and laughing" },
  { src: "/sample/beach.webp", alt: "Holding back windblown hair on a pebble beach" },
  { src: "/sample/noodles.webp", alt: "About to eat a big bowl of noodles with chopsticks" },
  { src: "/sample/cookies.webp", alt: "Holding up a tray of misshapen cookies, with flour on her cheek" },
  { src: "/sample/karaoke.webp", alt: "Singing with her eyes shut in a karaoke room" },
  { src: "/sample/cake.webp", alt: "Smiling beside a strawberry cake on the table" },
  { src: "/sample/selfie.webp", alt: "Pulling silly faces in a selfie with a friend" },
  { src: "/sample/roadtrip.webp", alt: "Asleep in the passenger seat on a road trip" },
  { src: "/sample/hike.webp", alt: "Two thumbs up on a muddy forest hike" },
  { src: "/sample/watermelon.webp", alt: "Laughing over a dripping slice of watermelon in the park" },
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
