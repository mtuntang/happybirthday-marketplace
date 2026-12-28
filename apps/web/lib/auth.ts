import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { betterAuth } from "better-auth";
import { after } from "next/server";
import { ipAddressOptions } from "./client-ip";
import { db } from "./db";
import { mailer } from "./mail";

const sendMail = mailer();

// Setup follows https://www.better-auth.com/docs/installation and
// https://www.better-auth.com/docs/integrations/next. `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`
// come from the environment (see .env.example), which Better Auth reads itself.
export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    revokeSessionsOnPasswordReset: true, // whoever knew the old password is signed out
    // Better Auth uses up only the link that was clicked. An older one, in a mailbox someone else has read, would still work.
    onPasswordReset: async ({ user }) => void (await db.verification.deleteMany({ where: { value: user.id, identifier: { startsWith: "reset-password:" } } })),
    // With no way to send email, the reset route answers 400 for every address instead of promising a mail.
    sendResetPassword: sendMail
      ? ({ user, url }) =>
          sendMail({
            to: user.email,
            subject: "Reset your Pixel Party password",
            text: `Someone asked to reset the password of your Pixel Party account.\n\nChoose a new one here (the link works once, for an hour):\n${url}\n\nIf it was not you, ignore this email. Nothing has changed.`,
          })
      : undefined,
  },
  rateLimit: { storage: "database" }, // the default counts in one process's memory, so each server would allow its own share of guesses
  // The rate limiter keys on client IP. Trust only the header `TRUSTED_IP_HEADER` names (see client-ip.ts).
  advanced: {
    ipAddress: ipAddressOptions(process.env),
    // Send mail after the response. Waiting for it would make a real address answer slower than an unknown one.
    backgroundTasks: { handler: (task) => after(task) },
  },
  plugins: [nextCookies()], // must be the last plugin
});
