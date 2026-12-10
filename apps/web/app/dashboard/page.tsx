import { listCards } from "@hbm/db";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyLink } from "../../components/CopyLink";
import { db } from "../../lib/db";
import { isLive, occasionName, stateLabel } from "../../lib/dashboard";
import { currentUser } from "../../lib/session";

export const metadata: Metadata = { title: "My cards" };

export default async function Dashboard() {
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent("/dashboard")}`);
  const cards = await listCards(db, user.id);

  return (
    <main className="page">
      <h1 className="form-title">My cards</h1>
      <p className="dash-actions">
        <Link href="/design" className="btn btn-pink">
          New card
        </Link>
      </p>
      {cards.length === 0 ? (
        <p className="lede">No cards yet. Design one and save it to your account.</p>
      ) : (
        <ul className="cards">
          {cards.map((card) => (
            <li key={card.id} className="card-row" data-state={card.editState.kind}>
              <div className="card-main">
                <strong className="card-name">{card.spec.recipient.name || "(no name)"}</strong>
                <span className="card-occasion">{occasionName(card.spec.occasion)}</span>
                <span className="card-state">{stateLabel(card.editState)}</span>
              </div>
              <div className="card-actions">
                <Link href={`/design?card=${encodeURIComponent(card.id)}`} className="btn">
                  Edit
                </Link>
                {isLive(card.editState) && (
                  <>
                    <a href={`/c/${card.slug}`} className="card-link">
                      /c/{card.slug}
                    </a>
                    <CopyLink path={`/c/${card.slug}`} />
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
