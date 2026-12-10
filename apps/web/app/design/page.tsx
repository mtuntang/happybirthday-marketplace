import { getOwnedCard } from "@hbm/db";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { toEditStateDTO } from "../../lib/api";
import { db } from "../../lib/db";
import { currentUser } from "../../lib/session";
import { Builder, type BuilderCard } from "./Builder";
import type { Draft } from "./draft";

export const metadata: Metadata = { title: "Design your card" };

export default async function DesignPage({ searchParams }: { searchParams: Promise<{ card?: string | string[] }> }) {
  const user = await currentUser();
  const id = (await searchParams).card;
  if (typeof id !== "string") return <Builder signedIn={user !== null} card={null} />;

  // /design?card=<id> opens a saved card. Only its owner can, and everyone else sees the same 404 as for a missing id.
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/design?card=${id}`)}`);
  const owned = await getOwnedCard(db, user.id, id);
  if (!owned) notFound();
  if (owned.spec.reward.kind !== "letter") {
    return (
      <main className="page">
        <p className="lede">This card has a photo collage, which the builder cannot edit yet.</p>
      </main>
    );
  }
  const card: BuilderCard = { id: owned.id, spec: owned.spec as Draft, editState: toEditStateDTO(owned.editState) };
  return <Builder signedIn card={card} />;
}
