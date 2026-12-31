"use client";
import Link from "next/link";
import { useState } from "react";
import type { Price } from "@hbm/spec";
import { Preview, type Screen, type ScreenRequest } from "../app/design/Preview";
import { KINDS, defaultPicks, textDraft, type Picks, type Words } from "../app/design/draft";
import { Castle } from "./Castle";
import { MakeItTheirs } from "./MakeItTheirs";
import { formatMoney } from "../lib/dashboard";
import { PackPicker } from "./PackPicker";
import { RewardPicker } from "./RewardPicker";
import { withSampleReward, type RewardChoice } from "../lib/sample-reward";

/** `price` is worked out on the server from the visitor's country. */
export function Overworld({ price }: { price: Price }) {
  const cost = formatMoney(price.amountCents, price.currency);
  // What the visitor picked here. The demo shows the defaults for the rest, but only a real pick goes to the builder: the defaults would overwrite a draft already started there.
  const [chosen, setChosen] = useState<Partial<Picks>>({});
  const picks: Picks = { ...defaultPicks(), ...chosen };
  const [text, setText] = useState<Words>({ name: "", message: "" });
  // The card is always valid: a field that fails validation is blank in it and explained under its input.
  const { draft, errors } = textDraft(picks, text);
  // `via=home` keeps a query in the link when nothing was picked: the builder reads the words after `#` only next to one.
  const query = new URLSearchParams({ via: "home", ...chosen });
  // Keep personal text out of server and prefetch logs. The builder clears this fragment on load.
  const words = new URLSearchParams();
  if (draft.recipient.name) words.set("name", draft.recipient.name);
  if (draft.message.body) words.set("message", draft.message.body);
  const design = `/design?${query}${words.size ? "#" + words : ""}`;
  // The demo plays `draft` with a sample reward. `draft` itself, which the link above is built from, never holds one.
  const [reward, setReward] = useState<RewardChoice>("collage");
  const demo = withSampleReward(draft, reward);
  const [request, setRequest] = useState<ScreenRequest>({ id: 0, screen: "party" });
  const show = (screen: Screen) => setRequest((last) => ({ id: last.id + 1, screen }));

  return (
    <main className="overworld">
      {/* The level window sticks while the title and the map scroll past, and stops before the castle. */}
      <div className="world">
      <section className="title-screen" aria-labelledby="logo">
        <h1 id="logo" className="logo">
          <span>Pixel</span> <span>Party</span>
        </h1>
        <p className="tagline">A greeting card they get to play. Blow out the candles to read a wish. Finish the games to unlock a letter, or photos and short clips they can keep.</p>
        <div className="start-row">
          <Link href={design} className="btn btn-big btn-gold start-btn">
            Design your card
          </Link>
          <p className="coin">
            <span className="coin-face" aria-hidden />1 credit = {cost}
          </p>
        </div>
        <a href="#map-title" className="try-demo">Try your own message ↓</a>
      </section>

      <Preview spec={demo} mode="party" onMode={() => {}} bare request={request} />

      <section className="map" aria-labelledby="map-title">
        <h2 id="map-title" className="map-title">
          Make it theirs
        </h2>
        <MakeItTheirs
          text={text}
          errors={errors}
          onChange={setText}
          onWishCard={() => show("wish")}
        />
        <div className="demo-picks">
          {KINDS.map((kind) => (
            <PackPicker
              key={kind}
              kind={kind}
              group="landing"
              value={picks[kind]}
              onChange={(id) => setChosen({ ...chosen, [kind]: id })}
            />
          ))}
          <RewardPicker
            value={reward}
            onChoose={(choice) => {
              setReward(choice);
              show("reward");
            }}
          />
        </div>
        <p className="demo-next">In the builder you write your own letter, or add your own photos and short videos, for them to unlock and keep.</p>
        <Link href={design} className="btn btn-gold">Continue with this card</Link>
      </section>
      </div>

      <section className="castle-gate" aria-labelledby="gate-title">
        <Castle />
        <div className="gate-copy">
          <h2 id="gate-title" className="gate-title">
            Your card awaits
          </h2>
          <ul className="gate-terms">
            <li>Pay once: {cost}.</li>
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
