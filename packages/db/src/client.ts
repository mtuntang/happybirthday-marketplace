import { Prisma, PrismaClient } from "@prisma/client";

export type { PrismaClient };

/** Every repository function takes one of these, so a caller can pass a transaction. */
export type Db = PrismaClient | Prisma.TransactionClient;

export const createDb = (url?: string): PrismaClient =>
  new PrismaClient(url ? { datasourceUrl: url } : undefined);
