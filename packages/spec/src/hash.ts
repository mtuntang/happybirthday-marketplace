// The lock's password check, shared by the engine contract and the builder.
// The engine (apps/web/public/play/js/lock.js) carries its own copy of FNV-1a;
// the real-hash tests pin both to the same values.

export type Match = "exact" | "forgiving";

/** The longest answer the lock's key box takes (`maxlength` of `#keybox-input` in play/index.html). The builder must not accept a longer one. */
export const MAX_ANSWER_LENGTH = 40;

/** The hash part of `lock.password`. The builder adds `hint`. */
export type PasswordHash =
  | { match: "exact"; hash: number }
  | { match: "forgiving"; hash: number; length: number };

/** FNV-1a over the UTF-8 bytes, as an unsigned 32-bit integer. */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  return h;
}

/** What `forgiving` hashes: letters only, upper-cased. */
export const lettersOnly = (text: string): string => text.toUpperCase().replace(/[^A-Z]/g, "");

/**
 * Turn a plain-text answer into the hash the engine checks. `exact` hashes the
 * trimmed, upper-cased answer. `forgiving` hashes its letters only and records
 * how many there are, because the engine tries every window of that length.
 */
export function hashAnswer(answer: string, match: Match): PasswordHash {
  if (match === "exact") {
    const normalized = answer.trim().toUpperCase();
    if (!normalized) throw new Error("password answer is empty");
    return { match, hash: fnv1a(normalized) };
  }
  const letters = lettersOnly(answer);
  if (!letters) throw new Error("a forgiving password needs at least one letter A-Z");
  return { match, hash: fnv1a(letters), length: letters.length };
}
