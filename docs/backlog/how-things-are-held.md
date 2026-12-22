# Things say where they are held from, as a bench says where it is sat from

- **Asked:** 2026-11-30, by the owner, to the orchestrator: "Should items
  and objects in our worlds that the player or agents can move and
  interact with or have physics properties also defign where they should
  be held from? Kinda like how our bench defines where it can be sat on
  from? Like the way agents carry boxes or "tea/coffee" in our little
  tests is very awkward and does not look good. Same for how the agent
  might need to hold the dart gun or other items."
- **Who:** the playground first (the agents session, its world format and
  its body), as seats were (`seats-and-solid-things`); then the kit and
  NSWP-17 by the names below. Not briefed to build.
- **Related (2026-12-21):** [what-you-can-touch](what-you-can-touch.md): the
  mark that shows where a thing can be taken sits at its `grip`.
- **State (2026-12-08):** live in kits 0.105.0 and 0.106.0 (NSWP 761, 763, 765, 768, 770): a held thing in the
  Docent's palm, by a said grip, carry and muzzle, and in a visitor's own hand in a headset with the artist's newer
  hands. Left, the owner's: the dart blaster is signed again and published (2026-12-03); the other five starter items
  are not.
  Earlier state: **tried in the playground** (D150, 2026-11-30, on the owner's
  "Yes, try it"): the dart blaster, the mug and a box are held by their
  grips, with pictures sent to the owner. Not in the kit. **The 3D artist
  was asked for the hands the same day** (the owner, asked "Ask the 3D
  artist for those hand changes now?": "Yes, ask the artist"): a palm
  point on each hand, a trigger finger that bends alone, an opposing
  thumb, and the clips `hand-wrap`, `hand-pinch`, `hand-flat`,
  `hand-relaxed` and `hand-point`, on the Docent's hands and the
  visitor's alike. **Delivered the same day** (bitportal-art main
  dbfa8b1, its `assets/hands/HOLDING.md`); the agents session copies them
  into the playground. One thing is the owner's to say: the Docent's
  hand's size (below).

## The answer: yes, and in the thing's own data

Today an item says where it may go (`fits`: a hand, the head, the back)
and where its sight is (`aim`), but not where a hand takes hold of it or
how it is carried. So every body guesses, and a box, a cup and a dart gun
are all held the same way. A seat already says its side and height; a
thing that is held should say as much.

## Shape (names given by the orchestrator, rule 11)

- **`grip`**: where a hand takes it, in the thing's own space as it is
  drawn: a point, the way the palm faces and the way the fingers run. One
  for a thing held in one hand; a second for the other hand (a rifle's
  fore-end, the far side of a box, the far edge of a tray). Each grip
  names how the hand closes, from a short closed list: `wrap` (a handle,
  a gun's grip, a mug), `pinch` (a card, a dart), `flat` (under a tray or
  a box).
- **`carry`**: how it is carried when nothing is being done with it, from
  a short closed list: `side` (hanging in one hand), `level` (kept
  upright and steady: a cup of tea), `front` (both hands before the
  chest: a box, a tray), `aimed` (brought up along its `aim`), `shoulder`.
  A reader ignores one it doesn't know, as with `behavior`.
- **Left out, a reader works it out** from the thing's `collider` (small:
  one hand, `side`; wider than a body's reach in one hand: two hands,
  `front`), so every item made before this still works; the checker says
  which things are guessing.
- **The same words for an item (NSWP-17) and for a thing in a world's own
  data** (a box, a kettle), as `seat` and `facing` are.

## What uses it

- **A body's arms are bent to the grips by code,** the same two-bone
  solve that bends legs to a seat: agents, NPCs and other visitors' figures
  alike. A `level` thing keeps its up way up while its carrier walks and
  turns.
- **In a headset the visitor's own hand is where it is:** the item is
  brought to the hand by its grip, and the hand's model closes as the grip
  says (the artist's hands: three closed poses, wrap, pinch and flat).
- **Handing over:** a thing is offered grip-free side first, at the
  taker's hand height (the playground already reads a visitor's eye
  height, D144).
- **Agents choose by it:** two grips means both hands are busy, so no
  second item and no door handle until it is put down: a fact the rules
  can use.

## Order

1. The playground: `grip` and `carry` in its things and item files, arms
   solved to them, for the box, the mug and the dart gun; a picture before
   and after. Free.
2. The 3D artist: the Docent's and the visitor's hands in three closed
   poses.
3. The kit and NSWP-17: the two tags, the kit's own figures and held
   items, the engine side, by a version.

## What the playground's trial changed in the shape (D150)

- **`muzzle`** added: where a thing it sends leaves from. The kit's `aim`
  is a sight, not a muzzle.
- **The space is the kit's:** metres from the middle of the thing's base,
  its front toward -z.
- **A grip's point is where the palm goes;** the wrist sits back from it
  by the palm's length. A missing `palm` or `fingers` has a default.
- **Two grips:** the leftmost is the left hand's.
- **The guess** uses the world's default width (0.5 m) where a thing has
  no box; `front` needs the thing's depth to keep it off the chest.
- **A function says who does it:** `by: "hand" | "foot"`.
- **Not a rule for planning:** "both hands busy" as a gate broke an order
  and gained nothing; the body sets a thing down, does the work and takes
  it up again.
- **From the artist, when asked:** a palm reference point for each hand, a
  trigger finger that bends alone, an opposing thumb joint, and hand-pose
  clips if wanted (fist, cup, point, relaxed).

## The hands, as delivered (bitportal-art dbfa8b1; names given)

- **The palm node:** the Docent's `leftPalm` and `rightPalm` (children of
  the hand bones), the visitor's hands' `palm` (a child of `wrist`); -Y out
  of the palm, -Z the way the fingers run, as WebXR sets up a hand joint.
  Wrist to palm node: the Docent 0.084 m, the visitor 0.070 m.
- **The trigger finger** `<side>IndexProximal` (the visitor's
  `index-finger-phalanx-proximal`); **the thumb that opposes**
  `<side>ThumbMetacarpal` (`thumb-metacarpal`).
- **Clips** `hand-<pose>-<side>`: `wrap`, `pinch`, `flat`, `point`,
  `relaxed`; one second each, relaxed at 0 and closed at 1, held where the
  fingers meet the thing. The side is in the name because the Docent has
  both hands in one file.
- **Sizes:** triangles unchanged; `docent.glb` 924 to 966 KB; each
  visitor's hand 143 to 200 KB.

## The Docent's hand is about 1.4 times a human's (the owner, 2026-11-30: "Yes, reshape them")

Found by the artist against the kit's own mug and dart blaster and a
0.5 m box (palm 14 by 12.4 by 8 cm; fingers 13 cm long, 3.8 cm thick,
rooted in the middle of the palm's thickness):

- round the blaster's grip the fingers close, but the thumb goes 2.4 cm
  into the magazine's side;
- flat under a box, the fingers float 2.2 cm below it;
- the hand is wider than the mug is tall, so the mug is held by its
  handle, pinched, as a teacup;
- the arms reach 0.5 m, so the left hand can't reach the blaster's
  fore-end and cups under the right instead.

The artist's offer: root the fingers 2 cm nearer the palm's face, thin
the palm to about 6 cm, and perhaps scale the hand to about 0.85.

**Decided.** Put to the owner with the recommendation to take the fingers
and the palm first and look at pictures before deciding on the scale;
asked "Should the artist reshape the Docent's hands so they fit what it
holds?", he said "Yes, reshape them". The artist was briefed the same
day: the fingers and the palm now; the scale not applied, shown to him as
pictures at full size and at about 0.85 for his choice. The arms' reach
is not part of it.

## The Docent's hands, reshaped (bitportal-art ff11fec, 2026-11-30)

- **Shape:** the palm 6 cm thick (was 8), the fingers rooted nearer its
  face, the back of the hand sloping to the knuckles. The rest of the
  Docent untouched; triangles unchanged; `docent.glb` 974 KB.
- **Size: 0.85 of the concept's.** The owner, asked full size or 0.85:
  "you pick. I dont have a preference. Full size might be easier to map
  to a human driving the Docent body in VR". The orchestrator picked 0.85
  for that reason: at 0.85 the Docent's palm node is 0.070 m from the
  wrist, the same as the visitor's hand, where full size is 0.080 m (and
  about 1.4 times a person's hand). Full size is one build setting back
  (`DOCENT_HAND_SCALE`).
- **A hold for a gun:** the clip `hand-trigger-<side>`, on the Docent's
  hands and the visitor's (name given): the index along the frame, the
  other fingers round the grip, the thumb forward along the frame. No
  size fixed the thumb going into the grip; the pose did.
- **Measured at 0.85:** nothing of the hand goes into the blaster; the mug
  pinched by its handle, level within 1.1 degrees; under the box the
  fingers 2.0 mm off it.
- **Noted for later, the owner's words:** "a human driving the Docent
  body in VR". Not asked for as work yet.
- **Open:** the Docent's arms reach 0.5 m, so its left hand can't reach
  the blaster's fore-end and cups under the right.

## Fitted in the playground (D152, 2026-11-30)

The Docent's reshaped hands are in the playground: the palm node on the
grip, fingers posed by the clips, the blaster held in `trigger` with the
left hand cupped under, the mug pinched by its handle, a box in two flat
hands. The shape gained one word: **`closed`**, how far a grip's hand
closes (0 to 1; left out: wrap 0.6, pinch 1, flat 1, trigger 0.48). Not
done: the visitor's own hands in VR; the kit's mug model in the café; the
kit and NSWP-17.

## Which things need to say it (D153, 2026-11-30)

Not every thing. One that says nothing is guessed from its size, which is
right for boxes and crates; things with a handle above them, and guns,
are where the guess goes wrong. A gun that doesn't say is guessed from two
more optional words, `length` and `height`. So the words an item may say,
none required: `grip`, `carry`, `muzzle`, `trigger`, `closed`, `length`,
`height`.

## The kit's turn: a held thing in the Docent's palm (the owner, 2026-12-01)

With the Docent's headset work live in kit 0.104.0, the orchestrator asked
"What should the builder do next?", suggesting this; the owner: "Held item
in palm". Briefed to the NSWP builder the same day, in two pieces:

- **A, no change to what is said or signed:** on others' Docents the thing
  a visitor holds is drawn in the Docent's palm, taken by a grip worked out
  from what the item already says (its size, its `aim`), the hand closed
  round it; at a desk, where no hand is tracked, the arm carries it (`side`,
  or `aimed` for a thing with an `aim`); in a headset it is where the
  visitor's grip is. The visitor's own held thing, and the simple figure,
  stay as they are.
- **B, NSWP-17, plan first:** the tags `grip`, `carry` and `muzzle` as this
  entry names them, read by the kit where a thing gives them and worked out
  where it doesn't, the checker saying which things are guessing. How each
  is written in a tag is put to the orchestrator in the plan before any of
  it is built (rule 11).
- **The owner's step, not a session's:** the six starter items and the
  twelve hats say nothing of grips until they are signed again with the
  publisher key.
- **Piece A built and merged** (PR 761, 2026-12-01; not released): the
  blaster in two hands and aimed, the lantern hanging from the fist, by the
  guess; the mug, the book, the pinwheel and the seedling look wrong by the
  guess alone. It also mended a live fault since 0.104.0: a controller held
  level before the body put the Docent's palm 0.3 to 0.4 m off the grip.
- **Piece B's plan approved** the same day (`docs/plans/held-things.md`),
  with three notes: `shoulder` drawn as `side` until a body can; which hand
  holds stays an open question, no room word given; a bare hand's ray is a
  known limit. Being built in the plan's order.
- **Live in kit 0.105.0** (2026-12-01): piece A, and core writing and
  reading the three tags (PR 763). **Merged after it, not released:** held
  by a said grip, the checker's warnings, and the six starter items' new
  descriptions in `sites/items/items.json` (PR 765). Nothing is signed: the
  six on the relays say no grip until the owner signs them again
  (`nswp sign-item sites/items/items.json --key-file <publisher key>
  --out-dir sites/items`, then `publish` each), on his word.
- **The artist's newer visitor hands, into the kit** (the owner,
  2026-12-01). The kit's visitor hands were the first set (bitportal-art
  c30f660): a hand holding its controller, with no grip clips and no `palm`
  node. Asked "May the kit take the artist's newer visitor hands into its
  public repository?", he said: "Yes, ship them". The two files are
  `hand-left.glb` and `hand-right.glb` as at bitportal-art 195af75 (the same
  as on its main; 143 KB to 212 KB each), copied byte for byte by the
  builder with the kit's provenance note updated. With them a visitor's own
  held thing sits in their palm in a headset and their fingers close round
  it; aim stays on the ray.
- **Merged, not released** (2026-12-01): what a thing sends leaves from its
  muzzle, toward where the holder aims (PR 768).
- **Live in kit 0.106.0** (2026-12-01): held by a said grip, the muzzle,
  and a visitor's own held thing in their hand in a headset with the
  artist's newer hands (PRs 765, 768, 770). What is left is the owner's:
  signing the six starter items again so they say their grips.

