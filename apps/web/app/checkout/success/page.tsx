import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AutoRefresh } from "../../../components/AutoRefresh";
import { db } from "../../../lib/db";
import { fulfill, type FulfillOutcome } from "../../../lib/fulfill";
import { isSessionId, paymentGateway } from "../../../lib/stripe";

export const metadata: Metadata = { title: "Payment", robots: { index: false } };

const Message = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="page">
    <h1 className="form-title">{title}</h1>
    <div className="lede">{children}</div>
  </main>
);

/**
 * Where Stripe sends the buyer after paying. It settles the order itself instead of waiting for the
 * webhook, which may be late. `fulfill` acts only on what Stripe reports, so any session id is safe here.
 */
export default async function CheckoutSuccess({ searchParams }: { searchParams: Promise<{ session_id?: string | string[] }> }) {
  const id = (await searchParams).session_id;
  if (typeof id !== "string" || !isSessionId(id)) redirect("/dashboard");
  const gateway = paymentGateway();
  if (!gateway) return <Message title="Payments are not set up">This server has no Stripe keys, so it cannot confirm a payment.</Message>;

  let outcome: FulfillOutcome | null = null;
  try {
    outcome = await fulfill({ db, gateway }, id);
  } catch {
    // Stripe or the database is briefly unreachable. The webhook still settles the order, so wait and ask again.
  }
  if (outcome?.kind === "settled") redirect(`/dashboard?paid=${encodeURIComponent(outcome.cardId)}`);
  if (outcome?.kind === "duplicate_refunded") redirect(`/dashboard?paid=${encodeURIComponent(outcome.cardId)}`);

  if (outcome?.kind === "ignored") {
    return (
      <Message title="Payment not found">
        We could not find that payment. <Link href="/dashboard">Back to my cards</Link>
      </Message>
    );
  }
  if (outcome?.kind === "rejected_refunded") {
    return (
      <Message title="We refunded your payment">
        {outcome.reason === "late" ? "It arrived after this checkout had expired" : "The amount did not match your order"}, so your card is not live and your money is on its way back.{" "}
        <Link href={`/design?card=${encodeURIComponent(outcome.cardId)}`}>Go back to your card</Link> to try again.
      </Message>
    );
  }
  if (outcome?.kind === "unpaid" && (outcome.sessionStatus === "expired" || outcome.orderStatus === "expired")) {
    return (
      <Message title="This checkout expired">
        Nothing was charged. <Link href={`/design?card=${encodeURIComponent(outcome.cardId)}`}>Go back to your card</Link> to start again.
      </Message>
    );
  }
  return (
    <Message title="Payment processing">
      <p role="status">Your payment is being confirmed. This page updates by itself.</p>
      <AutoRefresh />
    </Message>
  );
}
