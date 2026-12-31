import { describe, expect, test } from "bun:test";
import { checkoutBlock } from "../app/design/checkout";

const ready = { loaded: true, closed: false, uploading: false, errors: {} };

describe("checkoutBlock", () => {
  test("a card with nothing in the way has no reason", () => {
    expect(checkoutBlock(ready)).toBeNull();
  });

  test("each cause that is not a box says so in plain words and names no box", () => {
    expect(checkoutBlock({ ...ready, loaded: false })).toEqual({ text: "Getting your card ready…", wait: true });
    expect(checkoutBlock({ ...ready, closed: true })?.text).toContain("can't be changed any more");
    expect(checkoutBlock({ ...ready, uploading: true })).toEqual({ text: "Photos or clips are still uploading. Wait for them to finish.", wait: true });
  });

  test("a bad box is named with its error, and the button says where it goes", () => {
    expect(checkoutBlock({ ...ready, errors: { "recipient.name": 'The pixel font cannot draw "~"' } })).toEqual({
      text: 'Fix Name to continue: The pixel font cannot draw "~"',
      fieldId: "name",
      goTo: "Go to Name",
    });
  });

  test("with several bad boxes the one nearest the top of the page is named, whatever order the errors came in", () => {
    const errors = { "reward.sign": "At most 40 characters", "reward.paragraphs.2": "Required", "reward.paragraphs.1": "Required", "message.body": "At most 240 characters", "message.line": "At most 30 characters" };
    expect(checkoutBlock({ ...ready, errors })?.fieldId).toBe("line"); // First words comes before Wish
    delete (errors as Record<string, string>)["message.line"];
    delete (errors as Record<string, string>)["message.body"];
    expect(checkoutBlock({ ...ready, errors })).toMatchObject({ fieldId: "paragraph-1", goTo: "Go to Paragraph 2" });
    delete (errors as Record<string, string>)["reward.paragraphs.1"];
    delete (errors as Record<string, string>)["reward.paragraphs.2"];
    expect(checkoutBlock({ ...ready, errors })?.fieldId).toBe("sign");
  });

  test("the age box uses the occasion's own word", () => {
    expect(checkoutBlock({ ...ready, errors: { "recipient.age": "At least 1" }, ageLabel: "Years together" })?.goTo).toBe("Go to Years together");
  });

  test("a password problem goes to the hint, and any other lock problem goes to the password box", () => {
    expect(checkoutBlock({ ...ready, errors: { "lock.password.hint": "Required" } })?.fieldId).toBe("password-hint");
    expect(checkoutBlock({ ...ready, errors: { "lock.password.hash": "Enter a valid value" } })?.fieldId).toBe("password-answer");
  });

  test("an empty collage asks for a photo", () => {
    expect(checkoutBlock({ ...ready, errors: { "reward.items": "At least 1" } })).toEqual({ text: "Add a photo or clip to continue.", fieldId: "collage-add", goTo: "Add photos" });
  });

  test("an error that names no box still gives a reason, with no link", () => {
    expect(checkoutBlock({ ...ready, errors: { occasion: "Enter a valid value" } })).toEqual({ text: "Something on the card needs fixing before you can pay." });
  });

  test("not loaded outranks a closed card, which outranks an upload, which outranks a bad box", () => {
    const errors = { "recipient.name": "Required" };
    expect(checkoutBlock({ loaded: false, closed: true, uploading: true, errors })?.text).toBe("Getting your card ready…");
    expect(checkoutBlock({ loaded: true, closed: true, uploading: true, errors })?.text).toContain("can't be changed");
    expect(checkoutBlock({ loaded: true, closed: false, uploading: true, errors })?.text).toContain("uploading");
  });
});
