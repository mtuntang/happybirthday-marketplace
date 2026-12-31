import { CardSpec, collageKeys, editState, parseCardSpec, salvageCardSpec, type AssetKey, type DamagedPart, type EditState } from "@hbm/spec";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { Db } from "./client";
import { generateSlug } from "./slug";

const asJson = (spec: CardSpec) => spec as unknown as Prisma.InputJsonValue;

/** Parse the spec first, so an invalid spec never reaches the database. */
export async function createDraft(db: Db, ownerId: string, spec: unknown, viaCard = false): Promise<{ id: string; slug: string }> {
  const parsed = parseCardSpec(spec);
  const card = await db.card.create({
    data: { slug: generateSlug(), ownerId, spec: asJson(parsed), specVersion: parsed.v, viaCard },
    select: { id: true, slug: true },
  });
  return card;
}

export type SaveSpecResult = { ok: true } | { ok: false; reason: "not_found" | "not_owner" | "closed" | "photo_gone" };

/** One writer of a card's spec or photos at a time. A payment does not wait for it: an order only needs the card to exist. */
const lockCard = (tx: Prisma.TransactionClient, cardId: string) => tx.$queryRaw`SELECT "id" FROM "Card" WHERE "id" = ${cardId} FOR NO KEY UPDATE`;

/**
 * Drafts are always editable. A paid card is editable until its order's `editableUntil`. A spec that shows a photo
 * `discardAsset` has given up is `photo_gone`: the caller looked in the bucket before this, and the photo may have gone since.
 */
export async function saveSpec(
  db: PrismaClient,
  input: { cardId: string; ownerId: string; spec: unknown; now: Date },
): Promise<SaveSpecResult> {
  const parsed = parseCardSpec(input.spec);
  return db.$transaction(async (tx) => {
    await lockCard(tx, input.cardId);
    const card = await tx.card.findUnique({
      where: { id: input.cardId },
      select: { ownerId: true, discardedKeys: true, orders: { select: { status: true, editableUntil: true } } },
    });
    if (!card) return { ok: false, reason: "not_found" };
    if (card.ownerId !== input.ownerId) return { ok: false, reason: "not_owner" };
    if (editState(card.orders, input.now).kind === "closed") return { ok: false, reason: "closed" };
    if (collageKeys(parsed).some((key) => card.discardedKeys.includes(key))) return { ok: false, reason: "photo_gone" };
    await tx.card.update({
      where: { id: input.cardId },
      data: { spec: asJson(parsed), specVersion: parsed.v },
    });
    return { ok: true };
  });
}

/**
 * How many given-up photos a card remembers. It matters only while an upload URL or a save from before can still land, which is
 * minutes. At the hourly limit on deletes, the oldest of these is hours old. Later the bucket check refuses the photo.
 */
const REMEMBERED_KEYS = 500;

/**
 * Give up a photo of a card: true when the saved card does not show it, and then no later save can. The caller deletes
 * the object only after a true, so there is no moment at which a saved card points at a missing one.
 */
export async function giveUpAsset(db: PrismaClient, input: { cardId: string; key: AssetKey }): Promise<boolean> {
  return db.$transaction(async (tx) => {
    await lockCard(tx, input.cardId);
    const card = await tx.card.findUniqueOrThrow({ where: { id: input.cardId }, select: { spec: true, discardedKeys: true } });
    if (collageKeys(parseCardSpec(card.spec)).includes(input.key)) return false;
    if (!card.discardedKeys.includes(input.key)) await tx.card.update({ where: { id: input.cardId }, data: { discardedKeys: [...card.discardedKeys, input.key].slice(-REMEMBERED_KEYS) } });
    return true;
  });
}

/** A paid card whose stored content this version of the app cannot read. `reason` names the fields and the kind of fault, never their values. */
export class UnreadableCardError extends Error {
  constructor(readonly cardId: string, readonly reason: string) {
    super(`card ${cardId} cannot be read: ${reason}`);
  }
}

/** The spec behind `/c/<slug>`, or null when the card has no paid order. Throws `UnreadableCardError` for a paid card it cannot read. */
export async function getLiveCard(db: Db, slug: string): Promise<CardSpec | null> {
  const card = await db.card.findFirst({
    where: { slug, orders: { some: { status: "paid" } } },
    select: { id: true, spec: true },
  });
  if (!card) return null;
  return readSpec(card.id, card.spec);
}

/** The stored spec, or `UnreadableCardError`. */
function readSpec(cardId: string, stored: unknown): CardSpec {
  const parsed = CardSpec.safeParse(stored);
  if (parsed.success) return parsed.data;
  throw new UnreadableCardError(cardId, parsed.error.issues.slice(0, 5).map((issue) => `${issue.path.join(".") || "(card)"}: ${issue.code}`).join("; "));
}

/** Remember that the card behind `slug` was started, by `viewerId` or by someone signed out. True only the first time, and never for its owner. */
export async function markOpened(db: Db, slug: string, viewerId: string | null, now: Date = new Date()): Promise<boolean> {
  const { count } = await db.card.updateMany({
    where: { slug, openedAt: null, orders: { some: { status: "paid" } }, ...(viewerId && { ownerId: { not: viewerId } }) },
    data: { openedAt: now },
  });
  return count === 1;
}

export type CardListing = {
  id: string;
  slug: string;
  spec: CardSpec;
  specVersion: number;
  createdAt: Date;
  updatedAt: Date;
  openedAt: Date | null;
  orders: Prisma.OrderGetPayload<object>[];
  editState: EditState;
};

const withOrders = { orders: { orderBy: { createdAt: "asc" } } } as const;

type CardRow = Prisma.CardGetPayload<{ include: typeof withOrders }>;

const withoutSpec = ({ spec: _spec, ownerId: _owner, uploadedKb: _kb, discardedKeys: _gone, ...card }: CardRow, now: Date) => ({ ...card, editState: editState(card.orders, now) });

const toListing = (card: CardRow, now: Date): CardListing => ({ ...withoutSpec(card, now), spec: readSpec(card.id, card.spec) });

/** `spec` is null for a card this version of the app cannot read, and `lost` then names the parts that cannot be read. */
export type ListedCard = Omit<CardListing, "spec"> & { spec: CardSpec | null; lost: DamagedPart[] };

/** An owner's cards, newest first, each with its orders and derived `editState`. One that cannot be read does not take the others with it. */
export async function listCards(db: Db, ownerId: string, now: Date = new Date()): Promise<ListedCard[]> {
  const cards = await db.card.findMany({
    where: { ownerId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: withOrders,
  });
  return cards.map((card) => {
    const spec = CardSpec.safeParse(card.spec).data ?? null;
    return { ...withoutSpec(card, now), spec, lost: spec ? [] : salvageCardSpec(card.spec, card.id).lost };
  });
}

/**
 * One card of this owner, or null. A card that does not exist and a card that belongs to someone else
 * give the same null, so a caller cannot tell the two apart.
 */
export async function getOwnedCard(db: Db, ownerId: string, cardId: string, now: Date = new Date()): Promise<CardListing | null> {
  const card = await db.card.findFirst({ where: { id: cardId, ownerId }, include: withOrders });
  return card ? toListing(card, now) : null;
}

/**
 * One card of this owner for repair: what is stored, as stored, and `spec` null when this version cannot read it. A card
 * that does not exist and a card of someone else give the same null. Never throws for a card that cannot be read.
 */
export async function getOwnedCardAsStored(db: Db, ownerId: string, cardId: string, now: Date = new Date()): Promise<(Omit<CardListing, "spec"> & { spec: CardSpec | null; stored: unknown }) | null> {
  const card = await db.card.findFirst({ where: { id: cardId, ownerId }, include: withOrders });
  return card ? { ...withoutSpec(card, now), spec: CardSpec.safeParse(card.spec).data ?? null, stored: card.spec } : null;
}
