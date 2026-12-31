import { CATALOG, starterLetterFor } from "./catalog";
import { assetPolicy, cardPrefix, isCardId, parseAssetPath } from "./assets";
import { CardSpec } from "./schema";

/**
 * The parts of a card a buyer can be told about, in the words they read. Never a field name, a fault code or a stored value.
 * `card` is the whole card: nothing in it could be read.
 */
export const DAMAGED_WORDS = {
  card: "the whole card",
  look: "the look (occasion, place or pet)",
  name: "the name",
  age: "the age",
  message: "the message",
  password: "the password",
  opensOn: "the countdown date",
  letter: "the letter",
  photos: "a photo or clip",
  reward: "the reward",
  extra: "some settings this version does not know",
} as const;

export type DamagedPart = keyof typeof DAMAGED_WORDS;

/** The one table from a field of the stored card to the part a buyer reads about. */
export const PART_OF_FIELD = {
  v: "card",
  occasion: "look",
  scenery: "look",
  character: "look",
  wording: "look",
  "recipient.name": "name",
  "recipient.age": "age",
  "message.body": "message",
  "message.from": "message",
  "message.line": "message",
  "lock.opensOn": "opensOn",
  "lock.password": "password",
  "reward.letter": "letter",
  "reward.photos": "photos",
  reward: "reward",
} as const satisfies Record<string, DamagedPart>;

type Field = keyof typeof PART_OF_FIELD;

/** The words for a list of parts: `the name, the message and the password`. */
export function damagedWords(parts: readonly DamagedPart[]): string {
  const words = parts.map((part) => DAMAGED_WORDS[part]);
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

const first = <K extends keyof typeof CATALOG>(kind: K): (typeof CATALOG)[K][number]["id"] => {
  const pack = CATALOG[kind].find((p) => p.status === "active") ?? CATALOG[kind][0];
  if (!pack) throw new Error(`catalog has no ${kind} pack`);
  return pack.id;
};

const startLetter = (occasion: CardSpec["occasion"]): CardSpec["reward"] => ({ kind: "letter", paragraphs: [starterLetterFor(occasion)], sign: "with love ♥" });

/** The card a buyer starts from, which is what the builder shows for a new card. A test holds it equal to the builder's own. */
const emptyCard = (): CardSpec => ({
  v: 1,
  occasion: first("occasion"),
  scenery: first("scenery"),
  character: first("character"),
  recipient: { name: "", age: null },
  message: { body: "", from: "", line: "" },
  lock: { opensOn: null, password: null },
  reward: startLetter(first("occasion")),
});

export type Salvaged = {
  /** Every part that could be read, and the start value for each part that could not. It always passes `CardSpec`. */
  spec: CardSpec;
  /** What could not be read, once each, in the order a buyer reads the card. */
  lost: DamagedPart[];
};

/** The order a buyer reads a card in. */
const ORDER = Object.keys(DAMAGED_WORDS) as DamagedPart[];

const record = (x: unknown): Record<string, unknown> | null => (typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null);

/** Whether `obj` holds a key outside `known`. */
const hasOther = (obj: Record<string, unknown>, known: readonly string[]) => Object.keys(obj).some((key) => !known.includes(key));

const S = CardSpec.shape;
const LETTER = S.reward.options[0];
const COLLAGE = S.reward.options[1];

/**
 * Read what can still be read of a stored card. Pure, and it never throws, whatever it is given: null, a string, an array,
 * a very deep object, a card of a version this one does not know. A card with an unknown version is lost as a whole,
 * because its fields may mean something else. `cardId`, when given, keeps only photos that belong to that card.
 * A password that cannot be read is lost: it is never replaced by "no password" here, so the caller must ask the buyer.
 */
export function salvageCardSpec(raw: unknown, cardId?: string): Salvaged {
  try {
    return salvage(raw, cardId);
  } catch {
    return { spec: emptyCard(), lost: ["card"] };
  }
}

function salvage(raw: unknown, cardId: string | undefined): Salvaged {
  const card = record(raw);
  const whole: Salvaged = { spec: emptyCard(), lost: ["card"] };
  if (!card || card.v !== 1) return whole;

  const lost = new Set<DamagedPart>();
  const lose = (field: Field) => void lost.add(PART_OF_FIELD[field]);
  const out = emptyCard();

  // The look: each pick alone, because one retired or mistyped id does not lose the other two.
  for (const kind of ["occasion", "scenery", "character"] as const) {
    const read = S[kind].safeParse(card[kind]);
    if (read.success) (out as Record<string, unknown>)[kind] = read.data;
    else lose(kind);
  }
  if (card.wording !== undefined) {
    const read = S.wording.safeParse(card.wording);
    if (read.success) out.wording = read.data;
    else lose("wording");
  }

  const recipient = record(card.recipient);
  if (recipient) {
    const name = S.recipient.shape.name.safeParse(recipient.name);
    const age = S.recipient.shape.age.safeParse(recipient.age);
    if (name.success) out.recipient.name = name.data;
    else lose("recipient.name");
    if (age.success) out.recipient.age = age.data;
    else lose("recipient.age");
    if (hasOther(recipient, ["name", "age"])) lost.add("extra");
  } else {
    lose("recipient.name");
    lose("recipient.age");
  }

  const message = record(card.message);
  for (const field of ["body", "from", "line"] as const) {
    const read = message ? S.message.shape[field].safeParse(message[field]) : null;
    if (read?.success) out.message[field] = read.data;
    else lose(`message.${field}`);
  }
  if (message && hasOther(message, ["body", "from", "line"])) lost.add("extra");

  const lock = record(card.lock);
  if (lock) {
    const opensOn = S.lock.shape.opensOn.safeParse(lock.opensOn);
    const password = S.lock.shape.password.safeParse(lock.password);
    if (opensOn.success) out.lock.opensOn = opensOn.data;
    else lose("lock.opensOn");
    if (password.success) out.lock.password = password.data;
    else lose("lock.password");
    if (hasOther(lock, ["opensOn", "password"])) lost.add("extra");
  } else {
    lose("lock.opensOn");
    lose("lock.password");
  }

  const reward = readReward(card.reward, cardId);
  out.reward = reward.kept ?? startLetter(out.occasion);
  for (const field of reward.lost) lose(field);

  if (hasOther(card, ["v", "occasion", "scenery", "character", "wording", "recipient", "message", "lock", "reward"])) lost.add("extra");

  const checked = CardSpec.safeParse(out);
  if (!checked.success) return whole;
  return { spec: checked.data, lost: ORDER.filter((part) => lost.has(part)) };
}

type Reward = { kept: CardSpec["reward"] | null; lost: Field[] };

function readReward(raw: unknown, cardId: string | undefined): Reward {
  const reward = record(raw);
  const whole = S.reward.safeParse(raw);
  if (whole.success && (!cardId || whole.data.kind === "letter" || whole.data.items.every((item) => ownPhoto(item.src, cardId)))) return { kept: whole.data, lost: [] };
  if (!reward) return { kept: null, lost: ["reward"] };

  if (reward.kind === "letter") {
    const paragraphs = Array.isArray(reward.paragraphs) ? reward.paragraphs.slice(0, 200).flatMap((p) => LETTER.shape.paragraphs.element.safeParse(p).data ?? []).slice(0, 10) : [];
    const sign = LETTER.shape.sign.safeParse(reward.sign);
    const everything = Array.isArray(reward.paragraphs) && paragraphs.length === reward.paragraphs.length && sign.success;
    if (!paragraphs.length) return { kept: null, lost: ["reward.letter"] };
    return { kept: { kind: "letter", paragraphs, sign: sign.success ? sign.data : "" }, lost: everything && !hasOther(reward, ["kind", "paragraphs", "sign"]) ? [] : ["reward.letter"] };
  }

  if (reward.kind === "collage") {
    const items = Array.isArray(reward.items) ? reward.items.slice(0, 200) : [];
    const seen = new Set<string>();
    const kept = items.flatMap((item) => {
      const read = COLLAGE.shape.items.element.safeParse(item);
      if (!read.success || (cardId && !ownPhoto(read.data.src, cardId)) || seen.has(read.data.src)) return [];
      seen.add(read.data.src);
      return [read.data];
    }).slice(0, assetPolicy.maxItemsPerCard);
    if (!kept.length) return { kept: null, lost: ["reward.photos"] };
    const complete = Array.isArray(reward.items) && kept.length === reward.items.length && !hasOther(reward, ["kind", "items"]);
    return { kept: { kind: "collage", items: kept }, lost: complete ? [] : ["reward.photos"] };
  }
  return { kept: null, lost: ["reward"] };
}

/** A photo path that points into this card's own folder, and nowhere else. */
function ownPhoto(src: string, cardId: string): boolean {
  const key = parseAssetPath(src);
  return key !== null && isCardId(cardId) && key.startsWith(cardPrefix(cardId));
}
