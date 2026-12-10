// The card API's boundary: what a request must look like, and how each failure is reported.
// Pure functions over `Request` and plain values, so `bun test` covers them without a server.
import { CardSpec, type EditState } from "@hbm/spec";

/** Every way a card API call can fail. The route handlers return these, and nothing else. */
export type ApiFailure =
  | { kind: "forbidden_origin" }
  | { kind: "unsupported_media_type" }
  | { kind: "unauthorized" }
  | { kind: "invalid_json" }
  | { kind: "invalid_spec"; issues: { path: string; message: string }[] }
  /** Also the answer for a card that belongs to someone else, so ids cannot be probed. */
  | { kind: "not_found" }
  | { kind: "closed" };

const STATUS: Record<ApiFailure["kind"], number> = {
  forbidden_origin: 403,
  unsupported_media_type: 415,
  unauthorized: 401,
  invalid_json: 400,
  invalid_spec: 422,
  not_found: 404,
  closed: 409,
};

/** The status and JSON body for a failure. A `closed` card also says so as `reason`, which the builder reads. */
export function failureResponse(failure: ApiFailure): Response {
  const body = failure.kind === "closed" ? { error: "closed", reason: "closed" } : { error: failure.kind, ...("issues" in failure ? { issues: failure.issues } : {}) };
  return Response.json(body, { status: STATUS[failure.kind] });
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

export type Parsed = { ok: true; spec: CardSpec } | { ok: false; failure: ApiFailure };

/** Parse a request body into a `CardSpec`. This is where untrusted JSON becomes a typed spec. */
export async function readSpec(request: Request): Promise<Parsed> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, failure: { kind: "invalid_json" } };
  }
  const parsed = CardSpec.safeParse(body);
  if (!parsed.success) {
    return { ok: false, failure: { kind: "invalid_spec", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } };
  }
  return { ok: true, spec: parsed.data };
}
