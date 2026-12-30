/**
 * The packs a card can use, per kind. This is the one list: the schema's enums
 * derive from it, and a test checks it against the engine's pack files
 * (apps/web/public/play/js/packs/<dir>/<id>.js).
 *
 * `retired` packs leave the builder but keep rendering, so old links work.
 * Never delete an entry.
 */
export type PackStatus = "active" | "retired";
/** One way an occasion can be worded: the buyer picks it in the builder, the pack words the whole card to match. */
export interface Wording {
  id: string;
  name: string;
  hint: string;
}
export interface PackEntry {
  id: string;
  name: string;
  status: PackStatus;
  /** Occasions only: what the age field means, when "Age" would read oddly (an anniversary counts years together). `null`: the occasion has no age field. */
  ageLabel?: string | null;
  /** Occasions only: the wordings a buyer can choose between. The first is the default. */
  wordings?: readonly Wording[];
  /** Occasions only: the letter a new card starts with. Short and warm, for a partner, a friend or a parent, and it fits every wording of the occasion. */
  starterLetter?: string;
}

export const CATALOG = {
  occasion: [
    { id: "birthday", name: "Birthday", status: "active", starterLetter: "Happy birthday! I hope your day is full of cake, friends and good surprises." },
    { id: "christmas", name: "Christmas", status: "active", starterLetter: "Merry Christmas! I hope your days are warm, cosy and full of good things." },
    { id: "anniversary", name: "Anniversary", status: "active", ageLabel: "Years together (optional)", starterLetter: "Happy anniversary! Thank you for every good day so far, and here is to many more." },
    {
      id: "valentines",
      name: "Valentine's",
      status: "active",
      ageLabel: null,
      starterLetter: "I made this card just for you, because you make my days brighter. Wishing you a Valentine's Day full of hearts.",
      wordings: [
        { id: "happy", name: "Happy Valentine's Day", hint: "For a partner, a friend or family." },
        { id: "ask", name: "Be my Valentine", hint: "For a crush, or someone you're asking out." },
      ],
    },
  ],
  scenery: [
    { id: "meadow", name: "Meadow", status: "active" },
    { id: "snowy-night", name: "Snowy night", status: "active" },
    { id: "beach-sunset", name: "Beach sunset", status: "active" },
    { id: "city-rooftop", name: "City rooftop", status: "active" },
    { id: "moon", name: "The Moon", status: "active" },
  ],
  character: [
    { id: "pup", name: "Pup", status: "active" },
    { id: "cat", name: "Cat", status: "active" },
    { id: "bunny", name: "Bunny", status: "active" },
  ],
} as const satisfies Record<string, readonly PackEntry[]>;

export type PackKind = keyof typeof CATALOG;
export type PackId<K extends PackKind> = (typeof CATALOG)[K][number]["id"];
export type OccasionId = PackId<"occasion">;
export type SceneryId = PackId<"scenery">;
export type CharacterId = PackId<"character">;
export type WordingId = Extract<(typeof CATALOG.occasion)[number], { wordings: readonly unknown[] }>["wordings"][number]["id"];

/** Folder under `js/packs/` that holds each kind's files (and its key in `HB.packs`). */
export const PACK_DIRS = { occasion: "occasions", scenery: "sceneries", character: "characters" } as const satisfies Record<PackKind, string>;

const occasionEntry = (occasion: OccasionId): PackEntry | undefined => (CATALOG.occasion as readonly PackEntry[]).find((o) => o.id === occasion);

/** The builder's label for the age field, which the occasion may rename. `null`: the occasion has no age field. */
export const ageLabelFor = (occasion: OccasionId): string | null => {
  const label = occasionEntry(occasion)?.ageLabel;
  return label === undefined ? "Age (optional)" : label;
};

/** The wordings the occasion offers, the default first. Empty for an occasion with one wording only. */
export const wordingsFor = (occasion: OccasionId): readonly Wording[] => occasionEntry(occasion)?.wordings ?? [];

/** The letter a new card of the occasion starts with. */
export const starterLetterFor = (occasion: OccasionId): string => occasionEntry(occasion)?.starterLetter ?? "";

/** Every wording id of every occasion, shaped for `z.enum`. */
export const wordingIds = [...new Set(CATALOG.occasion.flatMap((o) => ("wordings" in o ? o.wordings.map((w) => w.id) : [])))] as unknown as [WordingId, ...WordingId[]];

/** Every id of a kind, shaped for `z.enum`. */
export const packIds = <K extends PackKind>(kind: K) => CATALOG[kind].map((p) => p.id) as unknown as [PackId<K>, ...PackId<K>[]];
