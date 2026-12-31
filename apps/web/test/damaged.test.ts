import { describe, expect, test } from "bun:test";
import { CATALOG, DAMAGED_WORDS, hashAnswer, salvageCardSpec, type DamagedPart } from "@hbm/spec";
import { defaultDraft, defaultLetter, draftReducer, validate } from "../app/design/draft";
import { LOST_PASSWORD_HASH, isLostPassword, repairDraft } from "../app/design/repair";
import { DAMAGE_CAUSE, HELP_ADDRESS, damageWay, damageWhat, lostPasswordNote, repairIntro, repairPasswordNote } from "../lib/damaged";

const PARTS = Object.keys(DAMAGED_WORDS) as DamagedPart[];
const until = new Date("2027-01-10T00:00:00Z");

describe("what a buyer reads about a damaged card", () => {
  test("names the damaged parts in plain words", () => {
    expect(damageWhat(["name", "message"])).toBe("What is damaged: the name and the message.");
    expect(damageWhat(["card"])).toBe("Nothing in this card can be read.");
    expect(damageWhat([])).toBe("Something in this card can't be read.");
  });

  test("says the cause once and does not blame the buyer", () => {
    expect(DAMAGE_CAUSE).toBe("This is a fault on our side, most likely after an update. You did nothing wrong.");
  });

  test("a draft, and a paid card inside its editing days, can be repaired", () => {
    expect(damageWay({ kind: "draft" }, ["name"])).toEqual({ repair: true, text: "You can repair it. What we can still read stays. You enter the rest again." });
    const open = damageWay({ kind: "open", until }, ["name"]);
    expect(open.repair).toBe(true);
    expect(open.text).toContain("Your card stays paid, with the same link and time to edit.");
    expect(damageWay({ kind: "draft" }, ["card"]).text).toContain("You enter the whole card again.");
  });

  test("a closed card says plainly that it cannot be repaired and that the payment is safe", () => {
    expect(damageWay({ kind: "closed" }, ["name"])).toEqual({ repair: false, text: "This card can't be changed any more, so it can't be repaired. Your payment is safe on record." });
  });

  test("there is no help address yet, and no text invents one", () => {
    expect(HELP_ADDRESS).toBeNull();
    for (const state of [{ kind: "draft" }, { kind: "open", until }, { kind: "closed" }] as const) expect(damageWay(state, ["name"]).text).not.toMatch(/@|write to|e-?mail/i);
  });

  test("no sentence has \"fi\" or \"fl\", which the pixel body font draws as one garbled letter", () => {
    const all = [DAMAGE_CAUSE, repairPasswordNote(), lostPasswordNote()];
    for (const state of [{ kind: "draft" }, { kind: "open", until }, { kind: "closed" }] as const) for (const lost of [["card"], ["name"], []] as const) all.push(damageWay(state, lost).text);
    for (const lost of [["card"], ["name", "message", "password"], ["look"], ["age"], []] as const) all.push(damageWhat(lost), repairIntro(lost));
    for (const text of all) expect(text).not.toMatch(/f[il]/i);
  });

  test("no sentence shows a field name, a fault code or a stored value", () => {
    for (const part of PARTS) {
      for (const text of [damageWhat([part]), repairIntro([part]), damageWay({ kind: "open", until }, [part]).text]) expect(text).not.toMatch(/recipient|\w\.\w|zod|invalid_|undefined|\bnull\b|\{|\}|\d{3,}/i);
    }
    expect(repairPasswordNote()).not.toMatch(/hash/i);
    expect(repairIntro(["password"])).toBe(""); // the password has its own sentence
    expect(repairIntro(["name", "password"])).toBe("We could not read the name. Please set it again below, then save the card.");
  });
});

describe("the repair page starts from the salvage", () => {
  test("the start values of a lost part are the builder's own, so a repaired card looks like a new one there", () => {
    expect(salvageCardSpec(null).spec).toEqual(defaultDraft());
  });

  test("a lost letter starts again with the starter letter of the card's own occasion", () => {
    for (const { id } of CATALOG.occasion) {
      const { spec, lost } = salvageCardSpec({ ...defaultDraft(), occasion: id, reward: { kind: "letter", paragraphs: 5 } });
      expect(lost, id).toEqual(["letter"]);
      expect(spec.reward, id).toEqual(defaultLetter(id));
    }
  });

  const stored = (password: unknown) => ({ ...defaultDraft(), recipient: { name: "Mia", age: null }, lock: { opensOn: null, password } });

  test("a readable card has nothing in the way of saving", () => {
    const { spec, lost } = salvageCardSpec(stored(null));
    expect(lost).toEqual([]);
    expect(validate(repairDraft(spec, lost)).ok).toBe(true);
  });

  test("a password that was lost keeps the card from being saved until the buyer decides", () => {
    const { spec, lost } = salvageCardSpec(stored({ match: "exact", hint: "a hint", hash: "?" }));
    expect(lost).toEqual(["password"]);
    const draft = repairDraft(spec, lost);
    expect(isLostPassword(draft.lock.password)).toBe(true);
    expect(draft.lock.password?.hash).toBe(LOST_PASSWORD_HASH);
    expect(validate(draft).ok).toBe(false); // silently no password would open the card to anyone with the link

    expect(validate(draftReducer(draft, { type: "password", hash: null })).ok).toBe(true); // "Remove password"

    const typed = draftReducer(draftReducer(draft, { type: "password", hash: hashAnswer("cake", "exact") }), { type: "hint", hint: "a sweet" });
    expect(validate(typed).ok).toBe(true);
    expect(isLostPassword(typed.lock.password)).toBe(false);
  });

  test("a readable password is kept, and never shown as lost", () => {
    const hash = { ...hashAnswer("cake", "exact"), hint: "a sweet" };
    const { spec, lost } = salvageCardSpec(stored(hash));
    expect(lost).toEqual([]);
    expect(repairDraft(spec, lost).lock.password).toEqual(hash);
  });
});
