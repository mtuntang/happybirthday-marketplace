/**
 * The header name an environment variable holds, trimmed and lower-cased. Unset or blank gives `null`.
 * Anything that is not one plain header name throws. When that happens depends on the caller:
 * `TRUSTED_IP_HEADER` is read when `lib/auth.ts` loads, so a typo stops the server early, but
 * `COUNTRY_HEADER` is read on every request, so a typo makes `/`, `/design` and checkout answer 500
 * on the first visit. Check the home page after setting it.
 */
export function headerNameFromEnv(env: Record<string, string | undefined>, variable: string): string | null {
  const name = env[variable]?.trim().toLowerCase();
  if (!name) return null;
  if (!/^[a-z0-9-]+$/.test(name)) {
    throw new Error(`${variable} must be one header name (letters, digits and hyphens), got ${JSON.stringify(env[variable])}`);
  }
  return name;
}
