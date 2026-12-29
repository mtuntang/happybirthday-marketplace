const DAY = { year: "numeric", month: "short", day: "numeric" } as const;
const SHORT = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" } as const;
const TIME = { hour: "numeric", minute: "2-digit", timeZoneName: "short" } as const;

/** `Feb 20, 2027`, and with `time` also `, 6:00 p.m. PST`. With `short`, `Feb 20, 6:00 p.m.`, for a date a few days away. In `timeZone`, or in the reader's own when it is not given. */
export const formatDate = (at: Date, { time = false, short = false, timeZone }: { time?: boolean; short?: boolean; timeZone?: string } = {}): string =>
  new Intl.DateTimeFormat("en-CA", { ...(short ? SHORT : DAY), ...(time ? TIME : {}), timeZone }).format(at);
