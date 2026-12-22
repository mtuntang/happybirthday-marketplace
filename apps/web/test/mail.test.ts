import { afterAll, expect, test } from "bun:test";
import { mailer } from "../lib/mail";

const seen: { path: string; auth: string | null; body: unknown }[] = [];
let status = 200;
const api = Bun.serve({
  port: 0,
  async fetch(request) {
    seen.push({ path: new URL(request.url).pathname, auth: request.headers.get("authorization"), body: await request.json() });
    return Response.json({}, { status });
  },
});
afterAll(() => api.stop(true));

const env = { NODE_ENV: "production", RESEND_API_KEY: "re_test", EMAIL_FROM: "Pixel Party <hi@example.test>", EMAIL_API_BASE: `http://127.0.0.1:${api.port}` };
const mail = { to: "maya@example.test", subject: "Hi", text: "Hello" };

test("sends through the API, and a refusal is an error", async () => {
  await mailer(env)!(mail);
  expect(seen).toEqual([{ path: "/emails", auth: "Bearer re_test", body: { from: env.EMAIL_FROM, to: [mail.to], subject: "Hi", text: "Hello" } }]);
  status = 422;
  await expect(mailer(env)!(mail)).rejects.toThrow("422");
});

test("production with a missing setting has no mailer, so a reset link is never printed to the logs", () => {
  expect(mailer({ ...env, RESEND_API_KEY: "" })).toBeNull();
  expect(mailer({ ...env, EMAIL_FROM: undefined })).toBeNull();
  expect(mailer({ NODE_ENV: "development" })).not.toBeNull();
});
