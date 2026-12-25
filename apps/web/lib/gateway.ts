// What the app needs from a payment processor, as plain data. `stripe.ts` is the only code that
// knows Stripe's shapes, so `fulfill` and the routes are tested with a fake of this interface.

/** Stripe's own word for where a Checkout Session is. */
export type SessionStatus = "open" | "complete" | "expired";

export type SessionFacts = {
  id: string;
  status: SessionStatus;
  /** `payment_status === "paid"`. A completed session can still be unpaid while a slow payment method clears. */
  paid: boolean;
  /** `metadata.orderId`, set by `createSession`. Null for a session this app did not make. */
  orderId: string | null;
  paymentIntentId: string | null;
  /** What the buyer was asked to pay in all, and in what currency (lower case). */
  amountCents: number | null;
  currency: string | null;
  /** When Stripe took the money (the charge's time), never the time we asked. */
  paidAt: Date;
  receiptUrl: string | null;
  /** The whole payment has been refunded. */
  fullyRefunded: boolean;
};

export type CheckoutRequest = {
  orderId: string;
  cardId: string;
  email: string;
  productName: string;
  amountCents: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
};

export interface PaymentGateway {
  createSession(request: CheckoutRequest): Promise<{ id: string; url: string }>;
  /** Null when the processor has no such session. */
  retrieveSession(id: string): Promise<SessionFacts | null>;
  /** Closes an open session. `complete` means it could not be closed because it was paid or is being paid. */
  expireSession(id: string): Promise<"expired" | "complete">;
  /** Refunds the whole payment. The key makes a retry return the same refund, and a refunded payment counts as done. */
  refundPayment(paymentIntentId: string, idempotencyKey: string): Promise<void>;
}
