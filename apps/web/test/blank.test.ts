import { describe, expect, test } from "bun:test";
import { blankParts, blankQuestion } from "../app/design/blank";
import { activePacks, defaultDraft, defaultPicks, draftReducer, emptyCollage, type Picks } from "../app/design/draft";

const fresh = defaultDraft();
const named = draftReducer(fresh, { type: "name", name: "Mia" });
const wished = draftReducer(named, { type: "message", field: "body", text: "Cake all day." });
const own = draftReducer(wished, { type: "paragraph", index: 0, text: "You are the best." });

describe("blankParts", () => {
  test("a card nobody touched is missing the name, the wish and the letter, in the order of the form", () => {
    expect(blankParts(fresh).map((p) => [p.kind, p.fieldId])).toEqual([["name", "name"], ["wish", "body"], ["letter", "paragraph-0"]]);
  });

  test("each part drops out once the buyer fills it", () => {
    expect(blankParts(named).map((p) => p.kind)).toEqual(["wish", "letter"]);
    expect(blankParts(wished).map((p) => p.kind)).toEqual(["letter"]);
    expect(blankParts(own)).toEqual([]);
  });

  test("spaces alone are empty, and a letter with another paragraph is no longer the sample", () => {
    expect(blankParts(draftReducer(own, { type: "name", name: "   " })).map((p) => p.kind)).toEqual(["name"]);
    expect(blankParts(draftReducer(draftReducer(wished, { type: "addParagraph" }), { type: "paragraph", index: 1, text: "More" }))).toEqual([]);
  });

  test("the first words, the sender, the age and the picks may stay as they are", () => {
    expect(blankParts(own).length).toBe(0);
    expect(own.message.line).toBe("");
    expect(own.message.from).toBe("");
  });

  test("photos and clips have no sample letter to leave", () => {
    expect(blankParts(draftReducer(wished, { type: "reward", reward: emptyCollage() }))).toEqual([]);
  });
});

describe("blankParts and the starter letters", () => {
  const filled = (draft: typeof fresh) => draftReducer(draftReducer(draft, { type: "name", name: "Mia" }), { type: "message", field: "body", text: "Hi." });

  test("the starter letter of every occasion counts as untouched, and the buyer's own words do not", () => {
    for (const { id } of activePacks("occasion")) {
      const draft = filled(defaultDraft({ ...defaultPicks(), occasion: id } as Picks));
      expect(blankParts(draft).map((p) => p.kind), id).toEqual(["letter"]);
      expect(blankParts(draftReducer(draft, { type: "paragraph", index: 0, text: "Thanks for everything." })), id).toEqual([]);
    }
  });

  test("a letter saved with the first version's text counts as untouched on any occasion", () => {
    const old = draftReducer(filled(defaultDraft()), { type: "paragraph", index: 0, text: "Happy day! I hope it is full of cake, friends and good surprises." });
    expect(blankParts(draftReducer(old, { type: "pick", kind: "occasion", id: "christmas" })).map((p) => p.kind)).toEqual(["letter"]);
  });
});

describe("blankQuestion", () => {
  test("it names what is missing, in short plain words", () => {
    expect(blankQuestion(blankParts(fresh))).toBe("Your card has no name and no wish yet. The letter is still the sample one. Add them now?");
    expect(blankQuestion(blankParts(named))).toBe("Your card has no wish yet. The letter is still the sample one. Add them now?");
    expect(blankQuestion(blankParts(draftReducer(own, { type: "name", name: "" })))).toBe("Your card has no name yet. Add it now?");
    expect(blankQuestion(blankParts(draftReducer(wished, { type: "name", name: "" })))).toBe("Your card has no name yet. The letter is still the sample one. Add them now?");
  });

  test("a card with nothing missing asks nothing", () => {
    expect(blankQuestion([])).toBe("");
  });
});
