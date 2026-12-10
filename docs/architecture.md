# Architecture

This document explains how the card marketplace fits together and why. The
build stages at the end track which parts exist today.

## One engine, one CardSpec per card

The pixel party (`apps/web/public/play/`) is a single engine. Every card is a
JSON document, the `CardSpec`, that the engine renders. The engine never forks
per card.

The design started from a diff. `happy-birthday-site` and its fork
`happy-birthday-shim` share `party.js`, `sprites.js`, `audio.js`, and `font.js`
byte for byte. They differ only in the unlock date, the password, the hint, the
default name, and the reward. That list is the `CardSpec`.

The rejected alternative exported a static bundle per card at purchase time.
It would store card data twice (the bucket and the database the dashboard
reads), run a different code path for preview than for the paid card, and add
a build job that can fail after payment.

The engine loads the same way in every context:

| Context      | Spec source                                 |
| ------------ | ------------------------------------------- |
| Builder      | `iframe /play?preview`, spec sent with `postMessage` |
| Paid card    | `/c/<slug>`, spec embedded as `window.CARD_SPEC` |
| Tests, dev   | `/play/?spec=<url>`                          |

With none of these, the engine renders `fixtures/demo.json`. `js/boot.js`
resolves the spec in the order `window.CARD_SPEC`, `?spec`, `postMessage`, demo.
In preview mode the engine posts `{type: "hb:ready"}` to its parent, and the
parent answers with `{type: "hb:spec", spec}`.

The iframe is the boundary that keeps the engine cheap. The engine uses
globals and DOM IDs. To re-render with a new spec, the builder reloads the
iframe. The engine never needs a teardown path.

## The CardSpec

`packages/spec` owns the schema. The server and the builder parse through it, so
the engine trusts the spec it is handed and does no validation of its own.

	v: 1
	occasion:  OccasionId     birthday | christmas | ...
	scenery:   SceneryId      meadow | snowy-night | ...
	character: CharacterId    pup | cat | ...
	recipient: { name: FontSafe<20>, age: 1..120 | null }
	message:   { body: Text<240>, from: Text<24> }
	lock: {
	  opensOn:  LocalDate | null
	  password: null
	          | { match: exact,     hint, hash: uint32 }
	          | { match: forgiving, hint, hash: uint32, length: int }
	}
	reward: { kind: letter, paragraphs: string[], sign: string }
	      | { kind: collage, items: { src, alt, wide? }[] }

- `lock` is a product type. The date and the password vary independently.
  The date changes only the lock-screen copy. The password opens the card.
- `reward` is a tagged union because each kind carries different data. A
  letter is a list of paragraphs plus a sign-off, so the builder edits it as
  separate fields and the engine needs no text parsing.
- `exact` hashes the trimmed, upper-cased answer. `forgiving` keeps letters
  only, upper-cases them, and accepts any window of `length` letters that
  hashes to `hash`, so plurals and extra words still open the card.
  `hashAnswer` in `@hbm/spec` builds both objects.
- A card with no date opens as if the date has passed. A card with no password
  has no lock screen.
- `FontSafe` names contain only glyphs that the 3x5 bitmap font can draw. The
  engine drops a name that fails `font.supports`, so the builder rejects it as
  the buyer types.
- `LocalDate` is a `YYYY-MM-DD` string. The card opens at local midnight for
  the recipient.

The password is a game, not access control. The engine checks an FNV-1a hash
in the browser. The 128-bit random slug in the link is the real secret.

## Packs

A pack is one choice in the catalog. Packs change art and copy. They never
change mechanics. The seven party goals (`wish`, `pop`, `pet`, `gifts`, `fw`,
`fetch`, `topgun`) are the same for every card. An occasion only renames them.

- **Character**: body sprites, leg poses, tail frames, anchor points (head,
  mouth, hat, shades, tail, legs), voice lines, and the treat sprite. The
  anchors replace the pup's hardcoded offsets.
- **Occasion**: the centerpiece and its candle slots, the flyer, the gift
  items, all copy, and the song.
- **Scenery**: the background bake function, ambient effects, and extra
  palette colors. A scenery can add palette keys but never redefine one, so
  sprites keep their colors.

A pack is `active` or `retired`. A retired pack leaves the builder but keeps
rendering. Old links depend on that rule, so packs are never deleted.

## Persistence

	Card   id, slug (unique), ownerId, spec, specVersion, thumbKey, timestamps
	Order  id, cardId, userId, stripeSessionId (unique), amountCents,
	       currency, status, paidAt, editableUntil, receiptUrl

`Card` has no status column. A card is live when it has an `Order` with status
`paid`. Payment state has one owner, so a refund takes the card offline with no
second flag to keep in sync.

## Payment

	POST /api/checkout   priceFor(spec) on the server -> Order(pending)
	                     -> Stripe Checkout Session (metadata: orderId, cardId)
	webhook              checkout.session.completed -> fulfill(sessionId)
	/checkout/success    fulfill(sessionId) -> dashboard

`fulfill` retrieves the session from Stripe. When the session is paid, it runs
one conditional update: set `status = paid`, `paidAt`, and
`editableUntil = paidAt + 7 days` where `stripeSessionId` matches and
`status = pending`. A second run updates zero rows, so the webhook and the
redirect can arrive in either order. `charge.refunded` sets `status = refunded`.

## Edit window

A buyer can edit a paid card for 7 days. The deadline is stored on the order
when payment lands, because it is part of what the buyer paid for. A later
policy change does not rewrite past orders.

	editState(card, now) ->
	  | { kind: draft }                 never paid
	  | { kind: open, until: Date }     paid, now < until
	  | { kind: closed }                paid, now >= until

The server enforces `editState` on card saves and asset uploads. The builder
and the dashboard only display it.

## Build stages

Each stage ships as its own pull request and leaves the product working.

0. Spec-driven engine. Both original cards render from JSON specs with pixel
   parity.
1. Pack seams. Two characters, two occasions, and two sceneries render in
   every combination.
2. Builder at `/design` with a live iframe preview and drafts in
   `localStorage`.
3. Next.js, Postgres, Prisma, and Better Auth. Saved drafts and `/c/<slug>`.
4. Stripe Checkout, `fulfill`, the edit window, and the dashboard.
5. Collage photo uploads to object storage.
