"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Preview } from "../app/design/Preview";
import { KINDS, activePacks, defaultPicks, textDraft, type Picks, type Words } from "../app/design/draft";
import { Castle } from "./Castle";
import { DeviceFrame, DeviceSwitch, type Device } from "./DeviceFrame";
import { MakeItTheirs } from "./MakeItTheirs";
import { PackPicker } from "./PackPicker";

type EngineWindow = Window & { HB?: { ui?: { openCard?: () => void } } };

const name = (kind: (typeof KINDS)[number], id: string) => activePacks(kind).find((p) => p.id === id)?.name ?? id;

/**
 * The landing page as an overworld map: a title screen, then a path across one island per pack list, ending at
 * the castle. The real card plays in the level window beside it and changes with every pick.
 */
export function Overworld() {
  const [picks, setPicks] = useState<Picks>(defaultPicks);
  // Islands the visitor has picked on. Their stretch of path lights up and their node turns gold.
  const [visited, setVisited] = useState<ReadonlySet<string>>(new Set());
  // The level window plays on a desktop screen, or a phone's on a phone: a small screen has no room for the monitor.
  const [device, setDevice] = useState<Device>("desktop");
  useEffect(() => {
    if (matchMedia("(max-width: 560px)").matches) setDevice("phone");
  }, []);
  const [text, setText] = useState<Words>({ name: "", message: "" });
  // The card is always valid: a field that fails validation is blank in it and explained under its input.
  const { draft, errors } = textDraft(picks, text);
  const query = new URLSearchParams(Object.fromEntries(KINDS.map((kind) => [kind, picks[kind]])));
  if (draft.recipient.name) query.set("name", draft.recipient.name);
  if (draft.message.body) query.set("message", draft.message.body);
  const design = `/design?${query}`;
  // The engine only shows the message on the wish card, after the candles go out. Open it for the visitor, in the card on screen.
  const levelWindow = useRef<HTMLElement>(null);
  const openWishCard = () => {
    const frame = levelWindow.current?.querySelector<HTMLIFrameElement>("iframe.preview-frame:not(.preview-next)");
    (frame?.contentWindow as EngineWindow | null | undefined)?.HB?.ui?.openCard?.();
  };
  const level = KINDS.map((kind) => name(kind, picks[kind])).join(" · ");

  return (
    <main className="overworld">
      {/* The level window sticks while the title and the map scroll past, and stops before the castle. */}
      <div className="world">
      <section className="title-screen" aria-labelledby="logo">
        <h1 id="logo" className="logo">
          <span>Pixel</span> <span>Party</span>
        </h1>
        <p className="tagline">A greeting card they get to play. Blow out the candles, find the goals, unlock your letter.</p>
        <div className="start-row">
          <Link href={design} className="btn btn-big btn-gold start-btn">
            Design your card
          </Link>
          <p className="coin">
            <span className="coin-face" aria-hidden />1 credit = $5 CAD
          </p>
        </div>
      </section>

      <aside className="level-window" ref={levelWindow} data-device={device} aria-label="Your card, playing">
        <p className="level-bar">
          <span>Level preview</span> <span className="level-name">{level}</span>
        </p>
        <DeviceSwitch device={device} onChange={setDevice} />
        <DeviceFrame device={device}>
          <Preview spec={draft} mode="party" onMode={() => {}} bare />
        </DeviceFrame>
      </aside>

      <section className="map" aria-labelledby="map-title">
        <h2 id="map-title" className="map-title">
          Choose your world
        </h2>
        <ol className="trail">
          {KINDS.map((kind) => (
            <li key={kind} className="island" data-visited={visited.has(kind) ? "" : undefined}>
              <PackPicker
                kind={kind}
                group="landing"
                value={picks[kind]}
                onChange={(id) => {
                  setPicks({ ...picks, [kind]: id });
                  setVisited(new Set(visited).add(kind));
                }}
              />
            </li>
          ))}
          <li className="island" data-visited={visited.has("text") ? "" : undefined}>
            <MakeItTheirs
              text={text}
              errors={errors}
              onChange={(next) => {
                setText(next);
                setVisited(new Set(visited).add("text"));
              }}
              onWishCard={openWishCard}
            />
          </li>
        </ol>
      </section>
      </div>

      <section className="castle-gate" aria-labelledby="gate-title">
        <Castle />
        <div className="gate-copy">
          <h2 id="gate-title" className="gate-title">
            Your card awaits
          </h2>
          <ul className="gate-terms">
            <li>Pay once: $5 CAD.</li>
            <li>One link that never expires.</li>
            <li>Edit for 7 days after you pay.</li>
          </ul>
          <Link href={design} className="btn btn-big btn-pink">
            Design your card
          </Link>
        </div>
      </section>
    </main>
  );
}
