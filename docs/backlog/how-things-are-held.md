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
- **State:** **tried in the playground** (D150, 2026-11-30, on the owner's
  "Yes, try it"): the dart blaster, the mug and a box are held by their
  grips, with pictures sent to the owner. Not in the kit. **The 3D artist
  was asked for the hands the same day** (the owner, asked "Ask the 3D
  artist for those hand changes now?": "Yes, ask the artist"): a palm
  point on each hand, a trigger finger that bends alone, an opposing
  thumb, and the clips `hand-wrap`, `hand-pinch`, `hand-flat`,
  `hand-relaxed` and `hand-point`, on the Docent's hands and the
  visitor's alike. In work.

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
