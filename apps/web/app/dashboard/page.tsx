import { listCards } from "@hbm/db";
import { priceFor } from "@hbm/spec";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Damage } from "../../components/Damage";
import { SendCard } from "../../components/SendCard";
import { LocalTime } from "../../components/LocalTime";
import { countryFromHeaders } from "../../lib/country";
import { db } from "../../lib/db";
import { cardStatus, formatMoney, isLive, newestFirst, nextStep, occasionName, orderSummary, receiptHref } from "../../lib/dashboard";
import { currentUser } from "../../lib/session";
import { CardTools } from "../../components/CardTools";
import { canDelete } from "../../lib/dashboard";

export const metadata: Metadata = { title: "My Cards" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ paid?: string | string[] }> }) {
  const paid = (await searchParams).paid;
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(typeof paid === "string" ? `/dashboard?paid=${paid}` : "/dashboard")}`);
  const cards = await listCards(db, user.id);
  const price = priceFor(countryFromHeaders(await headers(), process.env));

  return (
    <main className="page">
      <div className="dash-head">
        <h1 className="form-title">My Cards</h1>
        <Link href="/design" className="btn">
          New card
        </Link>
      </div>
      {cards.length === 0 ? (
        <p className="lede">No cards yet. Design one and save it to your account.</p>
      ) : (
        <ul className="cards">
          {cards.map((card) => (
            <li key={card.id} className="card-row" data-state={card.editState.kind} data-problem={card.spec ? undefined : ""} data-just-paid={paid === card.id && isLive(card.editState) ? "" : undefined}>
              <div className="card-main">
                <strong className="card-name">{card.spec ? card.spec.recipient.name || "(no name)" : "There is a problem with this card"}</strong>
                {card.spec && <span className="card-state" data-status={cardStatus(card.editState, card.openedAt)}>{cardStatus(card.editState, card.openedAt)}</span>}
              </div>
              {card.spec ? (
                <p className="card-about">
                  {occasionName(card.spec.occasion)}. {card.editState.kind === "draft" && "Not paid yet"}
                  {card.editState.kind === "open" && <>Edit until <LocalTime iso={card.editState.until.toISOString()} short /></>}
                  {card.editState.kind === "closed" && "It can't be changed any more"}
                </p>
              ) : (
                <Damage id={card.id} lost={card.lost} state={card.editState} />
              )}
              {card.spec && paid === card.id && isLive(card.editState) && (
                <p className="paid-notice" role="status">
                  Payment received. Your card is ready to send!
                </p>
              )}
              {card.spec && isLive(card.editState) && (
                <div className="card-actions">
                  <SendCard path={`/c/${card.slug}`} />
                </div>
              )}
              <div className="card-more">
                {!card.spec && <a href="/dashboard">Check again</a>}
                {card.spec && isLive(card.editState) && <a href={`/c/${card.slug}`}>See the card</a>}
                {card.spec && card.editState.kind !== "closed" && (
                  <Link href={`/design?card=${encodeURIComponent(card.id)}`} className={isLive(card.editState) ? undefined : "btn btn-pink"}>
                    Edit
                  </Link>
                )}
                {/* A draft that can be read is complete: the builder only saves what passes its own checks. It pays through the builder's checkout, blank-card question and all. */}
                {card.spec && card.editState.kind === "draft" && (
                  <Link href={`/design?card=${encodeURIComponent(card.id)}&checkout=1`} className="btn">
                    Pay {formatMoney(price.amountCents, price.currency)}
                  </Link>
                )}
                {card.orders.length > 0 && (
                  <details>
                    <summary>Payment</summary>
                    <ul className="orders" aria-label="Orders">
                      {newestFirst(card.orders).map((order, i) => {
                        const { amount, status, date } = orderSummary(order);
                        const receipt = receiptHref(order.receiptUrl);
                        const step = nextStep(order, i === 0, card.spec !== null && card.editState.kind === "draft");
                        return (
                          <li key={order.id} className="order" data-status={order.status}>
                            <span>{amount}</span>
                            <div className="order-details">
                              <span className="order-status">{status}</span>
                              <LocalTime iso={date.toISOString()} />
                              {receipt && (
                                <a href={receipt} target="_blank" rel="noopener noreferrer">
                                  Receipt
                                </a>
                              )}
                              {step && (
                                <Link href={`/design?card=${encodeURIComponent(card.id)}&checkout=1`} className="btn order-step">
                                  {step}
                                </Link>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                )}
                <CardTools cardId={card.id} who={card.spec?.recipient.name || "this card"} canDelete={canDelete(card.editState, card.orders)} canCopy={card.spec !== null} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
