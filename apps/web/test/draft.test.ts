import { describe, expect, test } from "bun:test";
import { CATALOG, assetPolicy, hashAnswer, parseCardSpec, starterLetterFor, type PackKind, CARD_LIMITS } from "@hbm/spec";
import {
  DRAFT_KEY,
  KINDS,
  applyPicks,
  activePacks,
  defaultDraft,
  defaultLetter,
  defaultPicks,
  draftReducer,
  emptyCollage,
  isStarterLetter,
  letterFor,
  loadDraft,
  picksFromQuery,
  previewSpec,
  serializeDraft,
  unsupportedChars,
  validate,
  type Action,
  type Draft,
  type Picks,
} from "../app/design/draft";

const run = (draft: Draft, ...actions: Action[]) => actions.reduce(draftReducer, draft);
const paragraphsOf = (draft: Draft) => (draft.reward.kind === "letter" ? draft.reward.paragraphs : expect.unreachable("not a letter"));

describe("default draft", () => {
  test("passes parseCardSpec", () => {
    expect(() => parseCardSpec(defaultDraft())).not.toThrow();
  });

  test("passes parseCardSpec for every combination of active packs", () => {
    const ids = (kind: PackKind) => activePacks(kind).map((p) => p.id);
    let combos = 0;
    for (const occasion of ids("occasion"))
      for (const scenery of ids("scenery"))
        for (const character of ids("character")) {
          const picks = { occasion, scenery, character } as Picks;
          expect(() => parseCardSpec(defaultDraft(picks)), JSON.stringify(picks)).not.toThrow();
          combos++;
        }
    expect(combos).toBeGreaterThan(0);
  });
});

describe("draftReducer", () => {
  const base = defaultDraft();

  test("pick changes one pack and leaves the rest", () => {
    for (const kind of KINDS) {
      const id = activePacks(kind).at(-1)!.id;
      const next = run(base, { type: "pick", kind, id });
      expect<string>(next[kind]).toBe(id);
      for (const other of KINDS.filter((k) => k !== kind)) expect<string>(next[other]).toBe(base[other]);
    }
  });

  test("pick ignores an id that is not an active pack", () => {
    expect(run(base, { type: "pick", kind: "occasion", id: "nope" })).toBe(base);
  });

  test("name, age, message and date edit their own field", () => {
    const next = run(
      base,
      { type: "name", name: "Zed" },
      { type: "age", age: 9 },
      { type: "message", field: "body", text: "Hi" },
      { type: "message", field: "from", text: "Ann" },
      { type: "message", field: "line", text: "Hi pal" },
      { type: "opensOn", date: "2027-01-02" },
    );
    expect(next.recipient).toEqual({ name: "Zed", age: 9 });
    expect(next.message).toEqual({ body: "Hi", from: "Ann", line: "Hi pal" });
    expect(next.lock.opensOn).toBe("2027-01-02");
    expect(base.recipient.name).toBe(""); // the input is not mutated
  });

  test("password stores the hash and the hint, never the answer", () => {
    const hash = hashAnswer("coconut", "exact");
    const next = run(base, { type: "password", hash }, { type: "hint", hint: "A TREAT" });
    expect(next.lock.password).toEqual({ match: "exact", hash: hash.hash, hint: "A TREAT" });
    expect(serializeDraft(next).toUpperCase()).not.toContain("COCONUT");
    expect(validate(next).ok).toBe(true);
  });

  test("a forgiving password keeps its length", () => {
    const next = run(base, { type: "password", hash: hashAnswer("ice cream", "forgiving") }, { type: "hint", hint: "H" });
    expect(next.lock.password).toMatchObject({ match: "forgiving", length: 8 });
  });

  test("changing the answer keeps the hint, and null removes the password", () => {
    const set = run(base, { type: "password", hash: hashAnswer("a", "exact") }, { type: "hint", hint: "H" });
    const changed = run(set, { type: "password", hash: hashAnswer("b", "exact") });
    expect(changed.lock.password?.hint).toBe("H");
    expect(run(changed, { type: "password", hash: null }).lock.password).toBeNull();
  });

  test("a hint with no password is ignored", () => {
    expect(run(base, { type: "hint", hint: "H" })).toBe(base);
  });

  test("reward edits: paragraphs, sign, add and remove", () => {
    let next = run(base, { type: "paragraph", index: 0, text: "One" }, { type: "addParagraph" }, { type: "paragraph", index: 1, text: "Two" }, { type: "sign", sign: "Me" });
    expect(next.reward).toEqual({ kind: "letter", paragraphs: ["One", "Two"], sign: "Me" });
    next = run(next, { type: "removeParagraph", index: 0 });
    expect(paragraphsOf(next)).toEqual(["Two"]);
    expect(paragraphsOf(run(next, { type: "removeParagraph", index: 0 }))).toEqual(["Two"]); // keeps one
    let many = base;
    for (let i = 0; i < CARD_LIMITS.paragraphs + 3; i++) many = run(many, { type: "addParagraph" });
    expect(paragraphsOf(many)).toHaveLength(CARD_LIMITS.paragraphs);
  });
});

describe("collage reward", () => {
  const A = "/assets/cards/e73dd888-75f6-4908-924e-168d9bd420ba/c4fbef63-865c-4fae-9809-4fdf5f20b65c.png";
  const B = "/assets/cards/e73dd888-75f6-4908-924e-168d9bd420ba/31961f55-4df2-4bac-92c9-21863b9c07ea.png";
  const C = "/assets/cards/e73dd888-75f6-4908-924e-168d9bd420ba/2fde62f7-db89-4eb7-a384-085a8fb3300e.gif";
  const collage = (): Draft => run(defaultDraft(), { type: "reward", reward: emptyCollage() });
  const itemsOf = (draft: Draft) => (draft.reward.kind === "collage" ? draft.reward.items : expect.unreachable("not a collage"));
  const srcs = (draft: Draft) => itemsOf(draft).map((i) => i.src);

  test("a new collage has no photos yet, which is not a card: validate refuses it until the first one is in", () => {
    const empty = collage();
    expect(itemsOf(empty)).toEqual([]);
    expect(validate(empty).ok).toBe(false);
    expect(validate(run(empty, { type: "addPhoto", src: A })).ok).toBe(true);
  });

  test("a photo is added once, at the end, up to the policy limit", () => {
    expect(srcs(run(collage(), { type: "addPhoto", src: A }, { type: "addPhoto", src: B }, { type: "addPhoto", src: A }))).toEqual([A, B]);
    let full = collage();
    for (let i = 0; i < assetPolicy.maxItemsPerCard + 3; i++) {
      full = run(full, { type: "addPhoto", src: `/assets/cards/e73dd888-75f6-4908-924e-168d9bd420ba/${crypto.randomUUID()}.png` });
    }
    expect(itemsOf(full)).toHaveLength(assetPolicy.maxItemsPerCard);
  });

  test("alt text and the wide flag follow the photo, not its position", () => {
    let d = run(collage(), { type: "addPhoto", src: A }, { type: "addPhoto", src: B }, { type: "photoAlt", src: B, alt: "Us at the lake" }, { type: "photoWide", src: B, wide: true });
    d = run(d, { type: "movePhoto", src: B, by: -1 });
    expect(itemsOf(d)).toEqual([{ src: B, alt: "Us at the lake", wide: true }, { src: A, alt: "" }]);
    d = run(d, { type: "photoWide", src: B, wide: false });
    expect(itemsOf(d)[0]).toEqual({ src: B, alt: "Us at the lake" }); // no `wide: false` left behind
  });

  test("moving past either end, or a photo that is not there, changes nothing", () => {
    const d = run(collage(), { type: "addPhoto", src: A }, { type: "addPhoto", src: B });
    expect(run(d, { type: "movePhoto", src: A, by: -1 })).toBe(d);
    expect(run(d, { type: "movePhoto", src: B, by: 1 })).toBe(d);
    expect(srcs(run(d, { type: "movePhoto", src: A, by: 1 }))).toEqual([B, A]);
    expect(srcs(run(d, { type: "movePhoto", src: C, by: 1 }))).toEqual([A, B]);
  });

  test("removing a photo drops just that one", () => {
    const d = run(collage(), { type: "addPhoto", src: A }, { type: "addPhoto", src: B }, { type: "removePhoto", src: A });
    expect(srcs(d)).toEqual([B]);
  });

  test("photo actions do nothing to a letter, and letter actions do nothing to a collage", () => {
    const letter = defaultDraft();
    expect(run(letter, { type: "addPhoto", src: A })).toBe(letter);
    const photos = run(collage(), { type: "addPhoto", src: A });
    expect(run(photos, { type: "paragraph", index: 0, text: "x" }, { type: "addParagraph" }, { type: "sign", sign: "x" })).toEqual(photos);
  });

  test("a collage with photos passes the same schema the server uses", () => {
    const d = run(collage(), { type: "addPhoto", src: A }, { type: "addPhoto", src: C }, { type: "photoAlt", src: C, alt: "Dancing" });
    expect(() => parseCardSpec(d)).not.toThrow();
  });
});

describe("validate", () => {
  const base = defaultDraft();

  test("names the bad character in a name the pixel font cannot draw", () => {
    const result = validate(run(base, { type: "name", name: "Zoë~Ω" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors["recipient.name"]).toBe('The pixel font cannot draw "~", "Ω"');
  });

  test.each(["José", "Zoë", "François", "Łukasz", "Nuñez", "Şirin"])("a name with accents is valid: %s", (name) => {
    const result = validate(run(base, { type: "name", name }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.draft.recipient.name).toBe(name);
  });

  test("a name typed with a combining accent is valid and comes out composed", () => {
    const result = validate(run(base, { type: "name", name: "Jose\u0301" }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.draft.recipient.name).toBe("José");
  });

  test("the opening line is checked like the name: its length, and the glyph the font cannot draw", () => {
    const long = validate(run(base, { type: "message", field: "line", text: "A".repeat(31) }));
    expect(!long.ok && long.errors["message.line"]).toBe("At most 30 characters");
    const bad = validate(run(base, { type: "message", field: "line", text: "Zoë~" }));
    expect(!bad.ok && bad.errors["message.line"]).toBe('The pixel font cannot draw "~"');
    expect(validate(run(base, { type: "message", field: "line", text: "Remember the lake?" })).ok).toBe(true);
  });

  test("lowercase names are fine because the font folds case", () => {
    expect(validate(run(base, { type: "name", name: "zed" })).ok).toBe(true);
  });

  test("keys errors by field", () => {
    const result = validate(
      run(base, { type: "name", name: "A".repeat(21) }, { type: "age", age: 0 }, { type: "message", field: "body", text: "x".repeat(241) }, { type: "addParagraph" }, { type: "password", hash: hashAnswer("a", "exact") }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.errors).toEqual({
        "recipient.name": "At most 20 characters",
        "recipient.age": "At least 1",
        "message.body": "At most 240 characters",
        "lock.password.hint": "Required",
        "reward.paragraphs.1": "Required",
      });
  });

  test("an emoji is drawn, so the name and the first words take it; the width counts an emoji as 3", () => {
    expect(validate(run(base, { type: "name", name: "Sam 😀" })).ok).toBe(true);
    expect(validate(run(base, { type: "name", name: "👨‍👩‍👧 Mia" })).ok).toBe(true);
    expect(validate(run(base, { type: "name", name: "Leo 🇨🇦" })).ok).toBe(true);
    expect(validate(run(base, { type: "name", name: "😀".repeat(6) + "AB" })).ok).toBe(true);
    const wide = validate(run(base, { type: "name", name: "😀".repeat(7) }));
    expect(!wide.ok && wide.errors["recipient.name"]).toBe("At most 20 characters, and an emoji counts as 3");
    const line = validate(run(base, { type: "message", field: "line", text: "🎉".repeat(11) }));
    expect(!line.ok && line.errors["message.line"]).toBe("At most 30 characters, and an emoji counts as 3");
    expect(validate(run(base, { type: "message", field: "line", text: "🎉".repeat(10) })).ok).toBe(true);
  });

  test("an emoji the sheet does not have is named whole, like a letter the font does not have", () => {
    const result = validate(run(base, { type: "name", name: "Leo 🇽🇽 Ω" }));
    expect(!result.ok && result.errors["recipient.name"]).toBe('The pixel font cannot draw "🇽🇽", "Ω"');
    expect(unsupportedChars("a😀b🇽🇽")).toEqual(["🇽🇽"]);
  });

  test("unsupportedChars lists each character once", () => {
    expect(unsupportedChars("a~b~%")).toEqual(["~", "%"]);
  });

  test("unsupportedChars checks composed letters, so an accent typed as two code points is not reported", () => {
    expect(unsupportedChars("Jose\u0301~")).toEqual(["~"]);
  });
});

describe("loadDraft", () => {
  const fallback = defaultDraft();
  const saved = run(fallback, { type: "name", name: "Zed" });

  test("round-trips a saved draft", () => {
    expect(loadDraft(serializeDraft(saved))).toEqual(saved);
  });

  test("falls back to the default draft for missing, corrupt or invalid storage", () => {
    const bad = [null, "", "{not json", "null", "[]", "{}", '{"v":1}', JSON.stringify({ ...saved, v: 2 }), JSON.stringify({ ...saved, extra: 1 }), JSON.stringify({ ...saved, recipient: { name: "~", age: null } })];
    for (const raw of bad) expect(loadDraft(raw), String(raw)).toEqual(fallback);
  });

  test("falls back for a pack that is not in the catalog or is retired", () => {
    expect(loadDraft(JSON.stringify({ ...saved, character: "dragon" }))).toEqual(fallback);
    const retired = CATALOG.occasion.filter((p) => p.status !== "active");
    for (const p of retired) expect(loadDraft(JSON.stringify({ ...saved, occasion: p.id }))).toEqual(fallback);
  });

  test("falls back for a collage reward: photos live on a saved card, and a browser draft has no card", () => {
    const collage = { ...saved, reward: { kind: "collage", items: [{ src: "/assets/cards/e73dd888-75f6-4908-924e-168d9bd420ba/c4fbef63-865c-4fae-9809-4fdf5f20b65c.png", alt: "x" }] } };
    expect(() => parseCardSpec(collage)).not.toThrow(); // valid spec, but not a browser draft
    expect(loadDraft(JSON.stringify(collage))).toEqual(fallback);
  });

  test("the storage key names the format version", () => {
    expect(DRAFT_KEY).toBe("hbm:draft:v1");
  });
});

describe("picksFromQuery", () => {
  test("keeps active ids and drops the rest", () => {
    const picks = defaultPicks();
    const query = new URLSearchParams({ occasion: picks.occasion, scenery: "nope", character: picks.character });
    expect(picksFromQuery(query)).toEqual({ occasion: picks.occasion, character: picks.character });
  });
});

describe("applyPicks", () => {
  test("changes the picked packs and keeps the buyer's text", () => {
    const named = run(defaultDraft(), { type: "name", name: "Zed" });
    const picks = defaultPicks();
    expect(applyPicks(named, picks)).toEqual(named);
    expect(applyPicks(named, {})).toBe(named);
  });
});

describe("previewSpec", () => {
  test("party drops the password, lock keeps it", () => {
    const withPassword = run(defaultDraft(), { type: "password", hash: hashAnswer("a", "exact") }, { type: "hint", hint: "H" }, { type: "opensOn", date: "2027-01-02" });
    expect(previewSpec(withPassword, "lock")).toEqual(withPassword);
    const party = previewSpec(withPassword, "party");
    expect(party.lock).toEqual({ opensOn: "2027-01-02", password: null });
    expect(() => parseCardSpec(party)).not.toThrow();
    expect(withPassword.lock.password).not.toBeNull(); // the draft is untouched
  });
});

describe("wording and the age field", () => {
  const valentines = run(defaultDraft(), { type: "pick", kind: "occasion", id: "valentines" });
  const birthday = run(defaultDraft(), { type: "pick", kind: "occasion", id: "birthday" });

  test("wording picks one of the occasion's wordings", () => {
    expect(run(valentines, { type: "wording", id: "ask" }).wording).toBe("ask");
    expect(run(valentines, { type: "wording", id: "ask" }, { type: "wording", id: "happy" }).wording).toBe("happy");
  });

  test("wording ignores an id the occasion does not have, and any wording on an occasion without wordings", () => {
    expect(run(valentines, { type: "wording", id: "shout" })).toBe(valentines);
    expect(run(birthday, { type: "wording", id: "ask" })).toBe(birthday);
  });

  test("a draft carries no wording until one is picked, and the card is valid either way", () => {
    expect("wording" in valentines).toBe(false);
    expect(validate(valentines).ok).toBe(true);
    expect(validate(run(valentines, { type: "wording", id: "ask" })).ok).toBe(true);
  });

  test("moving to an occasion without wordings drops the wording from the card", () => {
    const next = run(valentines, { type: "wording", id: "ask" }, { type: "pick", kind: "occasion", id: "birthday" });
    expect("wording" in next).toBe(false);
    expect("wording" in (validate(next).ok ? parseCardSpec(next) : {})).toBe(false);
  });

  test("an invalid age is dropped when the occasion has no age field, so the card stays valid", () => {
    const typed = run(birthday, { type: "age", age: 200 });
    expect(validate(typed).ok).toBe(false);
    const next = run(typed, { type: "pick", kind: "occasion", id: "valentines" });
    expect(next.recipient.age).toBeNull();
    expect(validate(next).ok).toBe(true);
    for (const age of [0, 121, 2.5, Number.NaN]) expect(run(birthday, { type: "age", age }, { type: "pick", kind: "occasion", id: "valentines" }).recipient.age, String(age)).toBeNull();
  });

  test("a valid age is kept, so switching back to Birthday still has it", () => {
    const next = run(birthday, { type: "age", age: 30 }, { type: "pick", kind: "occasion", id: "valentines" }, { type: "pick", kind: "occasion", id: "birthday" });
    expect(next.recipient.age).toBe(30);
  });

  test("an invalid age stays while the new occasion still has an age field, for the buyer to fix", () => {
    expect(run(birthday, { type: "age", age: 200 }, { type: "pick", kind: "occasion", id: "christmas" }).recipient.age).toBe(200);
  });

  test("picking another kind leaves the wording and the age alone", () => {
    const ask = run(valentines, { type: "wording", id: "ask" }, { type: "pick", kind: "scenery", id: "meadow" });
    expect(ask.wording).toBe("ask");
  });

  test("a saved Valentine's draft keeps its wording through storage", () => {
    const ask = run(valentines, { type: "wording", id: "ask" });
    expect(loadDraft(serializeDraft(ask)).wording).toBe("ask");
  });
});

describe("starter letter", () => {
  const occasions = activePacks("occasion").map((p) => p.id);
  const draftOf = (occasion: string) => defaultDraft({ ...defaultPicks(), occasion } as Picks);
  const sentences = (text: string) => text.split(/[.!?]+\s*/).filter(Boolean);

  test("every occasion has its own short, warm text of two sentences at most", () => {
    const texts = occasions.map((o) => starterLetterFor(o as never));
    for (const text of texts) {
      expect(text.length).toBeGreaterThan(20);
      expect(sentences(text).length).toBeLessThanOrEqual(2);
    }
    expect(new Set(texts).size).toBe(occasions.length);
    // The old one-for-all text must not be the text of any occasion that is not about cake.
    expect(starterLetterFor("christmas")).not.toMatch(/cake|birthday/i);
    expect(starterLetterFor("valentines")).not.toMatch(/cake|birthday|christmas/i);
    expect(starterLetterFor("anniversary")).not.toMatch(/cake|birthday|christmas/i);
  });

  test("a new draft starts with the letter of its occasion, and it is a valid card", () => {
    for (const occasion of occasions) {
      const draft = draftOf(occasion);
      expect(paragraphsOf(draft)).toEqual([starterLetterFor(occasion as never)]);
      expect(defaultLetter(occasion as never).paragraphs).toEqual(paragraphsOf(draft));
      expect(() => parseCardSpec(draft)).not.toThrow();
    }
  });

  test("changing the occasion swaps a letter nobody wrote, from every occasion to every other", () => {
    for (const from of occasions)
      for (const to of occasions) {
        const next = run(draftOf(from), { type: "pick", kind: "occasion", id: to });
        expect(paragraphsOf(next), `${from} -> ${to}`).toEqual([starterLetterFor(to as never)]);
      }
  });

  test("changing the occasion never touches the buyer's own words, one paragraph or several", () => {
    const mine = run(draftOf("birthday"), { type: "paragraph", index: 0, text: "Thanks for the soup, Sam." });
    expect(paragraphsOf(run(mine, { type: "pick", kind: "occasion", id: "christmas" }))).toEqual(["Thanks for the soup, Sam."]);
    const two = run(draftOf("birthday"), { type: "addParagraph" });
    expect(paragraphsOf(run(two, { type: "pick", kind: "occasion", id: "valentines" }))).toEqual([starterLetterFor("birthday"), ""]);
    // an edit that is then undone is untouched again
    const undone = run(mine, { type: "paragraph", index: 0, text: starterLetterFor("birthday") });
    expect(paragraphsOf(run(undone, { type: "pick", kind: "occasion", id: "anniversary" }))).toEqual([starterLetterFor("anniversary")]);
  });

  test("a picture reward is left alone, and a stashed letter follows the occasion when it comes back", () => {
    const withPhotos = run(draftOf("birthday"), { type: "reward", reward: emptyCollage() });
    expect(run(withPhotos, { type: "pick", kind: "occasion", id: "christmas" }).reward).toEqual(emptyCollage());
    const letter = defaultLetter("birthday");
    expect(letterFor(letter, "christmas").paragraphs).toEqual([starterLetterFor("christmas")]);
    const own = { ...letter, paragraphs: ["Mine."] };
    expect(letterFor(own, "christmas")).toBe(own);
  });

  test("every starter text, and the one the first version had, counts as untouched", () => {
    for (const occasion of occasions) expect(isStarterLetter(defaultLetter(occasion as never))).toBe(true);
    expect(isStarterLetter({ ...defaultLetter(), paragraphs: ["Happy day! I hope it is full of cake, friends and good surprises."] })).toBe(true);
    expect(isStarterLetter({ ...defaultLetter(), paragraphs: [` ${starterLetterFor("christmas")} `] })).toBe(true);
    expect(isStarterLetter({ ...defaultLetter(), paragraphs: [`${starterLetterFor("christmas")} Love, Sam`] })).toBe(false);
    expect(isStarterLetter({ ...defaultLetter(), paragraphs: [starterLetterFor("christmas"), ""] })).toBe(false);
    expect(isStarterLetter(emptyCollage())).toBe(false);
  });
});
