// Which country a visitor is in, for the price (`priceFor` in @hbm/spec).
//
// The host looks the visitor's IP up and puts the country in a request header. Which header depends on the
// host (the README lists them), so `COUNTRY_HEADER` names it, the way `TRUSTED_IP_HEADER` names the IP header.
// Unset means no country is known, so everyone pays the USD price.
import { headerNameFromEnv } from "./env-header";

/**
 * The visitor's country as two upper-case letters, or `null` when it is not known. That covers an unset
 * `COUNTRY_HEADER`, a missing header and a value that is not two letters. Cloudflare's `T1` (Tor) is not
 * two letters, and its `XX` (unknown) is turned away here, so neither can be mistaken for a country.
 */
export function countryFromHeaders(headers: Pick<Headers, "get">, env: Record<string, string | undefined>): string | null {
  const name = headerNameFromEnv(env, "COUNTRY_HEADER");
  const value = name ? headers.get(name)?.trim().toUpperCase() : undefined;
  return value && /^[A-Z]{2}$/.test(value) && value !== "XX" ? value : null;
}
