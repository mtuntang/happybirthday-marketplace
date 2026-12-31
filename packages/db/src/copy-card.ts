import type { CardSpec } from "@hbm/spec";
import type { Prisma } from "@prisma/client";
import { fitsAllowance } from "./assets";
import type { PrismaClient } from "./client";
import { generateSlug } from "./slug";

/**
 * Add a draft that is a copy of another card, with its files already in the bucket under `id`. The card is made in one statement,
 * so it appears in My Cards whole or not at all. Its `kb` count against the account's allowance exactly as uploads do
 * (`reserveUpload`), under the same lock on the user, so two copies at the same moment cannot both take the last room.
 * `quota`: it does not fit, and nothing was made. A copy with no files takes no room, so it is never refused.
 */
export async function createCopiedCard(db: PrismaClient, input: { id: string; ownerId: string; spec: CardSpec; kb: number }): Promise<{ ok: true; slug: string } | { ok: false; reason: "quota" }> {
  const { id, ownerId, spec, kb } = input;
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${ownerId} FOR NO KEY UPDATE`;
    if (kb > 0 && !(await fitsAllowance(tx, ownerId, kb))) return { ok: false, reason: "quota" } as const;
    const slug = generateSlug();
    await tx.card.create({ data: { id, slug, ownerId, spec: spec as unknown as Prisma.InputJsonValue, specVersion: spec.v, uploadedKb: kb } });
    return { ok: true, slug } as const;
  });
}
