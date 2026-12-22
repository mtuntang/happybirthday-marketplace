import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { betterAuth } from "better-auth";
import { ipAddressOptions } from "./client-ip";
import { db } from "./db";

// Setup follows https://www.better-auth.com/docs/installation and
// https://www.better-auth.com/docs/integrations/next. `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`
// come from the environment (see .env.example), which Better Auth reads itself.
export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: { enabled: true },
  rateLimit: { storage: "database" }, // the default counts in one process's memory, so each server would allow its own share of guesses
  // The rate limiter keys on client IP. Trust only the header `TRUSTED_IP_HEADER` names (see client-ip.ts).
  advanced: { ipAddress: ipAddressOptions(process.env) },
  plugins: [nextCookies()], // must be the last plugin
});
