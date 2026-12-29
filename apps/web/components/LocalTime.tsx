"use client";
import { useSyncExternalStore } from "react";
import { formatDate } from "../lib/dates";

const never = () => () => {};

/** A date in the reader's time zone. The server cannot know that zone, so its HTML says UTC until the page is live. */
export function LocalTime({ iso, time = false, short = false }: { iso: string; time?: boolean; short?: boolean }) {
  const at = new Date(iso);
  const text = useSyncExternalStore(never, () => formatDate(at, { time, short }), () => (short ? `${formatDate(at, { short, timeZone: "UTC" })} UTC` : formatDate(at, { time, timeZone: "UTC" })));
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
