// Runs the fake Stripe API (scripts/fake-stripe/server.ts) until it is stopped. Playwright starts it.
//
//   STRIPE_PORT        port to listen on (default 12112)
//   STRIPE_FAKE_KEY    the secret key it accepts (default: the constant in server.ts)
//   STRIPE_REFUND_DELAY_MS  how long a refund takes to execute (default 750). A same-key refund
//                      that arrives meanwhile gets 409 idempotency_key_in_use, as it does at Stripe.
//
// To try the app by hand with no keys:
//   bun scripts/fake-stripe.ts
//   STRIPE_API_BASE=http://127.0.0.1:12112 STRIPE_SECRET_KEY=sk_test_fake_key_for_tests_only \
//     STRIPE_WEBHOOK_SECRET=whsec_anything bun run dev
import { startFakeStripe } from "./fake-stripe/server";

const port = Number(process.env.STRIPE_PORT ?? 12112);
const { url } = startFakeStripe({ port, secretKey: process.env.STRIPE_FAKE_KEY, refundDelayMs: Number(process.env.STRIPE_REFUND_DELAY_MS ?? 750) });
console.log(`fake Stripe listening on ${url}`);
