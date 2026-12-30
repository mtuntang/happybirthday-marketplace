import { starterLetterFor, type OccasionId } from "@hbm/spec";

// The builder's state: one CardSpec, changed by a reducer. Everything here is pure, so it
// runs under `bun test`. The React components in this folder only dispatch actions.
import { CATALOG, CardSpec, assetPolicy, ageLabelFor, fontSupports, toNfc, wordingsFor, type PackEntry, type PackId, type PackKind, type PasswordHash } from "@hbm/spec";

/** `localStorage` key. The `v1` is the draft format, so a later format can ignore old drafts. */
export const DRAFT_KEY = "hbm:draft:v1";

export const KINDS = Object.keys(CATALOG) as PackKind[];

export type LetterReward = Extract<CardSpec["reward"], { kind: "letter" }>;
export type CollageReward = Extract<CardSpec["reward"], { kind: "collage" }>;

/**
 * A CardSpec the builder is still editing. A collage draft may have no photos yet, which the schema
 * refuses, so `validate` keeps it out of the preview and the save until the first photo is in.
 */
export type Draft = Omit<CardSpec, "reward"> & { reward: LetterReward | CollageReward };

/** The one starter text every occasion had before each got its own. A draft saved then still holds it, and it counts as untouched. */
const OLD_STARTER = "Happy day! I hope it is full of cake, friends and good surprises.";
const STARTERS = new Set([OLD_STARTER, ...CATALOG.occasion.map((o) => starterLetterFor(o.id))]);

/** The letter a new card of the occasion starts with. */
export const defaultLetter = (occasion: OccasionId = defaultPicks().occasion): LetterReward => ({
  kind: "letter",
  paragraphs: [starterLetterFor(occasion)],
  sign: "with love ♥",
});

/** True while the buyer has not written their own letter: it is still one of the starter texts. */
export const isStarterLetter = (reward: Draft["reward"]): reward is LetterReward => reward.kind === "letter" && reward.paragraphs.length === 1 && STARTERS.has(reward.paragraphs[0]!.trim());

/** The letter for `occasion`: a starter text becomes that occasion's, the buyer's own words stay. */
export const letterFor = (letter: LetterReward, occasion: OccasionId): LetterReward => (isStarterLetter(letter) ? { ...letter, paragraphs: [starterLetterFor(occasion)] } : letter);

export const emptyCollage = (): CollageReward => ({ kind: "collage", items: [] });

export type Picks = { [K in PackKind]: PackId<K> };

/** The packs a buyer can choose. Retired packs still render old cards but leave the builder. */
export const activePacks = (kind: PackKind): readonly PackEntry[] => CATALOG[kind].filter((p) => p.status === "active");

export function isActive<K extends PackKind>(kind: K, id: unknown): id is PackId<K> {
  return activePacks(kind).some((p) => p.id === id);
}

export function defaultPicks(): Picks {
  const first = (kind: PackKind) => {
    const pack = activePacks(kind)[0];
    if (!pack) throw new Error(`catalog has no active ${kind} pack`);
    return pack.id;
  };
  return { occasion: first("occasion"), scenery: first("scenery"), character: first("character") } as Picks;
}

/** Picks named in a URL query (`?occasion=...`). Unknown or retired ids are dropped. */
export function picksFromQuery(params: URLSearchParams): Partial<Picks> {
  const picks: Partial<Picks> = {};
  for (const kind of KINDS) {
    const id = params.get(kind);
    if (isActive(kind, id)) (picks as Record<PackKind, string>)[kind] = id;
  }
  return picks;
}

/** Apply picks (from the landing page's link) on top of a draft. */
export function applyPicks(draft: Draft, picks: Partial<Picks>): Draft {
  return KINDS.reduce((d, kind) => {
    const id = picks[kind];
    return id ? draftReducer(d, { type: "pick", kind, id }) : d;
  }, draft);
}

/** The recipient's name and the wish, as the landing page's inputs and its `/design` link carry them. */
export type Words = { name: string; message: string };

/** Apply text on top of a draft through the reducer's own actions. A field left out stays as it was. */
export function applyText(draft: Draft, text: Partial<Words>): Draft {
  const named = text.name === undefined ? draft : draftReducer(draft, { type: "name", name: text.name });
  return text.message === undefined ? named : draftReducer(named, { type: "message", field: "body", text: text.message });
}

/**
 * The landing page's card: the picks plus typed text, checked by `validate` like the builder's. A field that
 * fails is left blank in `draft`, so the preview always gets a valid card, and its message is in `errors`.
 */
export function textDraft(picks: Picks, text: Words): { draft: Draft; errors: FieldErrors } {
  const checked = validate(applyText(defaultDraft(picks), text));
  if (checked.ok) return { draft: checked.draft, errors: {} };
  const { errors } = checked;
  return { draft: applyText(defaultDraft(picks), { name: errors["recipient.name"] ? "" : text.name, message: errors["message.body"] ? "" : text.message }), errors };
}

/** The text in a URL query (`?name=...&message=...`). It is untrusted like any typing: a field that fails validation is dropped. */
export function textFromQuery(params: URLSearchParams): Partial<Words> {
  const asked = { name: params.get("name") ?? "", message: params.get("message") ?? "" };
  const { errors } = textDraft(defaultPicks(), asked);
  return { ...(asked.name && !errors["recipient.name"] && { name: asked.name }), ...(asked.message && !errors["message.body"] && { message: asked.message }) };
}

export function defaultDraft(picks: Picks = defaultPicks()): Draft {
  return {
    v: 1,
    ...picks,
    recipient: { name: "", age: null },
    message: { body: "", from: "", line: "" },
    lock: { opensOn: null, password: null },
    reward: defaultLetter(picks.occasion),
  };
}

// ---------------------------------------------------------------- reducer

export type Action =
  /** `id` comes from the DOM or a URL, so the reducer checks it against the catalog. */
  | { type: "pick"; kind: PackKind; id: string }
  /** `id` comes from the DOM, so the reducer checks it against the occasion's wordings. */
  | { type: "wording"; id: string }
  | { type: "replace"; draft: Draft }
  | { type: "name"; name: string }
  | { type: "age"; age: number | null }
  | { type: "message"; field: "body" | "from" | "line"; text: string }
  | { type: "opensOn"; date: string | null }
  /** `hash` comes from `hashAnswer`. The plain answer never reaches the reducer. */
  | { type: "password"; hash: PasswordHash | null }
  | { type: "hint"; hint: string }
  | { type: "paragraph"; index: number; text: string }
  | { type: "addParagraph" }
  | { type: "removeParagraph"; index: number }
  | { type: "sign"; sign: string }
  /** Swap the whole reward. The builder keeps the one it swapped out, so switching back does not lose it. */
  | { type: "reward"; reward: Draft["reward"] }
  // Photos are named by `src`, not by position: an upload that finishes after a reorder still lands on the right item.
  | { type: "addPhoto"; src: string }
  | { type: "photoAlt"; src: string; alt: string }
  | { type: "photoWide"; src: string; wide: boolean }
  | { type: "movePhoto"; src: string; by: -1 | 1 }
  | { type: "removePhoto"; src: string };

export const MAX_PARAGRAPHS = 10;

type CollageItem = CollageReward["items"][number];

/** The collage's items after `change`. A letter has none, so an action for photos does nothing to it. */
const withItems = (draft: Draft, change: (items: CollageItem[]) => CollageItem[]): Draft => {
  if (draft.reward.kind !== "collage") return draft;
  const items = change(draft.reward.items);
  return items === draft.reward.items ? draft : { ...draft, reward: { ...draft.reward, items } };
};

const mapItem = (src: string, change: (item: CollageItem) => CollageItem) => (items: CollageItem[]) => items.map((item) => (item.src === src ? change(item) : item));

/** The same letter after `change`. A collage has no text, so an action for the letter does nothing to it. */
const withLetter = (draft: Draft, change: (letter: LetterReward) => LetterReward): Draft => (draft.reward.kind === "letter" ? { ...draft, reward: change(draft.reward) } : draft);

const validAge = (age: number | null) => CardSpec.shape.recipient.shape.age.safeParse(age).success;

/** An occasion change that leaves the age field or the wordings behind drops what nobody can see or fix: an invalid age, a wording the occasion lacks. */
function afterOccasionPick(draft: Draft): Draft {
  const { wording, ...rest } = draft;
  const kept = wording && wordingsFor(draft.occasion).some((w) => w.id === wording) ? draft : (rest as Draft);
  if (ageLabelFor(kept.occasion) !== null || validAge(kept.recipient.age)) return kept;
  return { ...kept, recipient: { ...kept.recipient, age: null } };
}

export function draftReducer(draft: Draft, action: Action): Draft {
  switch (action.type) {
    case "pick": {
      if (!isActive(action.kind, action.id)) return draft;
      const next = { ...draft, [action.kind]: action.id } as Draft;
      if (action.kind !== "occasion") return next;
      const kept = afterOccasionPick(next);
      return kept.reward.kind === "letter" ? { ...kept, reward: letterFor(kept.reward, kept.occasion) } : kept;
    }
    case "wording":
      return wordingsFor(draft.occasion).some((w) => w.id === action.id) ? ({ ...draft, wording: action.id } as Draft) : draft;
    case "replace":
      return action.draft;
    case "name":
      return { ...draft, recipient: { ...draft.recipient, name: action.name } };
    case "age":
      return { ...draft, recipient: { ...draft.recipient, age: action.age } };
    case "message":
      return { ...draft, message: { ...draft.message, [action.field]: action.text } };
    case "opensOn":
      return { ...draft, lock: { ...draft.lock, opensOn: action.date } };
    case "password": {
      // Keep the hint the buyer already typed when the answer changes.
      const hint = draft.lock.password?.hint ?? "";
      return { ...draft, lock: { ...draft.lock, password: action.hash && { ...action.hash, hint } } };
    }
    case "hint":
      return draft.lock.password ? { ...draft, lock: { ...draft.lock, password: { ...draft.lock.password, hint: action.hint } } } : draft;
    case "paragraph":
      return withLetter(draft, (r) => ({ ...r, paragraphs: r.paragraphs.map((p, i) => (i === action.index ? action.text : p)) }));
    case "addParagraph":
      return withLetter(draft, (r) => (r.paragraphs.length >= MAX_PARAGRAPHS ? r : { ...r, paragraphs: [...r.paragraphs, ""] }));
    case "removeParagraph":
      return withLetter(draft, (r) => (r.paragraphs.length <= 1 ? r : { ...r, paragraphs: r.paragraphs.filter((_, i) => i !== action.index) }));
    case "sign":
      return withLetter(draft, (r) => ({ ...r, sign: action.sign }));
    case "reward":
      return { ...draft, reward: action.reward };
    case "addPhoto":
      // The same photo twice would be one bucket object with two owners, and deleting one would break the other.
      return withItems(draft, (items) => (items.length >= assetPolicy.maxItemsPerCard || items.some((i) => i.src === action.src) ? items : [...items, { src: action.src, alt: "" }]));
    case "photoAlt":
      return withItems(draft, mapItem(action.src, (item) => ({ ...item, alt: action.alt })));
    case "photoWide":
      return withItems(
        draft,
        mapItem(action.src, ({ wide: _, ...item }) => (action.wide ? { ...item, wide: true } : item)),
      );
    case "movePhoto":
      return withItems(draft, (items) => {
        const from = items.findIndex((i) => i.src === action.src);
        const to = from + action.by;
        if (from < 0 || to < 0 || to >= items.length) return items;
        const moved = [...items];
        [moved[from], moved[to]] = [moved[to] as CollageItem, moved[from] as CollageItem];
        return moved;
      });
    case "removePhoto":
      return withItems(draft, (items) => items.filter((i) => i.src !== action.src));
  }
}

// ---------------------------------------------------------------- validation

/** Field errors keyed by spec path, e.g. `recipient.name` or `reward.paragraphs.2`. */
export type FieldErrors = Record<string, string>;

export type Validation = { ok: true; draft: Draft } | { ok: false; errors: FieldErrors };

/** Characters of `name` the pixel font cannot draw, once each, in order. Checked composed, so "e" + a combining accent is one "é". */
export function unsupportedChars(name: string): string[] {
  return [...new Set([...toNfc(name)].filter((ch) => !fontSupports(ch)))];
}

function describeIssue(issue: { code: string; message: string; origin?: string; minimum?: unknown; maximum?: unknown }): string {
  if (issue.code === "too_big") return issue.origin === "array" ? `At most ${issue.maximum} items` : issue.origin === "string" ? `At most ${issue.maximum} characters` : `At most ${issue.maximum}`;
  if (issue.code === "too_small") return issue.origin === "string" && issue.minimum === 1 ? "Required" : `At least ${issue.minimum}`;
  if (issue.code === "invalid_type") return "Enter a valid value";
  return issue.message.charAt(0).toUpperCase() + issue.message.slice(1);
}

/** Check a draft with the same schema the server will use. Only a valid draft may reach the preview. */
export function validate(draft: Draft): Validation {
  const parsed = CardSpec.safeParse(draft);
  if (parsed.success) return { ok: true, draft: parsed.data as Draft };
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.map(String).join(".");
    errors[key] ??= describeIssue(issue);
  }
  // The schema's own wording for a glyph the font lacks does not say which one; here the buyer sees it.
  for (const [key, text] of [["recipient.name", draft.recipient.name], ["message.line", draft.message.line]] as const) {
    const bad = unsupportedChars(text);
    if (bad.length) errors[key] = `The pixel font cannot draw ${bad.map((c) => `"${c}"`).join(", ")}`;
  }
  return { ok: false, errors };
}

// ---------------------------------------------------------------- storage

/** `localStorage` is untrusted input. A missing, corrupt, outdated or unsupported draft gives the default. */
export function loadDraft(raw: string | null, fallback: () => Draft = defaultDraft): Draft {
  if (raw === null) return fallback();
  try {
    const spec = CardSpec.parse(JSON.parse(raw));
    // Photos live on the server, in a card that has an id. A browser draft has none, so it cannot hold a collage.
    if (spec.reward.kind !== "letter") return fallback();
    if (!KINDS.every((kind) => isActive(kind, spec[kind]))) return fallback();
    return spec as Draft;
  } catch {
    return fallback();
  }
}

export const serializeDraft = (draft: Draft): string => JSON.stringify(draft);

// ---------------------------------------------------------------- preview

export type PreviewMode = "lock" | "party";

/** Party skips the lock screen by sending the same card with no password, so the buyer need not type it. */
export function previewSpec(spec: CardSpec, mode: PreviewMode): CardSpec {
  return mode === "party" ? { ...spec, lock: { ...spec.lock, password: null } } : spec;
}
