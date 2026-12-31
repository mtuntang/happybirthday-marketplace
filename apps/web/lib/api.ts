// The card API's boundary: what a request must look like, and how each failure is reported.
// Pure functions over `Request` and plain values, so `bun test` covers them without a server.
import { CardSpec, type EditState, type UploadCheck } from "@hbm/spec";

/** Why `checkUpload` said no, or `quota`: the account has used its upload allowance. The builder maps each to a sentence. */
export type UploadRefusal = Extract<UploadCheck, { ok: false }>["reason"] | "quota";

/** Every way a card API call can fail. The route handlers return these, and nothing else. */
export type ApiFailure =
  | { kind: "forbidden_origin" }
  | { kind: "unsupported_media_type" }
  | { kind: "unauthorized" }
  | { kind: "invalid_json" }
  | { kind: "invalid_spec"; issues: { path: string; message: string }[] }
  /** Also the answer for a card that belongs to someone else, so ids cannot be probed. */
  | { kind: "not_found" }
  | { kind: "closed" }
  /** The card holds something other than what the writer last saw: it was saved from another tab. */
  | { kind: "changed_elsewhere" }
  | { kind: "payload_too_large" }
  /** The body is JSON but not the shape the route takes. */
  | { kind: "invalid_request" }
  /** A paid card cannot be bought again. `link` is where it lives. */
  | { kind: "already_live"; link: string }
  /** An earlier payment for this card is still clearing, so a new one could charge twice. */
  | { kind: "payment_in_progress" }
  /** The server has no Stripe keys, so it cannot take payment. */
  | { kind: "payments_unavailable" }
  /** `checkUpload` or the account's allowance refused the file. `reason` says why, so the builder can tell the buyer. */
  | { kind: "upload_refused"; reason: UploadRefusal }
  /** Too many of these from one account or visitor (`lib/limits.ts`). */
  | { kind: "rate_limited"; retryAfterSeconds: number }
  /** The saved card still shows this image, so deleting it would break the card. */
  | { kind: "in_use" }
  /** A card with a paid or refunded order is on record and is never deleted. */
  | { kind: "has_payment"; reason: "paid" | "refunded" }
  /** The bucket or Stripe did not answer, so nothing was changed that cannot be asked again. */
  | { kind: "try_again" }
  /** The card has nothing that can be copied: its stored content cannot be read, or a file it shows is gone. */
  | { kind: "cannot_copy"; reason: "unreadable" | "photos_missing" };

const STATUS: Record<ApiFailure["kind"], number> = {
  forbidden_origin: 403,
  unsupported_media_type: 415,
  unauthorized: 401,
  invalid_json: 400,
  invalid_spec: 422,
  not_found: 404,
  closed: 409,
  changed_elsewhere: 409,
  payload_too_large: 413,
  invalid_request: 422,
  already_live: 409,
  payment_in_progress: 409,
  payments_unavailable: 503,
  upload_refused: 422,
  rate_limited: 429,
  in_use: 409,
  has_payment: 409,
  try_again: 503,
  cannot_copy: 409,
};

/** The status and JSON body for a failure. A `closed` card also says so as `reason`, which the builder reads. */
export function failureResponse(failure: ApiFailure): Response {
  const body =
    failure.kind === "closed"
      ? { error: "closed", reason: "closed" }
      : { error: failure.kind, ...("issues" in failure ? { issues: failure.issues } : {}), ...("link" in failure ? { link: failure.link } : {}), ...("reason" in failure ? { reason: failure.reason } : {}) };
  return Response.json(body, { status: STATUS[failure.kind], headers: failure.kind === "rate_limited" ? { "retry-after": String(failure.retryAfterSeconds) } : undefined });
}

/** `EditState` as JSON: a `Date` becomes an ISO string. The builder and the dashboard read this shape. */
export type EditStateDTO = { kind: "draft" } | { kind: "open"; until: string } | { kind: "closed" };

export const toEditStateDTO = (state: EditState): EditStateDTO => (state.kind === "open" ? { kind: "open", until: state.until.toISOString() } : state);

/**
 * A cheap CSRF guard on top of SameSite cookies, for requests that change data. The body must be
 * JSON (a cross-site HTML form cannot send that without a CORS preflight), and `Origin` must be
 * this site. A missing `Origin` is refused: browsers always send one on a fetch POST or PUT.
 */
export function checkMutation(request: Request, allowedOrigins: readonly string[]): ApiFailure | null {
  const origin = request.headers.get("origin");
  if (!origin || !allowedOrigins.includes(origin)) return { kind: "forbidden_origin" };
  const mediaType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (mediaType !== "application/json") return { kind: "unsupported_media_type" };
  return null;
}

/** This request's own origin, plus the configured public one (`BETTER_AUTH_URL`, which may differ behind a proxy). */
export function allowedOrigins(request: Request, publicUrl: string | undefined): string[] {
  const origins = [new URL(request.url).origin];
  if (publicUrl) origins.push(new URL(publicUrl).origin);
  return origins;
}

/** The most a card or checkout request may send. The largest valid CardSpec is a few KB, so this is generous. */
export const JSON_BODY_LIMIT = 64 * 1024;
/** `POST /api/cards/:id/assets` takes `{contentType, bytes}`, so anything near this size is not one. */
export const UPLOAD_BODY_LIMIT = 1024;
/** `POST /api/tally` takes `{event}`. */
export const TALLY_BODY_LIMIT = 256;
/** Sign-up and sign-in send an email, a password and a name. Better Auth itself stores a name of any length. */
export const AUTH_BODY_LIMIT = 4 * 1024;
/** Stripe events are bigger than our own bodies, and they are signed, so the cap only bounds memory. */
export const WEBHOOK_BODY_LIMIT = 1024 * 1024;

export type BodyText = { ok: true; text: string } | { ok: false; failure: ApiFailure };

/**
 * The request body as text, refused with 413 once it passes `limit` bytes. `Content-Length` lets an
 * honest oversize request fail without reading anything. A chunked or lying one is cut off while
 * streaming, so a body is never held in memory past `limit` plus one chunk.
 */
export async function readCappedText(request: Request, limit: number): Promise<BodyText> {
  const tooLarge: BodyText = { ok: false, failure: { kind: "payload_too_large" } };
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) return tooLarge;
  if (!request.body) return { ok: true, text: "" };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return tooLarge;
    }
    chunks.push(value);
  }
  return { ok: true, text: new TextDecoder().decode(Buffer.concat(chunks)) };
}

/** `handler`, called only with a body within `limit`. For a handler that reads the request itself. */
export const withBodyLimit = (limit: number, handler: (request: Request) => Promise<Response>) => async (request: Request): Promise<Response> => {
  const body = await readCappedText(request, limit);
  return body.ok ? handler(new Request(request.url, { method: request.method, headers: request.headers, body: body.text })) : failureResponse(body.failure);
};

/** A JSON body within `limit`, as an unknown value for the caller to parse. */
export async function readJson(request: Request, limit: number = JSON_BODY_LIMIT): Promise<{ ok: true; value: unknown } | { ok: false; failure: ApiFailure }> {
  const body = await readCappedText(request, limit);
  if (!body.ok) return body;
  try {
    return { ok: true, value: JSON.parse(body.text) };
  } catch {
    return { ok: false, failure: { kind: "invalid_json" } };
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The card id in a `POST /api/checkout` body, `{cardId}` and nothing else, or null. */
export function parseCheckoutBody(value: unknown): string | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const entries = Object.entries(value);
  const [key, id] = entries[0] ?? [];
  return entries.length === 1 && key === "cardId" && typeof id === "string" && UUID.test(id) ? id : null;
}

export type Parsed = { ok: true; spec: CardSpec } | { ok: false; failure: ApiFailure };

/** Parse a request body into a `CardSpec`. This is where untrusted JSON becomes a typed spec. */
export async function readSpec(request: Request): Promise<Parsed> {
  const body = await readJson(request);
  if (!body.ok) return body;
  const parsed = CardSpec.safeParse(body.value);
  if (!parsed.success) {
    return { ok: false, failure: { kind: "invalid_spec", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } };
  }
  return { ok: true, spec: parsed.data };
}
