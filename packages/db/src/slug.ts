const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export const SLUG_LENGTH = 22; // 62^22 > 2^128

/** The link to a paid card is its only secret: 128 random bits, base62, always 22 characters. */
export function generateSlug(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let slug = "";
  while (n > 0n) {
    slug = ALPHABET[Number(n % 62n)] + slug;
    n /= 62n;
  }
  return slug.padStart(SLUG_LENGTH, "0");
}
