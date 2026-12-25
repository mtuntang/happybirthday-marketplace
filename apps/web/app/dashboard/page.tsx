import { listCards } from "@hbm/db";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyLink } from "../../components/CopyLink";
import { LocalTime } from "../../components/LocalTime";
import { db } from "../../lib/db";
import { isLive, newestFirst, occasionName, orderSummary, receiptHref, stateLabel } from "../../lib/dashboard";
import { currentUser } from "../../lib/session";

export const metadata: Metadata = { title: "My cards" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ paid?: string | string[] }> }) {
  const paid = (await searchParams).paid;
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(typeof paid === "string" ? `/dashboard?paid=${paid}` : "/dashboard")}`);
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
            <li key={card.id} className="card-row" data-state={card.editState.kind} data-just-paid={paid === card.id && isLive(card.editState) ? "" : undefined}>
              <div className="card-main">
                <strong className="card-name">{card.spec ? card.spec.recipient.name || "(no name)" : "This card can't be shown right now"}</strong>
                {card.spec && <span className="card-occasion">{occasionName(card.spec.occasion)}</span>}
                <span className="card-state">
                  {stateLabel(card.editState)}
                  {card.editState.kind === "open" && <> <LocalTime iso={card.editState.until.toISOString()} time /></>}
                </span>
              </div>
              {paid === card.id && card.editState.kind !== "draft" && (
                <p className="paid-notice" role="status">
                  Payment received. Your card is live at <a href={`/c/${card.slug}`}>/c/{card.slug}</a>.{" "}
                  {card.editState.kind === "open" ? <>You can edit it until <LocalTime iso={card.editState.until.toISOString()} time />.</> : "Its edit window has ended."}
                </p>
              )}
              {card.orders.length > 0 && (
                <ul className="orders" aria-label="Orders">
                  {newestFirst(card.orders).map((order) => {
                    const { amount, status, date } = orderSummary(order);
                    const receipt = receiptHref(order.receiptUrl);
                    return (
                      <li key={order.id} className="order" data-status={order.status}>
                        <span>{amount}</span>
                        <span className="order-status">{status}</span>
                        <LocalTime iso={date.toISOString()} />
                        {receipt && (
                          <a href={receipt} target="_blank" rel="noopener noreferrer">
                            Receipt
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="card-actions">
                {card.spec && (
                  <Link href={`/design?card=${encodeURIComponent(card.id)}`} className="btn">
                    Edit
                  </Link>
                )}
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
