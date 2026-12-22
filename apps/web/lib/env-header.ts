/**
 * The header name an environment variable holds, trimmed and lower-cased. Unset or blank gives `null`.
 * Anything that is not one plain header name throws, so a typo fails at startup and not as a quiet
 * "no header" in production. Shared by `TRUSTED_IP_HEADER` (client-ip.ts) and `COUNTRY_HEADER` (country.ts).
 */
export function headerNameFromEnv(env: Record<string, string | undefined>, variable: string): string | null {
  const name = env[variable]?.trim().toLowerCase();
  if (!name) return null;
  if (!/^[a-z0-9-]+$/.test(name)) {
    throw new Error(`${variable} must be one header name such as "cf-connecting-ip", got ${JSON.stringify(env[variable])}`);
  }
  return name;
}
