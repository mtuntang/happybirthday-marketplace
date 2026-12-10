// Which request header names the client's IP to Better Auth's rate limiter.
//
// Better Auth keys its limits (3 sign-ins per 10 s, for one) by client IP. Its default reads
// `X-Forwarded-For`, which a client can send itself, so anyone can start a fresh bucket per request.
// https://www.better-auth.com/docs/concepts/rate-limit#connecting-ip-address says to list only a header
// that your own proxy sets. We take that header from `TRUSTED_IP_HEADER`.
//
// Unset means `ipAddressHeaders: []`, which trusts no header. Clients then share one bucket per path:
// too strict behind a proxy, but never bypassable. Set it in production (see the README).

/** A single header name, lower-cased. `undefined` or blank gives `[]`, which trusts nothing. */
export function ipAddressOptions(env: Record<string, string | undefined>): { ipAddressHeaders: string[] } {
  const name = env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (!name) return { ipAddressHeaders: [] };
  if (!/^[a-z0-9-]+$/.test(name)) {
    throw new Error(`TRUSTED_IP_HEADER must be one header name such as "cf-connecting-ip", got ${JSON.stringify(env.TRUSTED_IP_HEADER)}`);
  }
  return { ipAddressHeaders: [name] };
}
