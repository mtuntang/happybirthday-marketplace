import { describe, expect, test } from "bun:test";
import { notSavedReason } from "../app/design/saveProblem";

describe("notSavedReason: why the latest change is not saved", () => {
  test("names the first box from the top, with its error", () => {
    expect(notSavedReason({ "message.body": "At most 240 characters", "recipient.name": "Required" })).toBe("Latest change not saved. Name: Required");
  });

  test("a letter's paragraphs come before its sign-off, in order", () => {
    expect(notSavedReason({ "reward.paragraphs.2": "Required", "reward.paragraphs.0": "At most 600 characters", "reward.sign": "Required" })).toBe("Latest change not saved. Paragraph 1: At most 600 characters");
    expect(notSavedReason({ "reward.sign": "Required", "lock.opensOn": "Enter a valid value" })).toBe("Latest change not saved. Opens on: Enter a valid value");
    expect(notSavedReason({ "reward.paragraphs.2": "Required", "reward.paragraphs.0": "At most 600 characters" })).toBe("Latest change not saved. Paragraph 1: At most 600 characters");
  });

  test("uses the occasion's word for the age, and a key with no box of its own still gives a reason", () => {
    expect(notSavedReason({ "recipient.age": "At least 0" }, "Years together")).toBe("Latest change not saved. Years together: At least 0");
    expect(notSavedReason({ "lock.password.hash": "Required" })).toBe("Latest change not saved. Password: Required");
    expect(notSavedReason({ "something.new": "Odd" })).toBe("Latest change not saved. The card: Odd");
    expect(notSavedReason({})).toBe("Latest change not saved.");
  });
});
