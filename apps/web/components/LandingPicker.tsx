"use client";
import Link from "next/link";
import { useState } from "react";
import { KINDS, defaultPicks } from "../app/design/draft";
import { PackPicker } from "./PackPicker";

/** The landing page's three pick-lists. The button carries the picks to /design in the query string. */
export function LandingPicker() {
  const [picks, setPicks] = useState<Record<string, string>>(defaultPicks);
  const query = new URLSearchParams(Object.fromEntries(KINDS.map((kind) => [kind, picks[kind] ?? ""])));
  return (
    <>
      <div className="pickers pickers-row">
        {KINDS.map((kind) => (
          <PackPicker key={kind} kind={kind} group="landing" value={picks[kind] ?? ""} onChange={(id) => setPicks({ ...picks, [kind]: id })} />
        ))}
      </div>
      <p className="cta">
        <Link href={`/design?${query}`} className="btn btn-pink btn-big">
          Design your card
        </Link>
      </p>
    </>
  );
}
