// A small stateful stand-in for Stripe's API, for tests and for trying the app with no keys.
// The app reaches it through STRIPE_API_BASE, with the real Stripe SDK on this side of the wire.
//
// It implements only what the app calls, and it is strict: an unknown parameter, a missing one, a
// malformed value or a wrong key is refused the way Stripe refuses it, so a request the real API
// would reject fails the test here. It is not Stripe: it knows nothing about cards, 3-D Secure,
// taxes or webhooks (the tests sign and send those themselves).
//
//   POST /v1/checkout/sessions              create
//   GET  /v1/checkout/sessions              list, newest first, with created[gte], limit, starting_after and expand[]
//   GET  /v1/checkout/sessions/:id          retrieve, with expand[]=payment_intent.latest_charge
//   POST /v1/checkout/sessions/:id/expire   expire an open session
//   POST /v1/refunds                        refund a payment intent in full, idempotent like Stripe's v1 POSTs:
//                                           a same-key request replays the saved response, or gets 409
//                                           idempotency_key_in_use while the first is still executing
//   POST /emails                            not Stripe: a stand-in for the email API (lib/mail.ts), here so the e2e run needs one fake
//   GET  /pay/:id                           the page the buyer is redirected to
//   /__fake/*                               test controls (pay, refund, expire, inspect, sessions-for/<cardId>,
//                                           refunds-for/<paymentIntentId>: executed refunds, 409s and replays,
//                                           emails-for/<address>)

type Json = Record<string, unknown>;
type Form = Record<string, unknown>;

export type FakeStripe = { url: string; stop: () => void };

export const FAKE_SECRET_KEY = "sk_test_fake_key_for_tests_only";

const KEY_RE = /^([^[\]]+)((?:\[[^[\]]*\])*)$/;

/** Stripe's form encoding: `a[b][0][c]=1` is `{a: {b: [{c: "1"}]}}`. Values stay strings, as on the wire. */
export function parseForm(text: string): Form {
  const root: Form = {};
  for (const [rawKey, value] of new URLSearchParams(text)) {
    const match = KEY_RE.exec(rawKey);
    if (!match) throw new Error(`bad parameter name ${rawKey}`);
    const path = [match[1]!, ...[...match[2]!.matchAll(/\[([^[\]]*)\]/g)].map((m) => m[1]!)];
    let node: Form | unknown[] = root;
    path.forEach((part, i) => {
      const last = i === path.length - 1;
      const next = path[i + 1];
      const slot = Array.isArray(node) ? Number(part) : part;
      const container = node as Record<string | number, unknown>;
      if (last) container[slot] = value;
      else container[slot] ??= next !== undefined && /^\d+$/.test(next) ? [] : {};
      if (!last) node = container[slot] as Form | unknown[];
    });
  }
  return root;
}

class StripeError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    readonly param?: string,
    readonly type = "invalid_request_error",
  ) {
    super(message);
  }
}
const bad = (message: string, param?: string) => new StripeError(400, message, undefined, param);
const errorBody = (e: StripeError): Json => ({ error: { type: e.type, message: e.message, code: e.code, param: e.param } });

const ALLOWED_CREATE = new Set(["mode", "line_items", "customer_email", "client_reference_id", "metadata", "success_url", "cancel_url", "expires_at", "custom_text", "adaptive_pricing"]);
const CURRENCIES = ["cad", "usd"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const obj = (value: unknown, name: string): Form => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw bad(`Missing required param: ${name}.`, name);
  return value as Form;
};
const str = (value: unknown, name: string): string => {
  if (typeof value !== "string" || value === "") throw bad(`Missing required param: ${name}.`, name);
  return value;
};
const onlyKeys = (value: Form, allowed: string[], prefix: string) => {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) throw bad(`Received unknown parameter: ${prefix}[${key}]`, `${prefix}[${key}]`);
};

/** The checks Stripe makes on `checkout.sessions.create` that this app can get wrong. */
function validateCreate(form: Form, nowS: number) {
  for (const key of Object.keys(form)) if (!ALLOWED_CREATE.has(key)) throw bad(`Received unknown parameter: ${key}`, key);
  if (form.mode !== "payment") throw bad("Invalid mode: must be one of payment, setup, or subscription", "mode");

  const items = form.line_items;
  if (!Array.isArray(items) || items.length !== 1) throw bad("line_items must have exactly one item", "line_items");
  const item = obj(items[0], "line_items[0]");
  onlyKeys(item, ["quantity", "price_data"], "line_items[0]");
  if (item.quantity !== "1") throw bad("Invalid quantity", "line_items[0][quantity]");
  const price = obj(item.price_data, "line_items[0][price_data]");
  onlyKeys(price, ["currency", "unit_amount", "product_data"], "line_items[0][price_data]");
  if (typeof price.currency !== "string" || !CURRENCIES.includes(price.currency)) throw bad(`Invalid currency: expected one of ${CURRENCIES.join(", ")}`, "line_items[0][price_data][currency]");
  if (!/^[1-9]\d*$/.test(str(price.unit_amount, "line_items[0][price_data][unit_amount]"))) throw bad("Invalid integer", "line_items[0][price_data][unit_amount]");
  const product = obj(price.product_data, "line_items[0][price_data][product_data]");
  onlyKeys(product, ["name"], "line_items[0][price_data][product_data]");
  str(product.name, "line_items[0][price_data][product_data][name]");

  if (!/^[^@\s]+@[^@\s]+$/.test(str(form.customer_email, "customer_email"))) throw bad("Invalid email address", "customer_email");
  const reference = str(form.client_reference_id, "client_reference_id");
  const metadata = obj(form.metadata, "metadata");
  onlyKeys(metadata, ["orderId", "cardId"], "metadata");
  if (!UUID.test(str(metadata.orderId, "metadata[orderId]")) || !UUID.test(str(metadata.cardId, "metadata[cardId]"))) throw bad("metadata ids must be uuids", "metadata");
  if (reference !== metadata.orderId) throw bad("client_reference_id must be the order id", "client_reference_id");

  const success = str(form.success_url, "success_url");
  if (!/^https?:\/\//.test(success)) throw bad("Invalid URL: success_url", "success_url");
  if (!success.includes("{CHECKOUT_SESSION_ID}")) throw bad("success_url must carry the literal {CHECKOUT_SESSION_ID} placeholder", "success_url");
  if (!/^https?:\/\//.test(str(form.cancel_url, "cancel_url"))) throw bad("Invalid URL: cancel_url", "cancel_url");

  const expiresAt = Number(str(form.expires_at, "expires_at"));
  if (!Number.isInteger(expiresAt) || expiresAt < nowS + 30 * 60) throw bad("`expires_at` must be at least 30 minutes after the session is created.", "expires_at");
  if (expiresAt > nowS + 24 * 3600) throw bad("`expires_at` cannot be more than 24 hours after the session is created.", "expires_at");

  // Stripe's Adaptive Pricing would show buyers their own currency. The app must switch it off, and nothing else is accepted.
  if (form.adaptive_pricing !== undefined) {
    const adaptive = obj(form.adaptive_pricing, "adaptive_pricing");
    onlyKeys(adaptive, ["enabled"], "adaptive_pricing");
    if (adaptive.enabled !== "false") throw bad("This app only sends adaptive_pricing[enabled]=false", "adaptive_pricing[enabled]");
  }

  const text = obj(form.custom_text, "custom_text");
  onlyKeys(text, ["submit"], "custom_text");
  const submit = obj(text.submit, "custom_text[submit]");
  onlyKeys(submit, ["message"], "custom_text[submit]");
  if (str(submit.message, "custom_text[submit][message]").length > 1200) throw bad("custom_text message is too long", "custom_text[submit][message]");
}

type Charge = { id: string; object: "charge"; created: number; receipt_url: string; refunded: boolean; disputed: boolean; amount: number; amount_refunded: number; payment_intent: string };
type Intent = { id: string; object: "payment_intent"; latest_charge: string; amount: number; currency: string; status: "succeeded" };
type Session = Json & { id: string; status: "open" | "complete" | "expired"; payment_status: "unpaid" | "paid"; payment_intent: string | null; currency: string };

/** What the fake remembers of a `POST /v1/refunds` once it has run: the response to replay, and the parameters the key was first used with. */
type Saved = { params: string; status: number; body: Json };

export function startFakeStripe(options: { port?: number; secretKey?: string; refundDelayMs?: number } = {}): FakeStripe {
  const secretKey = options.secretKey ?? FAKE_SECRET_KEY;
  // How long a refund takes to execute. A same-key request that arrives meanwhile gets 409, as at Stripe.
  const refundDelayMs = options.refundDelayMs ?? 0;
  const sessions = new Map<string, Session>();
  const created = new Map<string, Form>(); // the parameters each session was created with
  const intents = new Map<string, Intent>();
  const charges = new Map<string, Charge>();
  const saved = new Map<string, Saved>(); // refund responses by idempotency key, once the request has run
  const inFlight = new Set<string>(); // idempotency keys whose refund request is still executing
  const refundStats = new Map<string, { executed: Json[]; conflicts: number; replays: number }>(); // by payment intent
  const statsFor = (paymentIntentId: string) => refundStats.get(paymentIntentId) ?? refundStats.set(paymentIntentId, { executed: [], conflicts: 0, replays: 0 }).get(paymentIntentId)!;
  const emails: { to: string[]; subject: string; text: string }[] = [];
  const log: { method: string; path: string }[] = [];
  const nowS = () => Math.floor(Date.now() / 1000);
  const rand = () => crypto.randomUUID().replaceAll("-", "").slice(0, 24);

  const server = Bun.serve({
    port: options.port ?? 0,
    hostname: "127.0.0.1",
    async fetch(request) {
      const url = new URL(request.url);
      const base = `http://127.0.0.1:${server.port}`;
      const json = (body: unknown, status = 200) => Response.json(body, { status });

      const expandedSession = (session: Session, expand: string[]) => {
        const out: Json = { ...session };
        const intent = session.payment_intent ? intents.get(session.payment_intent) : undefined;
        if (expand.includes("payment_intent.latest_charge") && intent) out.payment_intent = { ...intent, latest_charge: charges.get(intent.latest_charge) };
        else if (expand.includes("payment_intent") && intent) out.payment_intent = intent;
        return out;
      };

      const pay = (session: Session, at = nowS()) => {
        const intent: Intent = { id: `pi_${rand()}`, object: "payment_intent", latest_charge: `ch_${rand()}`, amount: Number(session.amount_total), currency: session.currency, status: "succeeded" };
        charges.set(intent.latest_charge, { id: intent.latest_charge, object: "charge", created: at, receipt_url: `https://pay.stripe.test/receipts/${intent.latest_charge}`, refunded: false, disputed: false, amount: intent.amount, amount_refunded: 0, payment_intent: intent.id });
        intents.set(intent.id, intent);
        Object.assign(session, { status: "complete", payment_status: "paid", payment_intent: intent.id });
        return intent;
      };

      const refund = (paymentIntentId: string, reason: string | undefined) => {
        const intent = intents.get(paymentIntentId);
        if (!intent) throw new StripeError(404, `No such payment_intent: '${paymentIntentId}'`, "resource_missing", "payment_intent");
        const charge = charges.get(intent.latest_charge)!;
        if (charge.refunded) throw new StripeError(400, "Charge has already been refunded.", "charge_already_refunded");
        Object.assign(charge, { refunded: true, amount_refunded: charge.amount });
        return { id: `re_${rand()}`, object: "refund", amount: charge.amount, charge: charge.id, payment_intent: paymentIntentId, reason: reason ?? null, status: "succeeded" };
      };

      try {
        // Test controls, no key needed. Never mounted anywhere but a test run.
        if (url.pathname.startsWith("/__fake/")) {
          const [, , action, id] = url.pathname.split("/");
          const session = id ? sessions.get(id) : undefined;
          if (action === "requests") return json(log);
          if (action === "emails-for") return json(emails.filter((e) => e.to.includes(decodeURIComponent(id ?? ""))));
          if (action === "refunds-for") return json(refundStats.get(id ?? "") ?? { executed: [], conflicts: 0, replays: 0 }); // `id` is a payment intent here
          if (action === "sessions-for") return json([...sessions.values()].filter((s) => (s.metadata as Form | undefined)?.cardId === id).map((s) => s.id)); // `id` is a card id here
          if (action === "session") return session ? json({ session, params: created.get(session.id) }) : json({ error: "no such session" }, 404);
          if (action === "pay" && session) {
            const at = url.searchParams.get("at");
            const intent = pay(session, at ? Number(at) : undefined);
            return json({ paymentIntentId: intent.id, chargeId: intent.latest_charge });
          }
          if (action === "expire" && session) {
            session.status = "expired";
            return json({ ok: true });
          }
          if (action === "dispute" && id) {
            charges.get(intents.get(id)!.latest_charge)!.disputed = true; // `id` is a payment intent here
            return json({ ok: true });
          }
          if (action === "refund" && id) return json(refund(id, undefined)); // `id` is a payment intent here
          return json({ error: "unknown control" }, 404);
        }

        // The page the buyer lands on. It shows what Stripe would, so a test can check it.
        if (request.method === "GET" && url.pathname.startsWith("/pay/")) {
          const session = sessions.get(url.pathname.slice(5));
          if (!session) return new Response("no such session", { status: 404 });
          const params = created.get(session.id)!;
          const item = (params.line_items as Form[])[0]!.price_data as Form;
          const message = ((params.custom_text as Form).submit as Form).message as string;
          const html = `<!doctype html><title>Fake Stripe Checkout</title><h1>Fake Stripe Checkout</h1><p id="status">${session.status}</p><p id="product">${esc(String((item.product_data as Form).name))}</p><p id="amount">${(Number(item.unit_amount) / 100).toFixed(2)} ${String(item.currency).toUpperCase()}</p><p id="email">${esc(String(params.customer_email))}</p><p id="submit-message">${esc(message)}</p>`;
          return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
        }

        if (request.method === "POST" && url.pathname === "/emails") {
          emails.push((await request.json()) as (typeof emails)[number]);
          return json({ id: crypto.randomUUID() });
        }

        // The API proper: it needs the key.
        log.push({ method: request.method, path: url.pathname });
        if (request.headers.get("authorization") !== `Bearer ${secretKey}`) throw new StripeError(401, "Invalid API Key provided", "api_key_invalid");
        const form = request.method === "POST" ? parseForm(await request.text()) : parseForm(url.search.slice(1));
        const parts = url.pathname.split("/").filter(Boolean); // v1 checkout sessions ...

        if (request.method === "POST" && url.pathname === "/v1/checkout/sessions") {
          validateCreate(form, nowS());
          const id = `cs_test_${rand()}`;
          const item = (form.line_items as Form[])[0]!.price_data as Form;
          const session: Session = {
            id,
            object: "checkout.session",
            status: "open",
            payment_status: "unpaid",
            payment_intent: null,
            mode: "payment",
            url: `${base}/pay/${id}`,
            amount_total: Number(item.unit_amount),
            currency: item.currency as string,
            created: nowS(),
            expires_at: Number(form.expires_at),
            customer_email: form.customer_email,
            client_reference_id: form.client_reference_id,
            metadata: form.metadata,
            success_url: form.success_url,
            cancel_url: form.cancel_url,
          };
          sessions.set(id, session);
          created.set(id, form);
          return json(session);
        }

        if (request.method === "GET" && url.pathname === "/v1/checkout/sessions") {
          for (const key of Object.keys(form)) if (!["created", "limit", "starting_after", "expand"].includes(key)) throw bad(`Received unknown parameter: ${key}`, key);
          const expand = Object.values((form.expand as Record<string, string>) ?? {});
          for (const e of expand) if (e !== "data.payment_intent.latest_charge") throw bad(`This property cannot be expanded (${e}).`, "expand");
          const limit = Number(form.limit ?? 10);
          if (!(limit >= 1 && limit <= 100)) throw bad("Invalid limit", "limit");
          const all = [...sessions.values()].reverse().filter((s) => Number(s.created) >= Number((form.created as Form | undefined)?.gte ?? 0));
          const from = form.starting_after ? all.findIndex((s) => s.id === form.starting_after) + 1 : 0;
          return json({ object: "list", url: url.pathname, has_more: from + limit < all.length, data: all.slice(from, from + limit).map((s) => expandedSession(s, expand.map((e) => e.slice("data.".length)))) });
        }

        if (parts[0] === "v1" && parts[1] === "checkout" && parts[2] === "sessions" && parts[3]) {
          const session = sessions.get(parts[3]);
          if (!session) throw new StripeError(404, `No such checkout.session: '${parts[3]}'`, "resource_missing", "session");
          if (request.method === "GET" && parts.length === 4) {
            const expand = Object.values((form.expand as Record<string, string>) ?? {});
            for (const e of expand) if (e !== "payment_intent" && e !== "payment_intent.latest_charge") throw bad(`This property cannot be expanded (${e}).`, "expand");
            return json(expandedSession(session, expand));
          }
          if (request.method === "POST" && parts[4] === "expire") {
            if (session.status !== "open") throw bad("Only Checkout Sessions with a status in open can be expired.");
            session.status = "expired";
            return json(session);
          }
        }

        if (request.method === "POST" && url.pathname === "/v1/refunds") {
          for (const key of Object.keys(form)) if (!["payment_intent", "reason"].includes(key)) throw bad(`Received unknown parameter: ${key}`, key);
          if (form.reason !== undefined && !["duplicate", "fraudulent", "requested_by_customer"].includes(String(form.reason))) throw bad("Invalid reason", "reason");
          const intentId = str(form.payment_intent, "payment_intent");
          const stats = statsFor(intentId);
          const key = request.headers.get("idempotency-key");
          const params = JSON.stringify(Object.entries(form).sort());

          // Stripe's v1 idempotency (https://docs.stripe.com/api/idempotent_requests). A finished request is replayed,
          // errors included. While the first is still executing, a second with the same key gets 409 and saves nothing.
          if (key) {
            const prior = saved.get(key);
            if (prior) {
              if (prior.params !== params) throw new StripeError(400, "Keys for idempotent requests can only be used with the same parameters they were first used with.", undefined, undefined, "idempotency_error");
              stats.replays++;
              return Response.json(prior.body, { status: prior.status, headers: { "idempotent-replayed": "true" } });
            }
            if (inFlight.has(key)) {
              stats.conflicts++;
              throw new StripeError(409, "A request with this idempotency key is still in progress. Wait for it to finish, then retry with the same key and parameters.", "idempotency_key_in_use", undefined, "idempotency_error");
            }
            inFlight.add(key);
          }
          try {
            await Bun.sleep(refundDelayMs);
            let status = 200;
            let body: Json;
            try {
              body = refund(intentId, form.reason as string | undefined);
              stats.executed.push(body);
            } catch (error) {
              if (!(error instanceof StripeError)) throw error;
              [status, body] = [error.status, errorBody(error)];
            }
            if (key) saved.set(key, { params, status, body });
            return json(body, status);
          } finally {
            if (key) inFlight.delete(key);
          }
        }

        throw new StripeError(404, `Unrecognized request URL (${request.method}: ${url.pathname}).`);
      } catch (error) {
        if (error instanceof StripeError) return json(errorBody(error), error.status);
        throw error;
      }
    },
  });

  return { url: `http://127.0.0.1:${server.port}`, stop: () => void server.stop(true) };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
