/**
 * `next` comes from the URL, so it is untrusted. Only a path on this site is allowed: it must start
 * with one `/`, not `//` or `/\` (both mean another host), and carry no control characters.
 */
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(next)) return fallback;
  return next;
}
