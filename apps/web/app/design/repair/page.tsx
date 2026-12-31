import { getOwnedCardAsStored, specRevision } from "@hbm/db";
import { priceFor, salvageCardSpec } from "@hbm/spec";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { toEditStateDTO } from "../../../lib/api";
import { countryFromHeaders } from "../../../lib/country";
import { db } from "../../../lib/db";
import { scriptsFor } from "../../../lib/engine";
import { currentUser } from "../../../lib/session";
import { Builder } from "../Builder";
import { repairDraft } from "../repair";

export const metadata: Metadata = { title: "Repair your card" };

/**
 * `/design/repair?card=<id>`: the builder for a card this version cannot read, filled with every part that can still be read.
 * Only its owner gets in, and anyone else sees the same 404 as for a missing id. Nothing is stored until the buyer saves.
 */
export default async function RepairPage({ searchParams }: { searchParams: Promise<{ card?: string | string[] }> }) {
  const id = (await searchParams).card;
  if (typeof id !== "string") notFound();
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/design/repair?card=${id}`)}`);
  const found = await getOwnedCardAsStored(db, user.id, id);
  if (!found) notFound();
  if (found.spec) redirect(`/design?card=${encodeURIComponent(id)}`); // it reads fine now: nothing to repair
  if (found.editState.kind === "closed") redirect("/dashboard"); // it cannot be changed, and My Cards says so
  const { spec, lost } = salvageCardSpec(found.stored, found.id);
  const card = { id: found.id, spec: repairDraft(spec, lost), rev: specRevision(found.stored), editState: toEditStateDTO(found.editState) }; // the revision of what is stored, as stored: the first save of the repair names it as its base
  return (
    <>
      {scriptsFor(card.spec).map((src) => (
        <link key={src} rel="prefetch" as="script" href={src} />
      ))}
      <Builder signedIn card={card} price={priceFor(countryFromHeaders(await headers(), process.env))} repair={{ lost }} />
    </>
  );
}
