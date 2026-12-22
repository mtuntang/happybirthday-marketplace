// Email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email). Three environment variables:
//   RESEND_API_KEY   the API key
//   EMAIL_FROM       the sender, on a domain verified at Resend: `Pixel Party <hello@playpixelparty.com>`
//   EMAIL_API_BASE   optional: send to this URL, which is how tests use a local fake

export type Mail = { to: string; subject: string; text: string };
export type SendMail = (mail: Mail) => Promise<void>;

/**
 * How this process sends email, or null when it cannot. Without a key, development prints the mail to the
 * terminal. Production does not: a reset link in the logs would let anyone who reads them take the account.
 */
export function mailer(env: Record<string, string | undefined> = process.env): SendMail | null {
  const get = (name: string) => env[name]?.trim() || undefined;
  const [key, from, base] = [get("RESEND_API_KEY"), get("EMAIL_FROM"), get("EMAIL_API_BASE") ?? "https://api.resend.com"];
  if (!key || !from) return env.NODE_ENV === "production" ? null : async (mail) => console.log(`[mail to ${mail.to}] ${mail.subject}\n${mail.text}`);
  return async (mail) => {
    const res = await fetch(new URL("/emails", base), {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`email API answered ${res.status}`);
  };
}
