import { describe, expect, test } from "bun:test";
import * as fc from "fast-check";
import { CardSpec, DAMAGED_WORDS, PART_OF_FIELD, assetPath, damagedWords, hashAnswer, newAssetKey, salvageCardSpec, type DamagedPart } from "../src";

const CARD = "3f1c2a64-8b0e-4c5d-9a7e-1b2c3d4e5f60";
const OTHER = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const photo = (card = CARD) => assetPath(newAssetKey(card, "image/png"));

const good = (): Record<string, any> => ({
  v: 1,
  occasion: "christmas",
  scenery: "snowy-night",
  character: "cat",
  recipient: { name: "Mia", age: null },
  message: { body: "Happy day, Mia!", from: "Sam", line: "Hi!" },
  lock: { opensOn: "2027-02-01", password: { ...hashAnswer("cake", "exact"), hint: "a sweet" } },
  reward: { kind: "letter", paragraphs: ["Dear Mia.", "Love."], sign: "Sam" },
});

/** The same card with one field broken the way an update could break it. */
const broken = (mutate: (s: any) => void) => {
  const s = good();
  mutate(s);
  return s;
};

describe("a card that can be read", () => {
  test("comes back as it is, with nothing lost", () => {
    const { spec, lost } = salvageCardSpec(good(), CARD);
    expect(lost).toEqual([]);
    expect(spec).toEqual(CardSpec.parse(good()));
  });
});

describe("one broken part loses that part and keeps the rest", () => {
  const cases: [string, (s: any) => void, DamagedPart[], (spec: CardSpec) => void][] = [
    ["the name", (s) => (s.recipient.name = 42), ["name"], (c) => expect(c.recipient.name).toBe("")],
    ["the age", (s) => (s.recipient.age = "old"), ["age"], (c) => expect(c.recipient.age).toBeNull()],
    ["the message", (s) => (s.message.body = ["x"]), ["message"], (c) => expect(c.message).toEqual({ body: "", from: "Sam", line: "Hi!" })],
    ["a name the pixel font cannot draw", (s) => (s.recipient.name = "Zoë~"), ["name"], (c) => expect(c.recipient.name).toBe("")],
    ["the occasion", (s) => (s.occasion = "arbor-day"), ["look"], (c) => expect([c.scenery, c.character]).toEqual(["snowy-night", "cat"])],
    ["the wording", (s) => (s.wording = "nonsense"), ["look"], (c) => expect(c.wording).toBeUndefined()],
    ["the date", (s) => (s.lock.opensOn = "2027-02-31"), ["opensOn"], (c) => expect(c.lock.opensOn).toBeNull()],
    ["the letter's sign-off", (s) => (s.reward.sign = 7), ["letter"], (c) => expect(c.reward).toEqual({ kind: "letter", paragraphs: ["Dear Mia.", "Love."], sign: "" })],
    ["one paragraph of the letter", (s) => (s.reward.paragraphs[0] = ""), ["letter"], (c) => expect(c.reward).toEqual({ kind: "letter", paragraphs: ["Love."], sign: "Sam" })],
    ["a setting from a later version", (s) => (s.sparkle = true), ["extra"], (c) => expect(c.recipient.name).toBe("Mia")],
  ];
  for (const [what, mutate, parts, check] of cases) {
    test(what, () => {
      const { spec, lost } = salvageCardSpec(broken(mutate), CARD);
      expect(lost).toEqual(parts);
      expect(CardSpec.safeParse(spec).success).toBe(true);
      check(spec);
      if (!parts.includes("name")) expect(spec.recipient.name).toBe("Mia");
      if (!parts.includes("message")) expect(spec.message.body).toBe("Happy day, Mia!");
    });
  }

  test("two broken parts are named once each, in the order the card is read", () => {
    const { lost } = salvageCardSpec(broken((s) => ((s.lock.password = { match: "exact" }), (s.recipient.name = null), (s.message.from = 1))), CARD);
    expect(lost).toEqual(["name", "message", "password"]);
  });
});

describe("the password", () => {
  test("a readable hash is kept as it is", () => {
    const { spec, lost } = salvageCardSpec(broken((s) => (s.message.body = 5)), CARD);
    expect(lost).toEqual(["message"]);
    expect(spec.lock.password).toEqual(good().lock.password);
  });

  test("one that cannot be read is lost, and never turns into a card that opens with no password without being said", () => {
    for (const bad of [{ match: "exact", hint: "x", hash: -4 }, { match: "exact", hint: "x", hash: "1" }, "secret", 12, [], { match: "weird", hint: "x", hash: 1 }]) {
      const { spec, lost } = salvageCardSpec(broken((s) => (s.lock.password = bad)), CARD);
      expect(lost).toContain("password");
      expect(spec.lock.password).toBeNull();
    }
  });

  test("a card with no password is not told that its password is lost", () => {
    expect(salvageCardSpec(broken((s) => ((s.lock.password = null), (s.occasion = 3))), CARD).lost).toEqual(["look"]);
  });
});

describe("photos", () => {
  const collage = (...src: string[]) => ({ kind: "collage", items: src.map((s) => ({ src: s, alt: "" })) });

  test("only this card's own photos are kept, in their order", () => {
    const [a, b] = [photo(), photo()];
    const { spec, lost } = salvageCardSpec(broken((s) => (s.reward = collage(a, photo(OTHER), b, "https://example.test/x.png", "data:image/png;base64,AAAA", a))), CARD);
    expect(lost).toEqual(["photos"]);
    expect(spec.reward).toEqual({ kind: "collage", items: [{ src: a, alt: "" }, { src: b, alt: "" }] });
  });

  test("a card that was fine keeps all its photos", () => {
    const [a, b] = [photo(), photo()];
    expect(salvageCardSpec(broken((s) => (s.reward = collage(a, b))), CARD).lost).toEqual([]);
  });

  test("with no photo left, the reward starts again as a letter", () => {
    const { spec, lost } = salvageCardSpec(broken((s) => (s.reward = collage(photo(OTHER)))), CARD);
    expect(lost).toEqual(["photos"]);
    expect(spec.reward.kind).toBe("letter");
  });

  test("photos are not matched to a card when the caller names none, but the path rule still holds", () => {
    const { spec } = salvageCardSpec(broken((s) => (s.reward = collage(photo(OTHER), "/etc/passwd"))));
    expect(spec.reward).toEqual({ kind: "collage", items: [{ src: expect.stringContaining(OTHER), alt: "" }] });
  });

  test("a reward of no known kind is lost as the reward", () => {
    expect(salvageCardSpec(broken((s) => (s.reward = { kind: "video" })), CARD).lost).toEqual(["reward"]);
  });
});

describe("a card that cannot be read at all", () => {
  const deep = () => {
    let o: unknown = "x";
    for (let i = 0; i < 100_000; i++) o = [o];
    return o;
  };
  const inputs: [string, unknown][] = [
    ["null", null],
    ["undefined", undefined],
    ["a string", "{}"],
    ["a number", 7],
    ["a list", [good()]],
    ["an empty object", {}],
    ["a card of a later version", { ...good(), v: 2 }],
    ["a card with no version", (({ v: _v, ...rest }) => rest)(good())],
    ["a function", () => 1],
  ];
  for (const [what, input] of inputs) {
    test(what, () => {
      const { spec, lost } = salvageCardSpec(input, CARD);
      expect(lost).toEqual(["card"]);
      expect(CardSpec.safeParse(spec).success).toBe(true);
    });
  }

  test("a very deep object loses every part, and does not fail", () => {
    const { spec, lost } = salvageCardSpec({ v: 1, recipient: deep(), message: deep(), lock: deep(), reward: deep() }, CARD);
    expect(lost).toEqual(["look", "name", "age", "message", "password", "opensOn", "reward"]);
    expect(CardSpec.safeParse(spec).success).toBe(true);
  });

  test("an object that throws when it is read", () => {
    const trap = new Proxy({}, { get: () => { throw new Error("boom"); }, ownKeys: () => { throw new Error("boom"); } });
    expect(salvageCardSpec(trap, CARD).lost).toEqual(["card"]);
    expect(salvageCardSpec({ ...good(), recipient: trap }, CARD).spec.recipient.name).toBe("");
  });

  test("for any JSON at all it gives a card that passes the schema, and names what it lost", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        const { spec, lost } = salvageCardSpec(value, CARD);
        expect(CardSpec.safeParse(spec).success).toBe(true);
        expect(new Set(lost).size).toBe(lost.length);
      }),
      { numRuns: 300 },
    );
  });

  test("for a good card with any one value swapped for any JSON, a card that passes comes back, and what was not touched stays", () => {
    const paths = [["recipient", "name"], ["recipient", "age"], ["message", "body"], ["message", "from"], ["lock", "password"], ["lock", "opensOn"], ["reward", "paragraphs"], ["occasion"], ["reward"]];
    fc.assert(
      fc.property(fc.jsonValue(), fc.constantFrom(...paths), (value, path) => {
        const s = good();
        const parent = path.slice(0, -1).reduce((o, k) => o[k], s);
        parent[path[path.length - 1]!] = value;
        const { spec } = salvageCardSpec(s, CARD);
        expect(CardSpec.safeParse(spec).success).toBe(true);
        if (path[0] !== "recipient") expect(spec.recipient.name).toBe("Mia");
        if (path[0] !== "message") expect(spec.message.from).toBe("Sam");
      }),
      { numRuns: 300 },
    );
  });
});

describe("the words", () => {
  test("every field of the table names a part that has words, and none of them shows a field name or a code", () => {
    for (const part of Object.values(PART_OF_FIELD)) expect(DAMAGED_WORDS[part]).toBeString();
    for (const words of Object.values(DAMAGED_WORDS)) expect(words).not.toMatch(/[A-Z_]|\.|invalid|zod|json|undefined/);
  });

  test("a list reads as plain English", () => {
    expect(damagedWords(["name"])).toBe("the name");
    expect(damagedWords(["name", "message"])).toBe("the name and the message");
    expect(damagedWords(["name", "message", "password"])).toBe("the name, the message and the password");
    expect(damagedWords([])).toBe("");
  });
});
