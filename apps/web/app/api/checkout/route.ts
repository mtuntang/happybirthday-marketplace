import { failureResponse, JSON_BODY_LIMIT, parseCheckoutBody, readJson } from "../../../lib/api";
import { authorizeMutation } from "../../../lib/card-route";
import { startCheckout } from "../../../lib/checkout";
import { countryFromHeaders } from "../../../lib/country";
import { db } from "../../../lib/db";
import { limited } from "../../../lib/limits";
import { publicOrigin } from "../../../lib/origin";
import { paymentGateway } from "../../../lib/stripe";

/** Start paying for a saved card. Answers `{url}`, the Stripe page to send the buyer to. */
export async function POST(request: Request) {
  const auth = await authorizeMutation(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request, JSON_BODY_LIMIT);
  if (!body.ok) return failureResponse(body.failure);
  const cardId = parseCheckoutBody(body.value);
  if (!cardId) return failureResponse({ kind: "invalid_request" });
  const gateway = paymentGateway();
  if (!gateway) return failureResponse({ kind: "payments_unavailable" });

  const tooMany = await limited(db, "checkout", auth.userId); // each one opens a session at Stripe
  if (tooMany) return failureResponse(tooMany);

  const result = await startCheckout({ db, gateway }, {
    userId: auth.userId,
    email: auth.email,
    cardId,
    origin: publicOrigin(request, process.env.BETTER_AUTH_URL),
    country: countryFromHeaders(request.headers, process.env), // from the host's header, never the body
  });
  switch (result.kind) {
    case "redirect":
      return Response.json({ url: result.url });
    case "already_live":
      return failureResponse({ kind: "already_live", link: `/c/${result.slug}` });
    case "payment_in_progress":
      return failureResponse({ kind: "payment_in_progress" });
    case "not_found":
      return failureResponse({ kind: "not_found" });
  }
}
