const DAY = { year: "numeric", month: "short", day: "numeric" } as const;
const TIME = { hour: "numeric", minute: "2-digit", timeZoneName: "short" } as const;

/** `Feb 20, 2027`, and with `time` also `, 6:00 p.m. PST`. In `timeZone`, or in the reader's own when it is not given. */
export const formatDate = (at: Date, { time = false, timeZone }: { time?: boolean; timeZone?: string } = {}): string =>
  new Intl.DateTimeFormat("en-CA", { ...DAY, ...(time ? TIME : {}), timeZone }).format(at);
