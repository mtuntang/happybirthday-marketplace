import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { defaultDraft, textDraft, defaultPicks, validate } from "../app/design/draft";
import { SAMPLE_ITEMS, SAMPLE_LETTER, withSampleReward } from "../lib/sample-reward";

describe("the landing page's sample reward", () => {
  test("the letter is one a sender could write: the card schema accepts it", () => {
    expect(validate({ ...defaultDraft(), reward: SAMPLE_LETTER }).ok).toBe(true);
    expect(SAMPLE_LETTER.paragraphs.length).toBeLessThanOrEqual(2);
  });

  test("every sample photo is a file we ship, with alt text", () => {
    for (const item of SAMPLE_ITEMS) {
      expect(existsSync(join(import.meta.dir, "../public", item.src)), item.src).toBe(true);
      expect(item.alt.length).toBeGreaterThan(10);
    }
  });

  test("the second sample is a clip the engine plays as one, and a photo is not", () => {
    const isClip = (src: string) => /\.(mp4|webm|mov)$/.test(src); // ui.js, buildCollage
    expect(SAMPLE_ITEMS.flatMap((item, i) => (isClip(item.src) ? [i] : []))).toEqual([1]);
    expect(SAMPLE_ITEMS.length).toBeGreaterThan(4); // enough for the print's frames to take turns
  });

  test("the schema refuses the sample photos, so they can only be attached after validation", () => {
    expect(validate({ ...defaultDraft(), reward: { kind: "collage", items: SAMPLE_ITEMS } }).ok).toBe(false);
  });

  test("the visitor's own card is left alone: only the copy handed to the preview carries the sample", () => {
    const { draft } = textDraft(defaultPicks(), { name: "Mia", message: "Hi" });
    const before = JSON.stringify(draft);
    const demo = withSampleReward(draft, "collage");
    expect(demo.reward.kind).toBe("collage");
    expect(withSampleReward(draft, "letter").reward).toEqual(SAMPLE_LETTER);
    expect(demo.recipient.name).toBe("Mia");
    expect(JSON.stringify(draft)).toBe(before);
    expect(before).not.toContain("/sample/");
    expect(validate(draft).ok).toBe(true);
  });
});
