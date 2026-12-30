// How often one account, or one visitor, may do the things that cost us something. The counts live in the database (`takeTurn`).
import { takeTurn, type Db, type Limit } from "@hbm/db";
import { createHmac } from "node:crypto";
import type { ApiFailure } from "./api";
import { ipAddressOptions } from "./client-ip";

const HOUR = 3600;

export const LIMITS = {
  card: { max: 30, seconds: HOUR },
  save: { max: 60, seconds: 60 }, // autosave waits 0.8 s after the last key, so typing stays well under this
  checkout: { max: 10, seconds: 600 },
  upload: { max: 120, seconds: HOUR },
  discard: { max: 120, seconds: HOUR },
  remove: { max: 30, seconds: HOUR }, // deleting a draft calls Stripe and the bucket
  copy: { max: 20, seconds: HOUR }, // a copy calls the bucket once for each file
  zip: { max: 10, seconds: HOUR },
  tally: { max: 60, seconds: HOUR }, // a visitor sends three for each card they open
} as const satisfies Record<string, Limit>;

/** Take one turn at `what` for `who`, or the failure to answer with. */
export async function limited(db: Db, what: keyof typeof LIMITS, who: string, now: Date = new Date()): Promise<Extract<ApiFailure, { kind: "rate_limited" }> | null> {
  const turn = await takeTurn(db, `${what}:${who}`, LIMITS[what], now);
  return turn.ok ? null : { kind: "rate_limited", retryAfterSeconds: turn.retryAfterSeconds };
}

/**
 * Who is asking, for the limits on people with no account: the visitor's IP from the header our proxy sets (`TRUSTED_IP_HEADER`), hashed so
 * that no address is stored. With no such header nobody can be told apart, so each card gets its own count instead of
 * one count for the whole site.
 */
export function downloader(headers: Headers, cardId: string, env: Record<string, string | undefined>): string {
  const [header] = ipAddressOptions(env).ipAddressHeaders;
  const ip = header && headers.get(header)?.trim();
  return ip ? createHmac("sha256", env.BETTER_AUTH_SECRET ?? "").update(ip).digest("hex").slice(0, 32) : `card-${cardId}`;
}
