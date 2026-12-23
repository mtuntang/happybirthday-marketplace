import { Prisma, PrismaClient } from "@prisma/client";

export type { PrismaClient };

/** Every repository function takes one of these, so a caller can pass a transaction. */
export type Db = PrismaClient | Prisma.TransactionClient;

/** How long the app waits for one query, in seconds. */
export const QUERY_SECONDS = 5;

/**
 * `url` with a limit on each query, unless it names its own. Prisma gives up and drops the connection after it, so a
 * stuck database fails requests instead of holding them. It is Prisma's own setting, so it works behind a pooler too.
 */
export function withQueryTimeout(url: string): string {
  const u = new URL(url);
  if (!u.searchParams.has("socket_timeout")) u.searchParams.set("socket_timeout", String(QUERY_SECONDS));
  return u.toString();
}

export const createDb = (url?: string): PrismaClient =>
  new PrismaClient(url ? { datasourceUrl: url } : undefined);
