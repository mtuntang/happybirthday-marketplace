"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-runs the server page every few seconds, for a state that is expected to change by itself. */
export function AutoRefresh({ everyMs = 3000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(timer);
  }, [router, everyMs]);
  return null;
}
