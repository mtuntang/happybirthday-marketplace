import { z } from "zod";
import { parseAssetPath, type AssetKey } from "./assets";
import { packIds, wordingIds } from "./catalog";
import { fontSupports, fontWidth, toNfc, tooWideMessage } from "./font";
import { CARD_LIMITS } from "./limits";

/**
 * Free text a sender types or pastes. Postgres cannot store a NUL or half of an emoji (a paste or a cut-off at the length
 * limit can leave either), so they are dropped. The limits apply to what is left, which is what is stored.
 */
const text = (min: number, max: number) =>
  z
    .string()
    .transform((s) => s.replace(/\0|\p{Surrogate}/gu, ""))
    .pipe(z.string().min(min).max(max));

/** A real calendar day, `YYYY-MM-DD`. */
const localDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD")
  .refine((s) => {
    const [y, m, d] = s.split("-").map(Number);
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
  }, "not a real date");

const uint32 = z.number().int().min(0).max(0xffffffff);
const hint = text(1, CARD_LIMITS.hint);

const password = z.discriminatedUnion("match", [
  z.strictObject({ match: z.literal("exact"), hint, hash: uint32 }),
  z.strictObject({ match: z.literal("forgiving"), hint, hash: uint32, length: z.number().int().min(1).max(CARD_LIMITS.answer) }),
]);

/** Our own asset route, `/assets/<AssetKey>`. This one rule rules out `data:`, remote hosts, `javascript:` and path tricks. */
const assetSrc = z
  .string()
  .max(500)
  .refine((s) => parseAssetPath(s) !== null, "must be /assets/cards/<card uuid>/<uuid>.<jpg|png|gif|webp|mp4|webm|mov>");

const reward = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("letter"),
    paragraphs: z.array(text(1, CARD_LIMITS.paragraph)).min(1).max(CARD_LIMITS.paragraphs),
    sign: text(0, CARD_LIMITS.signOff),
  }),
  z.strictObject({
    kind: z.literal("collage"),
    items: z
      .array(
        z.strictObject({
          src: assetSrc,
          alt: text(0, CARD_LIMITS.photoText),
          wide: z.boolean().optional(),
        }),
      )
      .min(1)
      .max(CARD_LIMITS.items),
  }),
]);

export const CardSpec = z.strictObject({
  v: z.literal(1),
  occasion: z.enum(packIds("occasion")),
  scenery: z.enum(packIds("scenery")),
  character: z.enum(packIds("character")),
  /** How the occasion words the card, one of its catalog `wordings`. Missing means the occasion's first. Ignored by an occasion without wordings. */
  wording: z.enum(wordingIds).optional(),
  recipient: z.strictObject({
    name: z
      .string()
      .transform(toNfc)
      .refine((s) => fontWidth(s) <= CARD_LIMITS.nameWidth, { error: (issue) => tooWideMessage(String(issue.input), CARD_LIMITS.nameWidth) })
      .refine(fontSupports, "contains a character the pixel font cannot draw"),
    age: z.number().int().min(1).max(CARD_LIMITS.age).nullable(),
  }),
  message: z.strictObject({
    body: text(0, CARD_LIMITS.wish),
    from: text(0, CARD_LIMITS.from),
    /** What the pet says as the party starts. Optional: cards saved before it existed read as empty. */
    line: z
      .string()
      .transform(toNfc)
      .refine((s) => fontWidth(s) <= CARD_LIMITS.firstWordsWidth, { error: (issue) => tooWideMessage(String(issue.input), CARD_LIMITS.firstWordsWidth) })
      .refine(fontSupports, "contains a character the pixel font cannot draw")
      .default(""),
  }),
  lock: z.strictObject({ opensOn: localDate.nullable(), password: password.nullable() }),
  reward,
});

export type CardSpec = z.infer<typeof CardSpec>;

/** Parse untrusted JSON. Throws a `ZodError` that names the bad field. */
export const parseCardSpec = (input: unknown): CardSpec => CardSpec.parse(input);

/** The bucket keys a spec's collage items point at, in order. A letter has none. Items passed the schema, so every `src` parses. */
export function collageKeys(spec: CardSpec): AssetKey[] {
  if (spec.reward.kind !== "collage") return [];
  return spec.reward.items.flatMap((item) => parseAssetPath(item.src) ?? []);
}
