# Things say where they are held: `grip`, `carry` and `muzzle` in NSWP-17

**State: approved as written (the orchestrator, 2026-12-01), with three notes folded in below; step 1 built.** Piece B of the kit's turn at things held
(docs/backlog/how-things-are-held.md, "The kit's turn"; the names as given there: `grip`, `carry`, `muzzle`). Piece A
(built, with this plan) draws a held thing in the Docent's palm by a grip *worked out* from what an item already
says; this is how an item comes to *say* it.

Read for it, not copied: the playground's own (`src/held.ts`, `src/range/items/dart-blaster.json`, the café's mug,
`src/docent/rig.ts`; D150, D152, D153 in its `docs/DECISIONS.md`, at nswp-agents `agents/playground` 7377f44), and
the artist's `assets/hands/HOLDING.md` (bitportal-art 552b432).

## What an item says, in its note

Three new tags, each optional, in the kind 37303 note beside `size`, `collider` and `aim`. Every point and way is in
the item's own space as it is drawn, as `aim` already is: **metres from the middle of its base, its front toward
-z, +y up.** Numbers are written as `aim`'s are: three to a string, space apart, at most three decimals.

### `grip`: where a hand takes it

```
["grip", "<at x y z>", "<palm x y z>", "<fingers x y z>", "<close>", "closed=<0..1>", "trigger=<x y z>"]
```

- **`at`**: where the middle of the palm goes (the artist's palm node: on the palm's face). The wrist sits back
  from it by the palm's own length, which is the body's to know (the Docent's and the visitor's hands: 0.070 m).
- **`palm`**: the way the palm faces, out of it, toward the thing. **`fingers`**: the way the fingers run. Ways
  need not be of length 1; a reader makes them so, and makes `fingers` square to `palm`. These match the artist's
  palm nodes (-Y out of the palm, -Z along the fingers) and WebXR's hand joints.
- **`close`**: how the hand closes, from a closed list: `wrap` (round a handle, a gun's grip, a pot), `pinch` (a
  card, a dart, a teacup's handle), `flat` (under a tray or a box, or cupped under another hand).
- **After the four, optional, as `key=value`** (as `sends` writes its own extras):
  - `closed=<n>`: how far the hand closes, 0 open to 1 closed, where its fingers meet the thing (D152). Left out:
    wrap 0.6, pinch 1, flat 1.
  - `trigger=<x y z>`: where the index lies along the frame to pull (D150). A grip with one takes the artist's
    `hand-trigger` clip; its `closed` left out is 0.48 (where the Docent's fingers meet the kit's blaster).
- **One grip, or two.** One is held in one hand: the right, as others are drawn (the room says nothing of which
  hand). Two take both hands; **the one further toward -x is the left hand's** (D150), the other the main hand's.
  A thing held in the left hand alone (a visitor's own, in a headset) has its grip mirrored across its middle
  (x, and the x of `palm` and `fingers`, turned over).

### `carry`: how it is carried when nothing is done with it

```
["carry", "<style>"]
```

From a closed list: `side` (hanging in one hand), `level` (upright and steady, before the body: a cup of tea),
`front` (both hands before the chest: a box, a tray), `aimed` (brought up along its `aim`), `shoulder`. One only.
**`shoulder` stays on the list** (the orchestrator): a body that can't draw it yet draws it as `side`, and
protocol/17 says so, so a maker isn't surprised.

### `muzzle`: where what it sends leaves it

```
["muzzle", "<x y z>"]
```

A point. Only an item that `sends` something has one: `aim` is a sight, not where a dart comes from (D150). A
thing sent leaves the muzzle the way the item points (-z, as held), not the middle of the holder's view.

### What D153 also named, and the kit leaves out

`length` and `height` were the playground's for guessing a gun that says neither (its things have no box). Every
item here says its `size`, and piece A's guess reads it: they would say nothing new. `by: "hand" | "foot"` is the
playground's for a world's functions, not for holding.

## Limits

- At most **two** `grip` tags, one `carry`, one `muzzle`. More are not read (as `ITEM_LIMITS` caps colliders).
- Every number within **4 m** (`ITEM_LIMITS.metres`), as `aim`'s are. A point within the item's box grown by
  **0.1 m** on each side (a fist may hang just above a handle; nothing is held from across a room).
- A way not of length 0, and `palm` and `fingers` at least **30°** apart (else no hand can be turned to them).
- `closed` from 0 to 1.
- **Building a note** (`buildItem`, `nswp sign-item`): a grip, carry or muzzle out of these is refused, and nothing
  is signed, as a bad `aim` is now.

## What a reader does with one it doesn't know

- **A `carry` it doesn't know** is ignored, and the carry worked out (below), as an unknown `behavior` is now.
- **A `grip` whose `close` it doesn't know** keeps its point and ways, and closes as `wrap`: the point is what
  matters, and a newer close is most likely a kind of wrap. An unknown `key=value` after the four is ignored.
- **A `grip`, `carry` or `muzzle` out of the limits** in a note from a relay (a maker's own tool, not the kit's) is
  dropped, that tag alone, and the rest worked out: a note is never refused for it, as an `aim` out of bounds is
  read as none now.

## The worked-out fallback (piece A, as built)

What a reader does where a thing says none of it, or only some (`howHeld`, `packages/sdk/src/held.ts`):

| what it says | how it is held |
|---|---|
| no grip, an `aim` | **aimed**: the main hand round a handle under its back (a third of the way from the back on one over 0.45 m), the index along the frame toward its front, the other hand cupped flat under the first (on a long one, flat under its front) |
| no grip, wider than **0.35 m** | **front**: two flat hands under it, toward its back |
| no grip, anything else | **side**: hanging from the right hand as by a handle on its top, the fist 5 cm above it, over its middle |
| a grip or two, no `carry` | the grips as said; carried `aimed` where it has an `aim`, `front` with two grips, else `side` |
| a `carry`, no grip | the grips worked out as above; carried as said |
| no `muzzle`, it `sends` | from the middle of its front, at 0.7 of its height (D153) |

Its box is from its colliders, else its `size` about the middle of its base. Every reader that draws a held thing
uses the same rule, so a thing that says nothing looks the same in every world.

## What the checker says of a thing that is guessing

- **`nswp make-item`** writes a description that says no grip (it can't know where a hand goes), and says so on its
  last line, with what a reader will do: "held by a guess: hanging from one hand as by a handle on its top. Add
  `grip` (and `carry`) where it is held otherwise."
- **`nswp sign-item`** signs a holdable thing that says no grip, and warns, for each: "`<title>` says no grip: held
  by a guess (side | aimed | front)". It never refuses for it: most things are held well enough by the guess
  (boxes, crates, a lantern by its handle), and a maker may say it later.
- **A world's own things** (a box, a kettle, in its own data) take the same words, as `seat` and `facing` will;
  `npm run check` warns of a portable thing that says no grip, once the kit has portable things of a world's own.

## Vectors, from the generator

`scripts/generate-vectors.ts` gains cases in `vectors/items.json` (its own section, `held`), checked by
`npm run vectors:check`: a note with one grip, two, with `closed` and `trigger`, a `carry` of each style, a
`muzzle`; and the readings of each refused or ignored case above (two grips' left hand by -x; an unknown carry; an
unknown close as wrap; a grip out of the box dropped). And piece A's guess for each of the six starter items, so
any engine's reader works it out the same.

## The six starter items, by the guess alone (what the live sites will show until they are signed again)

They and the hats are signed by the publisher key, so they say no grip until the owner signs them again. Measured
from their shapes as made (`scripts/make-items.mjs`, `scripts/blaster-model.mjs`):

| item | the guess | looks | what it should say when signed again |
|---|---|---|---|
| **Brass lantern** | side, the fist 5 cm above its top | **right, nearly**: its iron handle is its top (a bar at 0.397 m), so the fist is just above the bar | `grip` on the bar: `0 0.397 0`, palm `-1 0 0`, fingers `0 -1 0`, `wrap`; `side` |
| **Dart blaster** | aimed, the right hand round a handle under its back, the left cupped under | **close**: its grip, raked back, is under its back (its middle 0.108 m back of the base's middle, 0.05 up); the guess's palm 1.5 cm ahead of it and on its middle, not its side | `grip` round its grip with the trigger in its guard (`0.0225 0.056 0.108`, palm `-1 0 0`, fingers `0 -0.35 -1`, `wrap`, `trigger=0 0.092 0.053`), a second `flat` under it; `aimed`; `muzzle` `0 0.141 -0.153` |
| **Tin mug** | side, the fist above its rim | **wrong**: a mug hanging under a fist from nothing. The artist's measure: the Docent's hand is wider than the mug is tall, so it is pinched by its handle (at +x, 0.071 m out), as a teacup | `grip` on the handle, `pinch`; `level` |
| **Old book** | side, the fist above its top edge | **wrong**: hanging from nothing | `grip` round its spine (at -x), palm on the spine, fingers over the cover; `side` |
| **Paper pinwheel** | side, the fist above its wheel | **wrong**: held by the paper; a pinwheel is held by its stick, low | `grip` round the stick at 0.08 m, fingers across it; `side` (or `level`, upright) |
| **Lantern-tree seedling** | side, the fist above its glowing tip | **wrong**: held by its tip; a pot plant is held by its pot | `grip` round the pot (0.13 m across) or `flat` under it; `level` |

So four of the six look wrong by the guess alone, and they are the ones a person holds by something other than its
top. A guess can't find a handle on a side: that is what `grip` is for.

## Open: which hand holds it (the orchestrator's note; not built)

The room says only what a visitor holds, not in which hand. Others always draw it in the right hand; a
left-handed visitor's own thing is mirrored across its middle. If which hand ever needs saying to a room, it is a
word the orchestrator gives first.

## A known limit: a bare hand's ray

Piece A turns a thing aimed from a tracked hand so it points along the visitor's ray, using where a Quest's Touch
controller's ray points in its grip's space (`DOCENT_RAY_IN_GRIP`, iwer's numbers). A bare tracked hand's ray runs
from elsewhere (the shoulder through the hand), so a thing held in a bare hand may point a little off where the
visitor's own copy does. Not measured now (the orchestrator); said in the owner's Quest steps.

## Names

Given (the orchestrator, rule 11): the tags `grip`, `carry`, `muzzle`; the grip's extras `closed` and `trigger`; the
closed lists `wrap`, `pinch`, `flat` and `side`, `level`, `front`, `aimed`, `shoulder`; core `ItemGrip`,
`ItemCarry`, `ITEM_CLOSES`, `ITEM_CARRIES`, `Item.grips`, `Item.carry`, `Item.muzzle`; `HowHeld.guessed`.
Proposed with step 1: `ItemClose` (the type of a close), `itemBox` (core: an item's box from its colliders or
size), `ITEM_LIMITS.grips`, `.gripReach`, `.gripApart`, the vectors' `items.json` section `held`.

### As proposed

- The tags `grip`, `carry`, `muzzle` (given); the grip's extras `closed`, `trigger` (the playground's).
- In core: `ItemGrip`, `ItemCarry`, `ITEM_CLOSES`, `ITEM_CARRIES`, `Item.grips`, `Item.carry`, `Item.muzzle`.
- The kit's `howHeld` (piece A) reading a said grip before guessing; `HowHeld.guessed` false where all of it was said.

## Step 1, as built (core, the vectors, protocol/17)

- **`buildItem`** writes `grip`, `carry` and `muzzle`, and refuses an item with any out of the limits, as it does a
  bad `aim`.
- **`parseItem`** reads them into `Item.grips` (the main hand's first: of two, the one further toward -x second),
  `Item.carry` and `Item.muzzle`. A tag out of the limits is dropped alone; an unknown close is `wrap`; an unknown
  carry is null; a word after a grip's four that it doesn't know is ignored; a muzzle on a thing that sends nothing
  is null.
- **`itemBox`** is in core, as the reader needs it for the limits. It works the box out as the kit's `heldBox`
  does; step 2 makes it the only one.
- **Vectors:** `vectors/items.json`'s `held`, from the generator: eleven notes and what is read from each.
- **protocol/17-items.md**, "Where it is held from": the tags, the lists, the limits, the reader's rules, the worked
  out table, `shoulder` drawn as `side`, which hand is not said, and what is built so far.
- **The guess's vectors** (the plan's "piece A's guess for each of the six starter items") come with step 2, when
  `howHeld` moves into core to read a said grip: the generator reads only core.

## Step 2, as built (the kit reads a said grip; the checker; the starter items ready to sign)

- **`howHeld` is core's** (`packages/core/src/held.ts`, exported again by the SDK under the same names), so every
  engine works it out the same and the vectors can hold it. It takes what the item says first: its grips (each
  closed as far as it says, else by its close, or the trigger hold where it has a trigger), its carry (else `aimed`
  with an `aim`, `front` with two grips, `side`), its muzzle (else the middle of its front at 0.7 of its height, on
  a thing that sends). `guessed` is false only where it said all of it.
- **The Docent draws by it:** a said grip goes in the palm as a worked-out one does. Carried `side` at a desk, the
  hand is turned as the grip says, the thing upright; a little of the forearm's swing is kept only where the grip's
  fingers run down. `shoulder` is drawn as `side`.
- **The vectors:** `vectors/items.json`'s `holding`, twelve cases: the six starter items as signed now (all
  guessed), a long gun, a crate, and things that say all, some or `shoulder`.
- **The checker:** `nswp make-item` ends with a warning where a thing that can be held is held by a guess, and
  `nswp sign-item` warns for each such thing it signs: what is guessed (no grip, no carry, no muzzle on a thing that
  sends), and how it will be held. Never a refusal.
- **The six starter items' descriptions say all of it** (`scripts/make-items.mjs`, written to
  `sites/items/items.json`), ready for the owner to sign. Their models are byte for byte the same. Each, as the kit
  draws it:

  | item | grip | carry |
  |---|---|---|
  | Brass lantern | the fist round its handle's bar, the palm toward its back | `side` |
  | Old book | round its fore-edge, the fingers down | `side` |
  | Tin mug | pinched by its handle, as a teacup | `level` |
  | Lantern-tree seedling | round its pot | `level` |
  | Paper pinwheel | its stick in the fist, low | `level` |
  | Dart blaster | round its grip, the index to the trigger in its guard; the other hand cupped under | `aimed`, darts from its muzzle |

  The book is held by its fore-edge, not its spine as the table above said: a right hand hanging at the side faces
  the body, so the edge away from the body is the one it reaches.
- **Their hit boxes are said from where the kit stands them** (the middle of the base). The published ones were
  said from where the model's own points lay, so the mug's was 1.6 cm toward its handle and the pinwheel's 0.8 cm
  back from what is drawn. Fixed in the same descriptions.

### The owner's step: signing the six again (not done; his word)

What he would run, from the repository, with the publisher key (`sites/sites.json`'s `publisher`):

```
npm run build -w @nswp/cli
node packages/cli/dist/nswp.mjs sign-item sites/items/items.json --key-file <the publisher key> --out-dir sites/items
node packages/cli/dist/nswp.mjs publish sites/items/brass-lantern.event.json
```

and the same `publish` for `old-book`, `tin-mug`, `lantern-seedling`, `paper-pinwheel` and `dart-blaster`. The first
writes the six signed notes over the ones in `sites/items`, with no warnings (each says all of how it is held);
those are committed as before. Nothing else is published, and no file is served anew.

**What changes for someone who already holds one:**
- **The note is newer** (a later `created_at`, the same `d`), so its coordinate is the same: every bag that names it
  still does, and nothing is to be put in again.
- **The model's hash is the same,** so a kept model file and the Bag's kept pictures (by model hash and colours)
  still serve, and nothing is fetched again.
- **A kept note is replaced** by the newer one the next time the relays answer (a newer `created_at` replaces an
  older, never the other way), and from then on others see the thing held by its grip.
- **Its hit box** moves to where it is drawn: the mug's by 1.6 cm, the pinwheel's by 0.8 cm.

## Step 3b, as built: things sent leave from the muzzle

- **Where a thing sent leaves from** (SDK `play.ts`, `aim`): the muzzle of what is held (said, else core's worked-out
  one) on its model as drawn in the scene, taken at the moment it is sent. **Where it goes is unchanged:** toward the
  middle of the view 18 m on (where the ring is), a tap, or 18 m along the hand's ray in a headset. So it leaves the
  barrel and lands where it was aimed; a little below and to the right of the eye, it crosses the aim far off.
- **Where nothing held is drawn in the scene** (an engine that draws it itself), from beside the view or the ray as
  before.
- **The room is told where it left from** (`shot:`), so everyone sees it come out of the barrel.
## Step 3a, as built: a visitor's own held thing in a headset, by its grip

- **In the hand by its grip** (SDK `presence.ts`, `held.ts`): the thing on a palm put on the holding hand's grip
  (WebXR's grip space), as a Docent's palm goes in slice 3 (`palmOnGrip`: at the grip's middle, the fingers along its
  -Y, the palm facing its -X on a right hand and +X on a left). For a tracked hand, the grip the kit reads from the
  frame (`own-grips.ts`).
- **A thing with an aim is turned along the hand's actual ray** (`heldInPalm`, `along`), its grip's point still on the
  palm: it points where its darts go. **Anything else hangs upright** from the palm, facing the way the ray points flat.
- **In the left hand** a grip said for the right is turned over across the thing's middle (`mirroredGrip`).
- **Where the hand's grip isn't known yet,** on the ray as before.
- **The kit's held hand closes round it** (`HeldModel.hold`): on the artist's `palm` node, by the clip for its grip
  (`hand-<pose>-<side>`, held at how far the grip closes) over `hold`, in place of the trigger, grip and thumb clips;
  its controller shell isn't drawn while something is held. A hand file with no such clip (a world serving older
  hands) closes by its own `fingers-squeezed` as far. Found open while the thing is still in its palm, whatever opened
  it, it is closed round it again the next frame (`HeldModel.closed`, asked each frame; docs/backlog/hand-stuck-pointing.md,
  the owner's Quest 3S: the hand left pointing after a press).
- **The artist's newer visitor hands** are the kit's now (bitportal-art 195af75, on the owner's word of 2026-12-01:
  "Yes, ship them"; `packages/sdk/assets/hands/PROVENANCE.md`). Only the two hand files; the controller shells stay.

## Order

1. Core: the tags written by `buildItem` and read by `parseItem`, with the limits; the vectors from the generator;
   protocol/17-items.md's "Holding one" says them.
2. The kit: `howHeld` reads them; `nswp make-item` and `sign-item` say what is guessed.
3. The visitor's own held thing in a headset by its grip (the artist's visitor hands close as it says), and a thing
   sent from its `muzzle`: each its own PR.
4. The owner's step: the six starter items and the hats signed again with the grips above.
