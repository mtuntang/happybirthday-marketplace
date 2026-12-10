import { CardSpec, editState, parseCardSpec, type EditState } from "@hbm/spec";
import type { Prisma } from "@prisma/client";
import type { Db } from "./client";
import { generateSlug } from "./slug";

const asJson = (spec: CardSpec) => spec as unknown as Prisma.InputJsonValue;

/** Parse the spec first, so an invalid spec never reaches the database. */
export async function createDraft(db: Db, ownerId: string, spec: unknown): Promise<{ id: string; slug: string }> {
  const parsed = parseCardSpec(spec);
  const card = await db.card.create({
    data: { slug: generateSlug(), ownerId, spec: asJson(parsed), specVersion: parsed.v },
    select: { id: true, slug: true },
  });
  return card;
}

export type SaveSpecResult = { ok: true } | { ok: false; reason: "not_found" | "not_owner" | "closed" };

/** Drafts are always editable. A paid card is editable until its order's `editableUntil`. */
export async function saveSpec(
  db: Db,
  input: { cardId: string; ownerId: string; spec: unknown; now: Date },
): Promise<SaveSpecResult> {
  const parsed = parseCardSpec(input.spec);
  const card = await db.card.findUnique({
    where: { id: input.cardId },
    select: { ownerId: true, orders: { select: { status: true, editableUntil: true } } },
  });
  if (!card) return { ok: false, reason: "not_found" };
  if (card.ownerId !== input.ownerId) return { ok: false, reason: "not_owner" };
  if (editState(card.orders, input.now).kind === "closed") return { ok: false, reason: "closed" };
  await db.card.update({
    where: { id: input.cardId },
    data: { spec: asJson(parsed), specVersion: parsed.v },
  });
  return { ok: true };
}

/** The spec behind `/c/<slug>`, or null when the card has no paid order. */
export async function getLiveCard(db: Db, slug: string): Promise<CardSpec | null> {
  const card = await db.card.findFirst({
    where: { slug, orders: { some: { status: "paid" } } },
    select: { spec: true },
  });
  return card ? parseCardSpec(card.spec) : null;
}

export type CardListing = {
  id: string;
  slug: string;
  spec: CardSpec;
  specVersion: number;
  thumbKey: string | null;
  createdAt: Date;
  updatedAt: Date;
  orders: Prisma.OrderGetPayload<object>[];
  editState: EditState;
};

const withOrders = { orders: { orderBy: { createdAt: "asc" } } } as const;

function toListing({ spec, ownerId: _owner, ...card }: Prisma.CardGetPayload<{ include: typeof withOrders }>, now: Date): CardListing {
  return { ...card, spec: parseCardSpec(spec), editState: editState(card.orders, now) };
}

/** An owner's cards, newest first, each with its orders and derived `editState`. */
export async function listCards(db: Db, ownerId: string, now: Date = new Date()): Promise<CardListing[]> {
  const cards = await db.card.findMany({
    where: { ownerId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: withOrders,
  });
  return cards.map((card) => toListing(card, now));
}

/**
 * One card of this owner, or null. A card that does not exist and a card that belongs to someone else
 * give the same null, so a caller cannot tell the two apart.
 */
export async function getOwnedCard(db: Db, ownerId: string, cardId: string, now: Date = new Date()): Promise<CardListing | null> {
  const card = await db.card.findFirst({ where: { id: cardId, ownerId }, include: withOrders });
  return card ? toListing(card, now) : null;
}
