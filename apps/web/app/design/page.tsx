import { getOwnedCard, specRevision } from "@hbm/db";
import { priceFor } from "@hbm/spec";
import { UnreadableCardError } from "@hbm/db";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { toEditStateDTO } from "../../lib/api";
import { countryFromHeaders } from "../../lib/country";
import { db } from "../../lib/db";
import { scriptsFor } from "../../lib/engine";
import { currentUser } from "../../lib/session";
import { Builder, type BuilderCard } from "./Builder";
import { defaultPicks, type Draft, type Picks } from "./draft";

export const metadata: Metadata = { title: "Design your card" };

const FetchEngineEarly = ({ picks }: { picks: Picks }) => scriptsFor(picks).map((src) => <link key={src} rel="prefetch" as="script" href={src} />);

export default async function DesignPage({ searchParams }: { searchParams: Promise<{ card?: string | string[] }> }) {
  const user = await currentUser();
  const price = priceFor(countryFromHeaders(await headers(), process.env));
  const id = (await searchParams).card;
  if (typeof id !== "string")
    return (
      <>
        <FetchEngineEarly picks={defaultPicks()} />
        <Builder signedIn={user !== null} card={null} price={price} />
      </>
    );

  // /design?card=<id> opens a saved card. Only its owner can, and everyone else sees the same 404 as for a missing id.
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/design?card=${id}`)}`);
  // A card this version cannot read opens in the repair page, so an old link or a bookmark does not end in an error.
  const owned = await getOwnedCard(db, user.id, id).catch((e: unknown) => (e instanceof UnreadableCardError ? redirect(`/design/repair?card=${encodeURIComponent(id)}`) : Promise.reject(e)));
  if (!owned) notFound();
  const card: BuilderCard = { id: owned.id, spec: owned.spec as Draft, rev: specRevision(owned.spec), editState: toEditStateDTO(owned.editState) };
  return (
    <>
      <FetchEngineEarly picks={card.spec} />
      <Builder signedIn card={card} price={price} />
    </>
  );
}
