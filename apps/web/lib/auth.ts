import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { betterAuth } from "better-auth";
import { db } from "./db";

// Setup follows https://www.better-auth.com/docs/installation and
// https://www.better-auth.com/docs/integrations/next. `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`
// come from the environment (see .env.example), which Better Auth reads itself.
export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: { enabled: true },
  plugins: [nextCookies()], // must be the last plugin
});
