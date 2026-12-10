/** The origin Stripe sends the buyer back to: the configured public one (`BETTER_AUTH_URL`, which can differ behind a proxy), else this request's own. */
export function publicOrigin(request: Request, publicUrl: string | undefined): string {
  return new URL(publicUrl || request.url).origin;
}
