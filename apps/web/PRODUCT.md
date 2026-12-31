# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Buyers: someone sending a card to a person they care about, for a birthday, Christmas or an anniversary. Often on a phone.

Recipients: whoever opens the card's link.

## Product Purpose

Pixel Party lets a buyer design a personal card, watch it play before paying, pay once, and share a link that never expires. Success means the buyer sends a card they're proud of and the recipient plays it to the end.

## Positioning

The card is a small game, not a static e-card. The recipient presses start, blows out the candles, finds 7 goals and unlocks a reward: a letter, or photos and short clips they can keep, optionally behind a password or an opening date. Every card is drawn and animated in pixel art by the same engine. There are 27 occasion × scenery × character combinations.

## Operating Context

- The buyer picks an occasion (birthday, Christmas, anniversary), a scenery (meadow, snowy night, beach sunset) and a character (pup, cat, bunny).
- They add a name, a message, an optional line their pet says as the party starts, an optional lock and a reward in the builder, and the card plays live beside the form.
- They pay once through Stripe Checkout, $8 CAD in Canada and $7 USD everywhere else, then share the permanent `/c/<slug>` link.
- The dashboard lists their cards and orders.

## Capabilities and Constraints

- Price: $8 CAD for a buyer in Canada, $7 USD for everyone else, paid once. The server picks it from the visitor's country, and the landing page, the builder, Stripe and the dashboard all show that one price.
- After payment the buyer can edit the card for 7 days, and the link is permanent.
- A full refund takes the card's link down.
- Drafts are saved in the browser when the buyer is signed out, and to their account when signed in. Photos and clips need an account: picking them saves the draft for the buyer.
- A buyer picks a video of up to 1 minute and chooses up to 15 seconds of it. The browser cuts and shrinks that part to a small MP4 before uploading it, and the location and other tags in the original never leave the buyer's device.
- Cards render in the engine at `public/play/`, an iframe on the site. Text drawn on the canvas is limited to the pixel font's glyphs: letters, digits, some punctuation and the emoji of one picture sheet (an emoji takes the room of 3 letters).

## Brand Commitments

- Name: Pixel Party.
- The pixel-art identity is binding for the whole website (landing page, builder, dashboard), not only the cards. The site keeps the engine's pixel world and pushes it further.
- The engine's palette and the Press Start 2P lettering are the incumbent identity.

## Evidence on Hand

- The engine itself and all 27 playable combinations.
- 9 pack thumbnails at `public/thumbs/`, generated from the engine's own art by `bun run thumbs`.
- No testimonials, customer counts, reviews or press exist. Never fabricate them.

## Product Principles

- Show the card playing; don't describe it.
- The buyer sees exactly what the recipient will get before paying.
- One price, one payment, one permanent link, with no upsells.
- Delight lives in the card's moments: candles, goals, the reward.

## Accessibility & Inclusion

- Phone controls are at least 44 × 44 CSS px.
- Text meets WCAG AA contrast.
- Motion respects `prefers-reduced-motion`.
