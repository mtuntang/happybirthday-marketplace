// The builder's state: one CardSpec, changed by a reducer. Everything here is pure, so it
// runs under `bun test`. The React components in this folder only dispatch actions.
import { CATALOG, CardSpec, fontSupports, type PackEntry, type PackId, type PackKind, type PasswordHash } from "@hbm/spec";

/** `localStorage` key. The `v1` is the draft format, so a later format can ignore old drafts. */
export const DRAFT_KEY = "hbm:draft:v1";

export const KINDS = Object.keys(CATALOG) as PackKind[];

type LetterReward = Extract<CardSpec["reward"], { kind: "letter" }>;

/**
 * What the builder can edit today: a CardSpec whose reward is a letter. Collage rewards need
 * uploads, so a stored draft with one is rejected rather than shown half-editable.
 */
export type Draft = Omit<CardSpec, "reward"> & { reward: LetterReward };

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

export function defaultDraft(picks: Picks = defaultPicks()): Draft {
  return {
    v: 1,
    ...picks,
    recipient: { name: "", age: null },
    message: { body: "", from: "" },
    lock: { opensOn: null, password: null },
    reward: {
      kind: "letter",
      paragraphs: ["Happy day! I hope it is full of cake, friends and good surprises."],
      sign: "with love ♥",
    },
  };
}

// ---------------------------------------------------------------- reducer

export type Action =
  /** `id` comes from the DOM or a URL, so the reducer checks it against the catalog. */
  | { type: "pick"; kind: PackKind; id: string }
  | { type: "replace"; draft: Draft }
  | { type: "name"; name: string }
  | { type: "age"; age: number | null }
  | { type: "message"; field: "body" | "from"; text: string }
  | { type: "opensOn"; date: string | null }
  /** `hash` comes from `hashAnswer`. The plain answer never reaches the reducer. */
  | { type: "password"; hash: PasswordHash | null }
  | { type: "hint"; hint: string }
  | { type: "paragraph"; index: number; text: string }
  | { type: "addParagraph" }
  | { type: "removeParagraph"; index: number }
  | { type: "sign"; sign: string };

export const MAX_PARAGRAPHS = 10;

export function draftReducer(draft: Draft, action: Action): Draft {
  const { reward } = draft;
  switch (action.type) {
    case "pick":
      return isActive(action.kind, action.id) ? ({ ...draft, [action.kind]: action.id } as Draft) : draft;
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
      return { ...draft, reward: { ...reward, paragraphs: reward.paragraphs.map((p, i) => (i === action.index ? action.text : p)) } };
    case "addParagraph":
      return reward.paragraphs.length >= MAX_PARAGRAPHS ? draft : { ...draft, reward: { ...reward, paragraphs: [...reward.paragraphs, ""] } };
    case "removeParagraph":
      return reward.paragraphs.length <= 1 ? draft : { ...draft, reward: { ...reward, paragraphs: reward.paragraphs.filter((_, i) => i !== action.index) } };
    case "sign":
      return { ...draft, reward: { ...reward, sign: action.sign } };
  }
}

// ---------------------------------------------------------------- validation

/** Field errors keyed by spec path, e.g. `recipient.name` or `reward.paragraphs.2`. */
export type FieldErrors = Record<string, string>;

export type Validation = { ok: true; draft: Draft } | { ok: false; errors: FieldErrors };

/** Characters of `name` the pixel font cannot draw, once each, in order. */
export function unsupportedChars(name: string): string[] {
  return [...new Set([...name].filter((ch) => !fontSupports(ch)))];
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
  const bad = unsupportedChars(draft.recipient.name);
  if (bad.length) errors["recipient.name"] = `The pixel font cannot draw ${bad.map((c) => `"${c}"`).join(", ")}`;
  return { ok: false, errors };
}

// ---------------------------------------------------------------- storage

/** `localStorage` is untrusted input. A missing, corrupt, outdated or unsupported draft gives the default. */
export function loadDraft(raw: string | null, fallback: () => Draft = defaultDraft): Draft {
  if (raw === null) return fallback();
  try {
    const spec = CardSpec.parse(JSON.parse(raw));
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
