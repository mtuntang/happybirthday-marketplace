// A buyer who taps "Continue to checkout" signed out goes to sign-up, and payment carries on by itself when they come back.
// The way back is `/design?pay=1`, and this tab holds a marker that the first arrival uses up. The address alone starts nothing:
// a reload, Back to the sign-up page (which sends a signed-in buyer on to the same address) or an old link find no marker.

/** The address part that says "carry on to payment". */
export const PAY_PARAM = "pay";
const MARKER = "hbm:pay-after-sign-in:v1";
/** A marker older than this is a buyer who gave up, not one who is on the way back. */
const FRESH_MS = 30 * 60 * 1000;

/** Leave the marker for the way back. False when the tab cannot keep it, so the buyer taps the button again themselves. */
export function rememberToPay(now = Date.now()): boolean {
  try {
    sessionStorage.setItem(MARKER, String(now));
    return true;
  } catch {
    return false;
  }
}

/** True once for each `rememberToPay`, within `FRESH_MS`. */
export function takePayMarker(now = Date.now()): boolean {
  try {
    const set = Number(sessionStorage.getItem(MARKER));
    sessionStorage.removeItem(MARKER);
    return set > 0 && now >= set && now - set < FRESH_MS;
  } catch {
    return false;
  }
}

/** Where sign-up or sign-in sends the buyer back to: `path`, marked to carry on to payment when the tab can remember that. */
export function payNext(path: string): string {
  return rememberToPay() ? `${path}${path.includes("?") ? "&" : "?"}${PAY_PARAM}=1` : path;
}

/** Whether `next` (already checked by `safeNext`) is the way back to payment, so the sign-in pages say why the buyer is there. */
export function isPayNext(next: string): boolean {
  const url = new URL(next, "http://site.invalid");
  return url.origin === "http://site.invalid" && url.pathname === "/design" && url.searchParams.get(PAY_PARAM) === "1";
}
