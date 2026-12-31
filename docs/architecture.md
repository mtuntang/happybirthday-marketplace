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
| Builder      | `iframe /play/?preview`, spec sent with `postMessage` |
| Paid card    | `/c/<slug>`, spec embedded as `window.CARD_SPEC` |
| Tests, dev   | `/play/?spec=fixtures/<name>.json`           |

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
	wording?:  WordingId      happy | ask
	recipient: { name: FontSafe<20>, age: 1..120 | null }
	message:   { body: Text<240>, from: Text<24>, line: FontSafe<30> = "" }
	lock: {
	  opensOn:  LocalDate | null
	  password: null
	          | { match: exact,     hint, hash: uint32 }
	          | { match: forgiving, hint, hash: uint32, length: int }
	}
	reward: { kind: letter, paragraphs: string[], sign: string }
	      | { kind: collage, items: { src: AssetPath, alt, wide? }[] }   1..24 items

- `wording` picks one of the occasion's catalog `wordings`. Missing means the first one, and an
  occasion without `wordings` ignores it. It is optional with no default, so a card of another
  occasion never carries it.
- `lock` is a product type. The date and the password vary independently.
  The date changes only the lock-screen copy. The password opens the card.
- `reward` is a tagged union because each kind carries different data. A
  letter is a list of paragraphs plus a sign-off, so the builder edits it as
  separate fields and the engine needs no text parsing.
- `exact` hashes the trimmed, upper-cased answer. `forgiving` keeps letters
  only, upper-cases them, and accepts any window of `length` letters that
  hashes to `hash`, so plurals and extra words still open the card.
  `hashAnswer` in `@hbm/spec` builds both objects.
- `message.line` is the pet's first words: a speech bubble when the party
  starts, held until the goals popup opens, and again for 3 s once that popup
  is closed (`HB.game.opening` in party.js, driven by `begin()` in ui.js). It
  is optional and defaults to `""`, so cards saved before it existed still
  parse, and an empty line changes nothing on screen. The pet's own chatter
  cannot replace it while it shows, a reaction to a tap can. The landing page's
  `?attract` demo skips `begin()`, so it never says one.
- A card with no date opens as if the date has passed. A card with no password
  has no lock screen.
- `FontSafe` names contain only glyphs that the 3x5 bitmap font can draw. The
  engine drops a name that fails `font.supports`, so the builder rejects it as
  the buyer types. The font is capitals only and folds lowercase to them. It
  draws A-Z, digits, some punctuation and the letters of the Western, Central
  and Northern European languages and Turkish (Latin-1 Supplement, Latin
  Extended-A, and Romanian S and T with comma), and emoji (next item). It does
  not draw Greek or Cyrillic. `FONT_CHARS` in `packages/spec/src/font.ts` is
  the spec's list of letters, and a test in `spec.test.ts` proves it matches
  `font.js`.
- An emoji is one 11x11 colour picture with a hard edge, three letter spaces
  wide (3 * 4 - 1), standing 3 rows above and 3 below the capitals.
  `font.measure`, `extent`, `text` and the outline handle it, so a caller that
  already makes room for accents needs no change. `color` does not apply to it,
  and it scales like the letters. Limits count width: a letter is 1 and an
  emoji is 3, so a name is at most 20 wide, the first words at most 30
  (`fontWidth` in the spec, `HB.font.units` in the engine). The sender
  (`message.from`) keeps its length limit and is not checked against the font.
  - One emoji as a person sees it is one picture: a family or couple joined by
    U+200D, a flag, a keycap, a trailing U+FE0F. `HB.font.tokens` and
    `fontTokens` split a string into letters and whole emoji with one regular
    expression, which both files carry and a test compares. A character that
    has a text style and an emoji style (`♥`, `❤`, `©`) is the emoji only with
    U+FE0F after it, so `♥` stays the letter and `❤️` is the emoji.
  - The pictures are Noto Emoji at tag v2.051 (flags from its region-flags),
    made by `scripts/build-emoji.py` into `public/play/emoji/sheet.png` and an
    index of keys (`js/emoji-index.js` for the engine,
    `packages/spec/src/emoji-set.ts` for the schema). A key is the code points
    in hex without U+FE0F and, in a sequence, without skin tones: a tone falls
    back to the plain emoji. The script gives the same bytes twice. Licences:
    `public/play/emoji/LICENSE.txt`.
  - The sheet loads only for a card whose own text (name, first words, sender)
    holds an emoji: `boot.js` loads the index and the picture, from the
    engine's own origin, before any engine script runs. A card without an emoji
    downloads nothing more and draws as before. `crossOrigin` is set on the
    picture, so a copy from another origin fails to load and never taints the
    canvas that the print and the GIF are saved from. If the sheet fails to
    load, `font.supports` is false for emoji and the engine drops the name as
    it always did.
  - Places that read letters one by one leave the emoji out: the names in the
    sand (`anniversary-beach-sunset-pup`, which uses "US" when no letter is
    left), the scroll's lines (`anniversary-beach-sunset-bunny`) and file names
    (`fileSafe`, which drops them).
- Text is composed (NFC) and upper-cased one letter at a time before it is
  checked, measured or drawn: `HB.font.fold` in the engine, `foldForFont` in the
  spec. A letter whose capital is not one letter stays as it is (`ß`, not `SS`),
  so a count of characters is a count of glyphs. `ı` and `i` both draw `I`; type
  `İ` for the Turkish dotted capital. The schema stores names and opening lines
  composed. `hashAnswer` is unchanged.
- A glyph is 3 wide and 5 rows. An accent is 2 rows over the capital with one
  clear row between, and a hook (cedilla, comma, ogonek) is 1 row under it. The
  capital stays on rows 0-4 at the `y` you pass, so text with no accent is drawn
  as before. `font.extent(str, scale)` gives the rows above and below that a
  caller must leave free. The flyby banner, the speech bubble and the print
  title grow by these rows.
- `LocalDate` is a `YYYY-MM-DD` string. The card opens at local midnight for
  the recipient.

- `AssetPath` is `/assets/<AssetKey>`, our own asset route, and nothing else (see
  [Asset storage](#asset-storage)). The schema rejects `data:`, remote hosts,
  `javascript:` and path tricks with that one rule, so the engine reads `src`
  unchanged and no card can make a viewer's browser fetch a third-party URL.

### Saved cards always open

A change must never make a saved card fail. The schema reads new cards and saved cards alike, so:

- The numbers in `packages/spec/src/limits.ts` only go up. To allow less, check the smaller number where a new card or
  upload is accepted. It then applies to new ones only.
- Never remove an occasion, scenery, pet or wording. Set its `status` to `retired` in `catalog.ts`: new cards cannot pick it,
  and saved cards keep it.
- A new field is optional or has a default. Never rename or remove a field.
- After a release that adds a field, repair a fault with a new release. Older code refuses cards that have the new field.

`saved-cards.test.ts` opens a fixed set of saved cards. Add a card there for each new pack, and never change the others.

The password is a game, not access control. The engine checks an FNV-1a hash
in the browser. The 128-bit random slug in the link is the real secret.

## Packs

A pack is one choice in the catalog. Packs bring art and copy, and since the
goals moved into them, their own goals and mini games too. The engine keeps the
shared mechanics (the character's state machine, balloons, particles, input,
presents, candles). An occasion decides which goals the card has and in what
order; a character decides its signature goal (`trick`), how it walks and how it
reacts. Each occasion lists its own seven goals, some of them games it brings.
The pup's trick is the built-in `fetch`; the cat brings `pounce` and the bunny `patch`.

- **Character** (`js/packs/characters/<id>.js`): body sprites, leg poses, tail
  frames, width and height, `anchors` (head, mouth, hat, crown, shades, tail,
  legs, tap box, speech bubble, and the other points the engine hangs things
  on), the face (eyes and open mouth), `voice` lines, its `sounds` (a voice and
  an alert, as lists of oscillator notes that `audio.js` plays), and the treat
  sprite and name. The anchors replace the pup's old hardcoded offsets.
- **Occasion** (`js/packs/occasions/<id>.js`): the centerpiece with its candle
  slots (the age rule lives here), the hat the character wears, the three
  presents and what they hold, the flyer, its banner and the sound of its pass,
  the song (a melody, and optional `voices` for bass, chords and harmony), and all copy, including the lock screen's and the page's own text
  (title screen, goals intro, the stage's screen-reader label). Copy that names the character takes it as
  an argument, so one occasion works with every character.
- **Scenery** (`js/packs/sceneries/<id>.js`): the background bake function,
  ambient effects (clouds, bunting, butterflies), the sun and its click gag, the
  ground shadow and tap-spark colors, and extra palette colors. A scenery or an occasion can add `palette` keys but never redefine one,
  so sprites keep their colors. `packs.js` throws at load on a redefinition.
  Three optional members fit the party to an unusual place. `costume(ctx, actor)` repaints each pet's buffer
  (`actor`: `id`, `poses`, the `body` grid drawn, `partner`, `ox`, `oy`, `dy`, `legY`) and returns how many rows a hat moves up.
  `flyers[<occasion>]` replaces that occasion's flyer; it has the flyer's shape plus the `words` that name it, which the occasion's copy reads.
  `games[<occasion>][<goal id>]` replaces one of that occasion's games in the same way; it has the game's shape plus `prop` and `hints`.
  The Moon swaps the paper lanterns for heart satellites and Cupid's bow for a ray gun.

The engine keeps the mechanics: the character's state machine, balloons,
particles, the built-in fetch game, input, the render loop, layout, the table, present and goal
tracking, and the lock. `boot.js` loads exactly the three pack files the spec
names. Each registers one object in `HB.packs.{characters,occasions,sceneries}`,
and `packs.js` resolves them into `HB.pack.{character,occasion,scenery}`, which
the core files read.

### Goals, games and reactions

```
occasion.goals  = ["wish", "pop", "pet", "gifts", "fw", "trick", "topgun"]   // order of the goals sheet
occasion.games  = { <id>: { goal: (c, n, ground) => ({ name, desc }), create(env) => Game } }   // optional
character.trick = "fetch" | { id, goal: (n, ground) => ({ name, desc }), create(env) => Game }
character.trickHint(ground) => string
scenery.lockColors = [sky, halo, light, floor]   // palette keys or hex colors
scenery.create(env).drawStill?(ctx)   // what bake() does not hold and must go on beside the print of the saved video: flags, a floor. Never a party thing
character.gait  = { period: { walk, run }, bob: [dy per frame], legs: [pose names], speed: [pace per frame] }   // optional
character.create(env) => { update?(dt), drawFront?(ctx, t), onPet?(count) -> true replaces the default, onIdle?(), pose?(state) -> null | { body, legs?, ... } }   // optional
Game = { layout?(), update?(dt), drawBack?/drawMid?/drawFront?(ctx, t),
         click?(x, y) -> bool, next() -> [x, y] | null, progress?() -> [done, of] }
```

`packs.js` resolves the list into `HB.pack.goals` at boot and throws, naming the
pack and the id, if an id is unknown or listed twice, "trick" is not listed once, a
game is never listed, or a gait names a pose the character lacks. `party.js` rejects a
game that lacks `next()` or has a misspelt hook. An engine goal id is `wish`, `pop`,
`pet`, `gifts`, `fw` or `topgun`; `trick` stands for the character's trick, and the goal's
id is the trick's own (`fetch` for the built-in). The goals sheet and the `★ n/m` count
follow the list, so a card can have more or fewer than seven.

A Game works like a scenery. The engine calls `layout` on every resize, `update` every
step, the draw hooks in the scenery's layer order (a game draws after the scenery in each
layer), and `click` after the scenery and before the balloons and the rest; return true
when the tap was taken. A game ends its goal with `env.unlock(id)`. `next()` returns the
world point a player taps to progress, or null when the goal is done or waiting. Every goal,
built-in or not, answers it through `HB.game.next(id)`, and the plays test taps it until each
goal unlocks. A game with a count ("light 5 lanterns") may answer `progress()` with `[done, of]`;
the goals sheet then shows "2/5" on the right of the goal while it is open (`HB.game.progress(id)`, which also knows the built-in counts). A gait absent means the engine's own walk; a missing reaction hook leaves
the engine's behaviour alone. `onIdle` may return true to replace the idle move.

`env` is one frozen object shared by the scenery, every game and the character's
reactions: the scenery's members (`LW` and `SKY` getters, `LH`, `GROUND`, `REDUCED`,
`state`, `P`, `draw`, `dot`, `rand`, `pick`, `seeded`, `clamp`, `inBox`, `particles`,
`sfx`, `floatText`, `burst`, `rebake`) plus `FEET`, `TARGET`, `unlock(id)`, `say(text)`,
`hearts(x, y, n)`, `banner(text)`, the `table` and `centerpiece` layout getters, and a
read-only `hero` with `x`, `y`, `headX`, `facing`, `width`, `walkTo(x, run)` and `jump()`; see "Combos" below for `on`, `ground`, `partner`, `intent`,
`momentFound()` and the hero's `say`, `face` and `busy`.

### Combos: events, ground, a partner, intent, moments

Three packs make a card, and the interesting part is how they react to each other: the
scenery says what the ground is (its `material`), the character how it touches it, the
occasion what the party feels like. Everything below is optional data or an opt-in hook;
a pack that declares none of it plays exactly as before. Validation lives in `packs.js`
and throws at boot with the pack and the field.

**Events.** `env.on(name, fn)` (any pack runtime: scenery, game, reactions, moment) returns an
unsubscribe function. Handlers are notifications: the engine's defaults keep running (to
replace one, use the existing hooks `onPet`, `pose`). A handler that throws is logged, not fatal.

| event       | payload                                       | fires |
| ----------- | --------------------------------------------- | ----- |
| `step`      | `{ x, facing, foot, who, hop }`               | a foot lands in the walk (about every 4 px) or a hop ends; `x` is the body centre, `foot` 0/1, `who` `"hero"`/`"partner"`, `hop` true for a hopper's gait |
| `land`      | `{ x, facing, who }`                          | a jump or hop lands (a hop also emits `step`) |
| `candleOut` | `{ candle, index, all }`                      | a candle goes out; `all` on the last one |
| `giftOpen`  | `{ gift, kind, x, y }`                        | a present opens |
| `flyby`     | `{ phase, x, y, dir, roll? }`                 | `"enter"`, `"pass"` (about 15 times a second while it is over the screen; `roll` while barrel-rolling), `"exit"` |
| `pet`       | `{ count, who }`                              | after a pet; the partner has its own count |
| `tap`       | `{ x, y, took }`                              | every world tap, after routing. `took`: `"flyer"`, `"scenery"`, `"moment"`, a game id, `"balloon"`, `"candle"`, `"gift"`, `"ball"`, `"hero"`, `"partner"`, `"centerpiece"`, `"sky"`, `"ground"` |
| `idle`      | `{ seconds }`                                 | once at 60 s with no input after the title screen, then every 30 s |
| `drop`      | `{ item }`                                    | something core-dropped lands: `{ kind: "treat" \| "lid" \| "confetti" \| "item", x, y, sprite? }` (confetti: one landing in four). Items from `env.ground.drop` are passed as they are |

**Ground.** A scenery declares `material` (data; shape in `meadow.js`'s header). Core reads only that:
`prints` leave footprints on each `step` and a pair on each `land` (drawn between the scenery and the
characters; they fade over `printFadeS`; `"wash"` prints go in half a second when the scenery calls
`env.ground.clearPrints(xFrom, xTo)`), `fall` decides what treats, present lids, confetti and dropped items
do on landing (`"land"` stops dead, which is today's; `bounce`, `sink` into the ground 2 px, `roll` and slow down),
`smoke` shapes what blown-out candles give off (`fluff`, `flake`, `drift`, or the engine's grey `smoke`),
and `sound` puts one low-pass filter and a level between the master gain and the speakers (set once, when the audio
context is made). A scenery with no material gets
`HB.DEFAULT_MATERIAL`, which is today's behaviour. `env.ground` is
`{ material, dig(x), drop({ sprite, x, y, vx, vy, life?, swaps?, kind? }), print(x, facing), clearPrints(a, b) }`.
`dig(x)` kicks up a spray in the material's colours, plays a thump, calls `material.dig(env, x)` and returns its
`{ sprite, name, sound? }` or null; what to do with the loot (drop it, carry it) is the caller's. `drop(item)`
returns a live item (`x`, `y`, `landed`, `remove()`); at most 40 live at once.

**Partner.** An occasion with `partner: true` gets a second animal of the same character, drawn through the
hero's path with a coat swap (`character.partnerCoat`, `{ paletteKey: paletteKey }`; absent = `HB.DEFAULT_PARTNER_COAT`),
an optional `occasion.partnerHat = { sprite, anchor }` and optional lines in `character.voice.partner = { idle, pet, hello }`.
It walks in from the left edge when the title screen closes, wanders near the hero, faces it when idle, and
naps when the hero does. It has the engine's own poses only. Taps go to the hero first; a tap that reaches the partner
gives hearts and a `pet` event with `who: "partner"`, nothing else, and does not count toward the pet goal.
`env.partner` is null without the flag, else `{ x, y, headX, facing, state, present, width, walkTo(x, run), jump(), say(text, secs), face(dir), busy(secs) }`;
`present` turns true when it starts walking in.

**Intent.** `occasion.intent = { tone: "loud" | "cozy" | "hushed", pace }` (default `{ loud, 1 }`), read as
`env.intent`. `pace` (above 0, at most 3) scales only ambient spawning: the number of balloons, how soon they come
back, how often the automatic sparkles fire. Tone is for packs to read; the engine does nothing else with it.

**A new ground.** A scenery's `ground` and its `material.id` are the same word (`grass`, `rooftop`). The characters and
occasions keep their own art and words for each ground in tables. They read them with `HB.forGround(table, ground, where)`,
which throws and names the table when it has no row for the ground.

**Moments.** `js/packs/moments/<occasion>-<scenery>-<character>.js` may register
`HB.packs.moments["<occ>/<scen>/<char>"] = { id, hint?, create(env) }`. `boot.js` loads it after the three packs and
ignores a missing file (the 404 is expected; the tests' console watchers skip that path). `create` returns a
game-shaped runtime (`layout`, `update`, `drawBack/Mid/Front`, `click`, `next`; all optional) that runs after the
scenery and before the occasion's games in every layer and in tap routing. A moment is never a goal. Its `hint` shows once in
the hint line when `idle` fires, unless it called `env.momentFound()` first. `HB.game.moment` is `{ id, hint, next(), found() }` or null.
The Moon's moments share `HB.moonKit(env, reset)` (`sceneries/moon.js`): it walks the pets to their spots, runs the act on game time,
and draws a floating pet in its suit.

**Hero choreography.** `env.hero` also has `say(text)`, `face(dir)` and `busy(seconds)`, which holds off the idle
wander, the party hop and the nap so a pack can direct the hero (treats and the ball still win; `walkTo` and `jump` work as ever).
`hide(true)` takes the hero (or `env.partner`) off the stage: not drawn, not tappable. `hide(false)` brings it back, and so does the
reward's print, so a pack that hides a pet checks `away` and ends its act when the pet has returned without it.

Anything the engine adds on top of today's behaviour (prints, the partner's wandering, material smoke, dig sprays)
draws its randomness from a seeded stream, never `Math.random`, so an untouched card plays the same way twice.

Two rules keep the seams honest. `packages/spec/src/catalog.ts` is the only list
of packs, and the schema's enums derive from it. A test checks that every catalog
id has a file and every file is in the catalog. A second test fails if
`index.html`, `party.js`, `lock.js`, `ui.js`, `audio.js`, `boot.js` or `packs.js`
mention a pack's id or content, comments included. The page's static text is
neutral and `ui.js` words it from the occasion pack at load.

The catalog today:

| Kind      | Id            | Name        | What it is                                                         |
| --------- | ------------- | ----------- | ------------------------------------------------------------------ |
| character | `pup`         | Pup         | A peach puppy with droopy ears. It fetches a ball, a snowball, a beach ball or a little star.                     |
| character | `cat`         | Cat         | A lilac cat that stalks a butterfly, a jingle bell at Christmas in the meadow, a snowflake, a sea bubble or a comet. |
| character | `bunny`       | Bunny       | A white bunny with a bent ear and gold bell. Plant carrots in grass, pot them on a rooftop, or dig them out of snow, dry sand or moondust. Every third carrot earns a binky. |
| occasion  | `birthday`    | Birthday    | A strawberry shortcake with candles, a party hat, the jet flyby, "Happy Birthday". |
| occasion  | `christmas`   | Christmas   | A snow-dusted Yule log. Decorate a tree and build a snowman. At the beach, use shells and a starfish on the tree and build a sand pal. |
| occasion  | `anniversary` | Anniversary | A three-tier heart cake with candles for the years together, a gold heart tiara, five paper lanterns and a milkshake with two straws. |
| occasion  | `valentines`  | Valentine's | A heart-shaped chocolate box with four candles at any age, a mailbox of love letters, Cupid's bow and a flying letter. Worded as a greeting or as a question. |
| scenery   | `meadow`      | Meadow      | A bright day with clouds, bunting, butterflies and a ticklish sun. |
| scenery   | `snowy-night` | Snowy night | An indigo sky with stars, falling snow, mountain ridges and an ivory crescent moon. |
| scenery   | `beach-sunset` | Beach sunset | A peach-to-violet sky, a shy sun on the horizon, a shimmering sea, palms, gulls and waves. Tap the sun three times: it sets and a dolphin leaps. |
| scenery   | `city-rooftop` | City rooftop | A wooden deck at dusk with animal neighbors in their windows, a ferris wheel, a train, a sleepy water tower and a whale blimp. No sun or moon. Greet all six neighbors and the tall tower lights up. |
| scenery   | `moon`        | The Moon    | A turning Earth over a violet moonscape with a gold lander, a waving flag, a rover and two aliens in craters. The pets wear space suits, and a rocket replaces the jet, the biplane and the winged letter. Greet all four residents and stars fall. |

Every combination shares the reward flow and has its own hidden moment. Game instructions and sprites use the selected scenery’s ground material. `tests/e2e/packs.spec.ts` plays all 60 of
them and freezes the party and flyby of 59 (parity pins the other), and one lock per occasion and scenery.
`bun scripts/contact-sheet.ts` tiles combinations for review. One sheet of all 60
would be about 29,000 px tall, so `PACK=<id>` tiles only those that use one pack.
`tests/e2e/surprises.spec.ts` plays the 15 Valentine's moments and the city-rooftop and Moon moments of the birthday, Christmas and anniversary cards to the end. The sheets
for the third pack of each kind are `docs/screens/contact-sheet-<id>.png`, and
`docs/screens/contact-sheet.png` shows the original two packs of each kind.

An occasion's age field counts what the occasion counts: candles on a birthday, years
together on an anniversary. A catalog entry may carry `ageLabel` for the builder's label
when "Age" reads oddly, or `ageLabel: null` when the occasion has no use for an age, and the
builder then hides the field. An entry may also list `wordings` (`{ id, name, hint }`, the
default first), which the builder offers as a choice and the pack reads from `HB.spec.wording`.

A pack is `active` or `retired`. A retired pack leaves the builder but keeps
rendering. Old links depend on that rule, so packs are never deleted.

### The film: the party as frame i of n

`HB.game.film(n, skip)` (party.js, section 9) draws THIS party, as the player left it (opened presents, blown or lit candles,
hats worn, the partner and the occasion's props), as the `n` frames of a loop at 100 ms. Frame `n` is frame 0, so there is no seam to
hide: the reward's moving print (`print.js`, `moving`) is made of it. It draws on a canvas of its own and puts back every field it
set, so the live party is unchanged by it.

A pack takes part through two things, and nothing in the core names a pack:
- `env.beat(rate, cycle, clock = state.t)` is how an animation reads time. In live play it is `clock * rate`. In a film it is the same
  animation going round a whole number of times in `n` frames, the nearest whole number to its live speed (`cycle` is one whole round:
  2 for a flicker that is on and off, `env.TAU` for a sine, a period in px for something that crosses). Something that would have to
  race to come round once (more than 4 times its live pace) stands still. `env.film` is `null` live, else `{ i, n, phase, span }`.
- An optional `film(on)` on a scenery (also a game, a moment or a character's reactions) lays out what keeps its own state, such as
  flakes and petals, for the current frame while `on` is true, and puts it back when `on` is false. `env.faller` does it for
  things that fall: they fall in whole stretches, out of sight at both ends, at about their live pace.

What a film shows: the pets on their spots, wagging, breathing and blinking on whole cycles; balloons rising through the whole
height (or bobbing, when the loop is too short for a pace near their own); flames and lights; whatever the packs animate through
`beat`. What it leaves out: words, bubbles, counters, sparks, confetti, fireworks, the flyby, the pets' tricks and hops, and anything
that crosses the scene more slowly than a loop can hold (a flock, a train in a short loop, the satellite). Anything a pack animates
without `beat` stands still.

## The builder

`apps/web` is a Next.js App Router app around the engine. On `/`, visitors can pick packs,
switch the live demo between desktop and phone, and preview a personal wish. The link to
`/design` carries pack IDs in its query and the greeting in its fragment. The builder reads
both once and removes them from the URL. The engine stays in `public/play/`, and Next
serves it at `/play/` with the trailing slash, because the engine loads its scripts by relative
path. `next.config.ts` turns off Next's trailing-slash redirect and rewrites `/play/` to
`/play/index.html`, and `proxy.ts` redirects `/play` to `/play/`. `proxy.ts` also runs before Next decodes
any dynamic segment, so a path with a bad `%` escape (`/assets/%zz`) is a plain 400 and never a 500.

The builder's state is one `CardSpec` and a reducer, `draftReducer` in
`apps/web/app/design/draft.ts`. The reducer and its helpers are pure, so `bun test` covers them.
The form never stores the password the buyer types. It turns the answer into `{hash, length?}`
with `hashAnswer` as they type, and the draft keeps only that and the hint.

Two boundaries run through `parseCardSpec`:

- `localStorage` (`hbm:draft:v1`) is untrusted. A draft that is missing, corrupt, outdated, or
  not editable here (a collage reward, a retired pack) falls back to the default draft. A collage
  needs a card id, so it never lives in `localStorage`.
- A spec reaches the preview only if it parses. Otherwise the form shows an error on each bad
  field and the preview keeps the last valid card. The name field says which character the pixel
  font cannot draw.

The preview is `<iframe src="/play/?preview">`. When the engine posts `hb:ready`, the builder
answers with `hb:spec`. A valid change, debounced by 400 ms, changes the iframe's `key`, which
reloads the engine with the new spec. "Party" sends the same spec with `lock.password: null`, so
the buyer sees the party without typing the password.

The landing page (`/`) plays the same preview in `?preview&attract` and lets the visitor choose the
reward (`components/RewardPicker.tsx`). The demo card is the visitor's valid draft plus the sample
reward from `lib/sample-reward.ts`: `withSampleReward` attaches it after validation, because the
schema refuses the `/sample/...` photo paths on purpose. It goes to the preview only, never into the
`/design` link, the `localStorage` draft or a save. The page asks the engine for a screen with one
`ScreenRequest` (`wish`, `reward` or `party`, see `Preview.tsx`), and the engine's `HB.ui` answers
with `previewReward()` and `closeDialogs()`. Those two exist only when `boot.js` took the spec from
the parent window (`HB.preview`), so a card served at `/c/<slug>`, which carries `window.CARD_SPEC`,
has neither, and they never unlock a goal, play a sound or start a celebration. The photos and the
sample clip (`candles.mp4`) load when the reward is first shown, because the engine builds its items then.
Another clip is one more line in `SAMPLE_ITEMS` ending in `.mp4`.

Every option comes from `catalog.ts`, and only `active` packs are listed. A test fails when an
active pack has no thumbnail, or when two thumbnails of one kind are identical. `bun run thumbs`
renders them from the packs' own data: a headless page loads the engine's `sprites.js`, `font.js`
and the pack files, and draws only the part that tells the pack apart, at a whole-number scale into
a 384x216 PNG. A character is a close-up of its sprite, a scenery is its backdrop with no character,
and an occasion is its table, centerpiece, lit candles and hat. A new pack needs no art of its own for
its thumbnail, and the script fails when a character or centerpiece does not fit its frame.

After a pack is added, run `bun run share-pictures` too. It draws the link picture of a new occasion. It also
draws the email scene of every occasion, scenery and character in the catalog (retired packs too, because old
cards still open): an 11 second loop in `apps/web/public/mail`, made of `HB.game.film` (see "The film"). Commit the result. A test fails until it is done.
Pass part of a file name to draw one picture again: `bun run share-pictures birthday-moon-cat`.

## Persistence

`packages/db` (`@hbm/db`) holds the Prisma 6 schema for PostgreSQL 17, its
migrations, and the repository functions. The schema has the four Better Auth
core models (`User`, `Session`, `Account`, `Verification`, mapped to the
lowercase tables Better Auth expects), plus:

	Card   id, slug (unique), ownerId, spec (Json), specVersion, timestamps
	Order  id, cardId, userId, stripeSessionId (unique), amountCents,
	       currency, status (pending|paid|expired|refunded), paidAt,
	       editableUntil, receiptUrl, createdAt

`Card` has no status column. A card is live when it has an `Order` with status
`paid`. Payment state has one owner, so a refund takes the card offline with no
second flag to keep in sync.

Two constraints that Prisma cannot express sit in the first migration as raw SQL:

- A partial unique index on `Order(cardId) WHERE status = 'paid'` allows at most
  one paid order per card. The database enforces "live" has one meaning.
- A check that a paid order has `paidAt` and `editableUntil`.

Every repository function takes a Prisma client or transaction as its first
argument. `spec` crosses the boundary through `parseCardSpec` both ways. A spec
is parsed before it is written (`createDraft`, `saveSpec` throw a `ZodError` on an
invalid one) and again when it is read. The link slug is 128 random bits from
`crypto.getRandomValues`, base62-encoded to 22 characters.

| Function | Result |
| --- | --- |
| `createDraft(db, ownerId, spec)` | `{id, slug}` |
| `saveSpec(db, {cardId, ownerId, spec, now})` | `{ok:true}` or `{ok:false, reason: not_found, not_owner or closed}` |
| `getLiveCard(db, slug)` | the parsed spec, or `null` with no paid order |
| `listCards(db, ownerId, now?)` | cards, newest first, with orders and derived `editState` |
| `createPendingOrder(db, {id?, ...})` | `{ok:true, orderId}` or `{ok:false, reason: already_live or not_owner}` |
| `markOrderPaid(db, {stripeSessionId, paidAt, receiptUrl, paymentIntentId?})` | `{changed:true}` or `{changed:false, reason: not_pending or double_payment}` |
| `markOrderRefunded(db, stripeSessionId)`, `markOrderExpired(db, stripeSessionId)` | `{changed}` |

## Accounts and saved cards

`apps/web` uses Better Auth with the Prisma adapter on the `@hbm/db` client, and email and password
sign-in. The four Better Auth tables are the ones in the schema above. Pages and route handlers read
the session on the server (`auth.api.getSession`). The browser never decides who owns a card.

The card API takes a `CardSpec` as its JSON body:

	POST /api/cards       createDraft -> {id, slug}
	GET  /api/cards/:id   getOwnedCard -> {id, slug, spec, editState}, or 404
	PUT  /api/cards/:id   saveSpec -> {ok}, 404, 409 {reason: "closed"}, or 422
	DELETE /api/cards/:id deleteDraft -> {ok}, 404, or 409 {error: "has_payment" | "payment_in_progress"} (see [Deleting a draft](#deleting-a-draft))
	POST /api/cards/:id/copy copyCard -> 201 {id}, 404, 409 {error: "cannot_copy"}, or 422 {error: "upload_refused"} (see [Making a copy](#making-a-copy))

Photo uploads add two more routes under a card, described in [Asset storage](#asset-storage).

Each handler parses the body with `CardSpec.safeParse` at the boundary and answers with one of the
typed failures in `apps/web/lib/api.ts` (401, 403, 415, 400, 422, 404, 409). A card that is not yours
and a card that does not exist both give 404, so ids cannot be probed. `POST` and `PUT` also need
`Content-Type: application/json` and a same-site `Origin`, a cheap CSRF guard on top of SameSite
cookies. Better Auth's own routes have their own origin check.

The builder has two homes for a draft. Signed out, or before the first save, it is `localStorage`.
After "Save to my account" the card lives on the server: the URL becomes `/design?card=<id>`, the page
renders from the server's copy (`localStorage` is not read), and a valid change autosaves 800 ms after
the last edit. The gate is the same one the preview uses, so an invalid spec is never sent. A card
whose `editState` is `closed` opens read-only. If the window closes while the buyer is editing, the
`409` turns the form read-only.

## Serving a card at `/c/<slug>`

The route handler `apps/web/app/c/[slug]/route.ts` is the only place a card reaches the public. It
calls `getLiveCard`, which is `null` unless the card has a paid order, so a refund takes the link down
on the next request. The engine page is the engine's `index.html` with `<base href=ENGINE_BASE>` added at
the top of `<head>` and `window.CARD_SPEC` set before `boot.js`. `boot.js` prefers `CARD_SPEC` over
`?spec=`, so a query string cannot swap the card. `jsonForScript` escapes `<`, `>`, `&`, U+2028 and
U+2029, which keeps the spec from ending its own `<script>`. Responses are `private, no-store`,
`noindex` and `no-referrer`, and a dead slug gets a small pixel 404 page.

The page also carries the tags a chat app reads to show a picture for the link. Everyone in the chat sees them, so they hold
the occasion's picture (`public/share`, drawn by `bun run share-pictures`) and fixed words, and never a name, a message or a photo.

## Counting word of mouth

The card's page sends `POST /api/tally {event}` once for each browser when it is opened, when the reward opens, and when the "Make a card" link is
tapped. `Tally` keeps one number for each day and event: no card, no visitor, no address. That link also carries `via=card`. The builder
remembers it until the new card is saved, and `Card.viaCard` marks it, so a sale can be traced to word of mouth. `bun run outreach` prints the counts.

When the party starts, the page also sends `POST /api/opened {slug}`. The first one that does not come from the signed-in owner sets
`Card.openedAt`, and "My Cards" then says Opened in place of Sent. Only the time is kept, not who it was.

## Payment

	POST /api/checkout   owner only; priceFor(country) on the server, country from a request header
	                     -> expire this buyer's earlier pending sessions for the card
	                     -> Stripe Checkout Session (metadata: orderId, cardId) -> Order(pending)
	webhook              checkout.session.completed -> fulfill(sessionId)
	/checkout/success    fulfill(sessionId) -> dashboard

`fulfill` retrieves the session from Stripe. When the session is paid, it runs
one conditional update: set `status = paid`, `paidAt`, and
`editableUntil = paidAt + 7 days` where `stripeSessionId` matches and
`status = pending`. A second run updates zero rows, so the webhook and the
redirect can arrive in either order, or at once. `markOrderPaid` in `@hbm/db` is
that update. `charge.refunded` sets `status = refunded` (`markOrderRefunded`, which
only touches a paid order), and an expired Checkout Session sets `expired`
(`markOrderExpired`, which only touches a pending one).

`priceFor(country)` in `@hbm/spec` is the only source of the amount: 800 cad for `"CA"`, and 700 usd for
any other country and for `null`. The server works the country out from the request headers, so a buyer
cannot name their own price. `lib/country.ts` reads the header that the `COUNTRY_HEADER` variable names, because
each host uses its own (`x-vercel-ip-country`, `cf-ipcountry`); with it unset the country is `null`. The landing page
and the builder are server-rendered with that price and take it as a `price` prop, and `POST /api/checkout`
reads the same header itself, so the amount shown and the amount charged come from one rule and the body
carries neither. Each order stores its own `amountCents` and `currency`, so changing a price later leaves
old orders as they were. `createSession` sends `adaptive_pricing: { enabled: false }`, because Stripe would
otherwise offer a buyer their local currency instead of the one our site showed.

`POST /api/checkout` creates the Stripe session first and then the order, so the order id is
chosen up front (`createPendingOrder` takes an optional `id`) and sent to Stripe as `metadata.orderId`.
If the order cannot be written, the session is expired. `fulfill` checks that the session's
`metadata.orderId` is the order it found, so a session id from another app on the same Stripe account is ignored.

If two pending orders exist for one card and both get paid, the partial unique
index makes the second `markOrderPaid` return `{changed: false, reason: "double_payment"}`.
`fulfill` then refunds that payment intent (idempotency key `duplicate-<sessionId>`, so a retry
gets the same refund) and moves the order from `pending` to `refunded`
(`markUnusedPaymentRefunded`). Checkout makes this rare by expiring the buyer's earlier
sessions first, but two requests at once can still get past it, so the refund is the backstop.
`createPendingOrder` refuses a card the buyer does not own (`not_owner`, also for a missing card).

A payment that lands on an expired order, or whose amount or currency is not the order's, goes back the same way
(keys `late-<sessionId>` and `amount-<sessionId>`), and the success page says so, whichever of it and the webhook came first.

`Order.paymentIntentId` (unique) is saved when the payment lands, so `charge.refunded` can find its
order. A refund made before that moment finds no order, so `fulfill` asks Stripe once more right after it marks
an order paid. A partial refund leaves the card live. Only a full refund takes it down. During a dispute the card
stays live, and `charge.dispute.closed` with status `lost` takes it down.

The webhook handles `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
`checkout.session.async_payment_failed` (which expires the order, so the buyer can try again),
`checkout.session.expired`, `charge.refunded` and `charge.dispute.closed`, and answers 200 for any other event. It verifies the
signature on the raw body with the SDK's async verifier (the sync one throws under Web Crypto
runtimes such as Bun). It answers 2xx only after the database write, so any failure is retried by Stripe.
Request bodies are capped before parsing: 64 KB for our own API, 1 MB for the webhook.

## Edit window

A buyer can edit a paid card for 7 days. The deadline is stored on the order
when payment lands, because it is part of what the buyer paid for. A later
policy change does not rewrite past orders.

	editState(orders, now) ->
	  | { kind: draft }                 no paid order
	  | { kind: open, until: Date }     paid, now < until
	  | { kind: closed }                paid, now >= until

`editState` is a pure function in `@hbm/spec`, and `EDIT_WINDOW_DAYS = 7` lives
beside it. A refunded order counts as not paid, so a refunded card is a draft
again. `saveSpec` calls `editState` and returns `closed` when the window is over.

The server enforces `editState` on card saves (`saveSpec`), on asset uploads and on asset
deletes. The builder and the dashboard only display it.

## Asset storage

Collage images are bytes, so they live in a private S3-compatible bucket (Cloudflare R2 in
production, MinIO locally) and never in Postgres. `@hbm/spec` holds the pure rules and
`@hbm/storage` wraps the bucket.

	AssetKey   cards/<card uuid v4>/<uuid v4>.<jpg|png|gif|webp|mp4|webm|mov>   lower case, exactly this shape
	src        /assets/<AssetKey>                                     the only `src` the schema accepts

- `parseAssetKey` returns the branded `AssetKey` or null and never normalises, so `%2F`, `..`,
  `A.PNG` and `cards//x.png` all fail. `newAssetKey(cardId, contentType)` makes a fresh key.
- `assetPolicy` and `checkUpload({contentType, bytes, currentCount, currentVideos})` decide whether an upload is
  allowed: `image/jpeg`, `png`, `gif` or `webp` (never SVG, which can carry script), at most 5 MB
  per file, or `video/mp4`, `webm` or `quicktime` at most 25 MB, and at most 24 items per card,
  10 of them videos. The schema does not hold the video cap, so an older card still opens; the upload and the save do. The
  server cannot measure seconds, so a clip's 15 s is checked in the browser.
- `createStorage(config)` from `@hbm/storage` reads `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`,
  `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` (`storageConfigFromEnv`). `presignUpload(key,
  {contentType, contentLength})` returns a PUT URL valid for 10 minutes. `Content-Type` and
  `Content-Length` are signed headers, so a PUT with another type or size gets 403.
  `presignRead(key)` returns a GET URL valid for 5 minutes. `headAsset(key)` returns the size
  and type or null. `deleteAssets(prefix)` deletes one card's `cards/<uuid>/` prefix and refuses
  anything wider.
  `deleteAsset(key)` deletes one object and refuses anything that is not an exact `AssetKey`.
- The bucket is private and nothing is public-read. Next serves `/assets/<key>` with `presignRead`.

### Uploading and serving a photo

	POST   /api/cards/:id/assets {contentType, bytes}  -> {key, src, uploadUrl}, or 401/403/404/409/415/422
	DELETE /api/cards/:id/assets/:file                 -> {ok}, or 404, or 409 {error: "in_use"} / {reason: "closed"}
	GET    /assets/cards/<card id>/<file>              -> 302 to a 60 s presigned GET, or 404

The rules live in `apps/web/lib/uploads.ts`, which takes the database and the bucket as arguments, so
`bun test` runs it against a real Postgres and a fake bucket. The route files only read the request.

- **Upload.** Owner only, and the card must be a draft or inside its edit window (else 409). `checkUpload`
  runs against the number of photos in the *saved* card, and a refusal is a 422 with its `reason`. The
  answer is a fresh key under `cards/<this card>/` and a presigned PUT pinned to that type and length.
  The browser PUTs the bytes straight to the bucket, then adds `{src, alt}` to the spec like any other edit.
- **Saving.** `PUT /api/cards/:id` refuses a spec whose photo is under another card's prefix or repeats an earlier
  item's photo, and one whose
  photo is not in the bucket (`headAsset`). Only photos the saved card does not already show are looked up,
  so an ordinary autosave makes no bucket call. `POST /api/cards` refuses any collage: a new card owns nothing.
- **Serving.** `/assets/...` parses the raw path with `parseAssetPath`. It redirects when the card is live
  (a paid order, open to anyone with the path, as `/c/<slug>` is) or the requester owns it. Every other case
  is the same 404, and a refund closes the images with the card. The redirect is `private, no-store`.
- **Deleting.** `DELETE` refuses a photo the saved card still shows (`in_use`), so a live card never has a
  hole. It first writes the key to `Card.discardedKeys` under the lock that `saveSpec` also takes, and `saveSpec` refuses
  those keys, so a save in another tab cannot bring the photo back. The builder therefore queues a removed photo and deletes it after the first save that no longer
  shows it (`useAssetCleanup`).
- **In the browser.** `app/design/images.ts` redraws JPEG, PNG and WebP on a canvas at 1600 px at most (JPEG
  at quality 0.85), which drops EXIF, and keeps a GIF of 5 MB or less byte for byte. Larger GIFs, SVG and
  HEIC are refused with a message. Every number comes from `assetPolicy`.
- **Cutting a clip.** A buyer picks a video of up to 1 minute and 500 MB (`assetPolicy.limits.video.source*`)
  and only the part they choose is uploaded, so the bucket holds small files. The trim panel
  (`TrimPanel.tsx`) is inline in the collage editor: a looping muted preview, length buttons (5, 10 or 15 s,
  10 s recommended), a strip of frames with a draggable window that is also a keyboard slider, and two
  half-second nudge buttons. The rules (clamping, nudging, times, output size, copy or convert, the
  fallback) are pure and live in `clipTrim.ts`. `clipConvert.ts` reads the `File` in slices with Mediabunny
  (WebCodecs), cuts the part and writes H.264 (short side at most 720 px, at most 30 fps, about 2 Mbps)
  with no sound, as an MP4 with `moov` first, the picture turned upright in its pixels, and no tags
  and no creation time, so the location an iPhone records never reaches the bucket. A whole clip that is
  already small H.264 (4 MB or less, upright, at most 720 px) is copied with its sound and tags removed. HDR
  frames are drawn through a 2D canvas so they come out as SDR. Mediabunny loads only when a clip is picked.
  Where the browser cannot do this (no WebCodecs, which needs a secure origin, no H.264 encoder, a codec it
  cannot decode, or a conversion that fails), a clip of 15 s and 25 MB or less goes up whole, rewritten
  without its sound and tags when it can be copied, and anything else is told what to do.
- **CORS.** The browser PUTs to the bucket's origin, so the bucket must allow the site's origin to `PUT`
  with a `Content-Type` header. "Save video" (and "Save GIF") also fetch the photos back to draw them, so allow `GET` too.
  MinIO allows every origin by default. On R2, `bun run storage:cors --set` adds the rule for the site and checks it.
- **The reward ends with "Make a card for someone"**, a link to `/design?occasion=<this card's>` in a new tab. It carries
  nothing else about the card, and a preview hides it.
- **The reward is a photobooth print** (`play/js/print.js`). The live stage is copied behind the photos or the
  letter, so each mix of packs prints differently. A pack adds only corner stickers: `print: { stickers: [{ sprite, swaps? }] }`.
  More than four photos share the four frames and take turns, a set at a time.
  The two shape buttons, "Tall" and "Wide" (a small picture of the shape and a word), draw it in that shape on any screen:
  `HB.game.shape()` gives the party that size while the reward is open. The reward opens on Tall on every device. What the screen
  shows is what the video shows, so `layout()` keeps the print no taller than the video's room (`ROWS` in print.js).
  The reward is saved by ONE button. "Save video" (`js/video.js`) makes an MP4 of the loop of every set in the recipient's browser:
  H.264 (High, level 4.1) through the browser's own encoder, 30 frames a second, no sound, no tags, the index (`moov`) first, no
  edit list. Tall is 1080x1920 and Wide is 1920x1080. The print is drawn at a whole number of video px per world px (5 or 6), so its pixels
  stay hard. In Tall it sits between the top 250 px and the bottom 340 px, where the apps put their own buttons. Round it are the
  card's own sky and ground, and its two edges turned over beside it. The file is whole rounds of the loop, as near 15 s as they come
  and never over 60 s: the first round is drawn and encoded, and its packets are written again with new times, so a round is never
  drawn twice. The encoder first sees the last second of the round and throws it away, so the file does not open on a soft picture.
  Memory is one frame of 1080x1920 and 30 small party frames at a time. The video maker and Mediabunny
  (`js/vendor/mediabunny.js`, MPL-2.0, parts of it, built by `scripts/vendor-mediabunny.ts`, with its licence beside it) load only when
  someone saves. Whether the browser can write H.264 is asked before the first tap (`HB.canMakeVideo()`), so the button says what it will
  do: "Save video", or "Save GIF" where it cannot (`js/gif.js`, encoder in `js/vendor/gifenc.js`: a loop of every set, 4 to 15 s at
  10 frames a second). On a phone that can share files (`navigator.canShare({ files })`) the finished video makes the button say
  "Share video", which opens the phone's share menu on a fresh tap; "Save" beside it downloads the file. Anywhere else the file downloads
  when it is ready. Each shape keeps its finished file until the reward closes. The party in the loop is `HB.game.film(n)`, drawn as a true cycle
  (see "The film" under Packs), not a recording, so nothing in the loop flashes, dissolves or jumps: photos fade into each other,
  and the end of each clip fades into its start. The party's own frame `n` is its frame 0. A long film may be drawn in parts
  (`count`, `from`) when every part gets the same `filmBase()`. Nothing is stored.

Some uploads are never shown: the tab closed before the save, or before a removed photo was deleted. On a card that was
never paid, the cleanup job below takes them after 90 days. On a paid card they stay. They cannot grow without
limit: `reserveUpload` charges every presigned URL to the account when it is issued, up to `assetPolicy.accountUploadBytes` (300 MB)
plus as much again per live card, and an account can ask for 120 an hour.

### Deleting a draft

`DELETE /api/cards/:id` (`lib/delete-card.ts`, `deleteDraftCard` in `@hbm/db`) removes a card that was never paid, with its files. My Cards offers
it on drafts only, behind one question; the server decides again.

- **What stops it.** A paid or a refunded order (the payment is on record), or a payment that is going through: 409. Someone else's card and a card
  that is gone are the same 404, so asking twice is harmless.
- **Open checkout.** Every pending order of the card is closed at Stripe first (`expireSession`). A session that turns out to be paid
  settles through `fulfill` and the card stays. With no Stripe keys an open checkout keeps the card (503).
- **Atomic.** One transaction locks the card row (`FOR UPDATE`), reads its orders, and deletes the card only when none is paid, refunded or
  pending. A new order needs a share lock on the card row, so it waits and then finds no card (`createPendingOrder` answers `not_owner`).
  If one still got in, the foreign key (Restrict) refuses the delete and the transaction is undone.
- **Expired orders go with the card.** They were never charged, and an order cannot outlive its card (Restrict, and no migration for this).
- **Files.** `deleteCardFiles` (`lib/card-files.ts`) is the one place that deletes a card's stored files; the draft delete and the photo cleanup both use
  it. It runs before the commit: if the bucket fails, the card and its orders stay and the buyer can ask again.
- **An upload on its way.** An upload URL issued before the delete can still be used for 10 minutes and lands as a file under a card that no
  longer exists. Nobody can read it (no card, no access). `sweepOrphanFiles` (`lib/orphans.ts`, run by `clean:photos`) deletes the files of
  cards with no row, once the newest one is an hour old, because a card that is being copied writes its files before its row.

### Making a copy

`POST /api/cards/:id/copy` (`lib/copy-card.ts`, `createCopiedCard` in `@hbm/db`) makes a new draft in the same account from a card the buyer
owns, paid or not, open or closed: `201 {id}`, and My Cards opens it in the builder. Someone else's card and an unknown id are the same 404.

- **What is copied.** Look, words, photos and clips. **Not copied:** the name (empty), the password and the date, orders, and the opened mark.
- **Files are never shared.** Each file is copied inside the bucket (`copyAsset`) to a new key under the new card, because every card's files go with
  that card (`deleteCardFiles`). A card whose stored content cannot be read, or that shows another card's photo, is not copied (409 `cannot_copy`),
  and neither is a card with a file missing from the bucket. A damaged card that was never paid can still be deleted.
- **Upload limit.** The copied bytes count like an upload: `createCopiedCard` checks `fitsAllowance` under the same lock on the user as
  `reserveUpload`, and a copy that does not fit is refused (422 `upload_refused`) with nothing made.
- **Half way.** The files come first, then the card in one statement, so a copy that stops has no card in My Cards. Every copy of a batch is waited
  for before the files are deleted, so none lands afterwards. If the bucket is down for that too, `sweepOrphanFiles` takes them later.
- **Limit.** 20 copies an hour per account.

## How the engine is served

`next dev` serves `public/play` as it is. `bun run build` first runs `scripts/build-engine.ts`, which writes a minified copy to `public/engine/<version>/`, where `<version>` is a hash of its contents. Browsers keep those files for a year, because any change gets a new address.

- `ENGINE_BASE` (`apps/web/lib/engine.ts`) is where the engine lives: `/play/` in dev, `/engine/<version>/` in production.
- The scripts every card needs are joined into two files, one that runs before the packs and one after. `BUNDLES` lists them. A script added to `boot.js` must be added there too.
- The card page announces its packs in the HTML, so they download together instead of after `boot.js`.
- The homepage answers its demo's `hb:ready` from a small inline script, so the demo starts before React does.
- The page itself is never cached, so a refund still takes a card down at once.
- An address from an earlier build is answered with the current files and is not kept.

## Laws

What must hold in every state the app can reach. `apps/web/test/laws.test.ts` pins the moment each one used to break.

| Id | Law | Held by |
| --- | --- | --- |
| M1 | A payment ends as one live card or a full refund | `fulfill` |
| M2 | At most one paid order per card | index `Order_cardId_paid_key` |
| M3 | The server sets the price, and the amount paid is the order's | `priceFor`, `fulfill` |
| M4 | Only Stripe can confirm a payment | webhook signature, `fulfill` asks Stripe |
| M5 | A full refund takes the card down | `fulfill`, webhook |
| S1 | An order never moves backwards | trigger `Order_status_moves_forward` |
| S2 | A paid card is frozen when its edit window ends | `saveSpec`, and an upload URL never outlives the window |
| S3 | A link never changes, and one unreadable card harms only itself | `listCards` |
| S4 | A saved card never points at a missing photo | `saveSpec` and `giveUpAsset`, under one lock |
| P1 | Only its owner can see or edit an unpaid card | ownership checks |
| P2 | Photos are private unless the card is live | `assetReadUrl`. A read URL already issued lasts 60 s more |
| P3 | A sender's text never runs as code | `jsonForScript` |
| P4 | No email, name or card text in the logs | `LogFields`, checked by `tests/builder/outages.spec.ts` |
| P5 | Upload allowances hold under simultaneous requests | `reserveUpload` |

The password lock is not on the list: it is checked in the browser, so it is a game and not a secret.

How they are checked, beyond single cases:

- `payment-orders.test.ts` runs the real code and database through every order of the calls that two concurrent events
  make, for six pairs of events, and with a crash before any one call. It covers two payments on one card, no more.
- `random-lives.test.ts` plays random users and checks the laws after every step. It can find a violation and cannot prove there is none.
- `outages.spec.ts` runs the built app while Stripe, storage or email hangs.
- `LAWS_RUNS=10000` and `LAWS_FULL=1` make the first two run longer than CI does.

## Limits and timeouts

`lib/limits.ts` holds the limits: per account 30 new cards an hour, 60 saves a minute, 10 checkouts in 10 minutes, 120 uploads and 120 photo deletes an hour, 30 draft deletes and 20 copies an hour,
and per visitor 10 "Download all" an hour (by hashed IP when `TRUSTED_IP_HEADER` is set, else per card). Counts are
in the `Throttle` table, so all servers share them. Over the limit is a 429 with `Retry-After`.

A Stripe call is given up on after 8 s and tried once more, a database query after 5 s, a bucket call and an email after 10 s.

When the database restarts, requests fail for up to 15 s after it is back, because Prisma does not check a connection it used
in the last 15 s. It then recovers by itself. Stripe repeats any webhook that failed meanwhile. Do not shorten this by calling
`$disconnect` on an error: two requests doing that at once can leave the client unusable until the server restarts.

## Scheduled jobs

Nothing schedules these yet. The host should run both once a day.

- `bun run check:payments` compares the last 3 days of Stripe sessions with the orders. It only reads. It exits 1 and prints a
  line per mismatch, so the scheduler must alert on a failure.
- `bun run clean:photos --delete` deletes the photos of cards that were never paid, have no open or refunded order, and that nobody
  touched for 90 days. The card stays, with the starter letter in place of its photos. Without `--delete` it only lists them.
  The same run deletes the files of cards that no longer exist (`sweepOrphanFiles`).

## Build stages

Each stage ships as its own pull request and leaves the product working.

0. Spec-driven engine. Both original cards render from JSON specs with pixel
   parity.
1. Pack seams. Every character, occasion and scenery in the catalog renders in
   every combination: two of each at first, then a third of each (bunny,
   anniversary, beach sunset) added by pack files and catalog entries alone.
2. Next.js app with the builder at `/design`: a live iframe preview and drafts in
   `localStorage`.
3. Postgres, Prisma, and Better Auth. Saved drafts and `/c/<slug>`.
   3a (done): `@hbm/db`, the data layer with tests against a real Postgres.
   3b (done): Better Auth sign-in, the card API with ownership checks, server-saved drafts, the
   dashboard list, and the `/c/<slug>` viewer. Tests mark a card paid directly in the database.
4. (done) Stripe Checkout, `fulfill`, the edit window, and orders and receipts on the dashboard.
   Tested against a fake Stripe API (`scripts/fake-stripe/`). Not yet run against real Stripe: see
   "Test with real Stripe" in the README.
5. Collage photo uploads to object storage.
   5a (done): `@hbm/storage` and the `AssetKey`, upload policy and `src` rule in
   `@hbm/spec`.
   5b (done): the upload and delete routes, the `/assets/...` route, and the collage editor in the builder.
