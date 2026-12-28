import { toNextJsHandler } from "better-auth/next-js";
import { AUTH_BODY_LIMIT, withBodyLimit } from "../../../../lib/api";
import { auth } from "../../../../lib/auth";

const handlers = toNextJsHandler(auth);
export const GET = handlers.GET;
export const POST = withBodyLimit(AUTH_BODY_LIMIT, handlers.POST);
