import type { Db } from "./client";

export type Limit = { max: number; seconds: number };
export type Turn = { ok: true } | { ok: false; retryAfterSeconds: number };

/**
 * Count one use of `key` and say whether it is within `limit`. The window is fixed: it opens at the first use and the
 * count starts again after `seconds`. One statement in the database, so every server shares the count and two requests
 * at once cannot both take the last turn.
 */
export async function takeTurn(db: Db, key: string, limit: Limit, now: Date = new Date()): Promise<Turn> {
  const at = BigInt(now.getTime());
  const over = at - BigInt(limit.seconds * 1000); // a window that opened at or before this has ended
  const [row] = await db.$queryRaw<{ count: number; windowStart: bigint }[]>`
    INSERT INTO "Throttle" AS t ("key", "windowStart", "count") VALUES (${key}, ${at}, 1)
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN t."windowStart" <= ${over} THEN 1 ELSE LEAST(t."count", 1000000) + 1 END,
      "windowStart" = CASE WHEN t."windowStart" <= ${over} THEN ${at} ELSE t."windowStart" END
    RETURNING "count", "windowStart"`;
  if (!row) throw new Error("the throttle returned no row");
  if (row.count <= limit.max) return { ok: true };
  return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((Number(row.windowStart) + limit.seconds * 1000 - now.getTime()) / 1000)) };
}
