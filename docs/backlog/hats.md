# Hats: head toppings for the Docent, as items a player makes, changes and collects

- **Asked:** 2026-11-30, by the owner, to the orchestrator: "instead of
  the antenna on the docent head, can we try something else? Like
  customization head toppings? Like a fin, or tv style antenna with two
  wires. Or something else. Devil horns or halo. Any others you can think
  of."
- **Who:** the 3D artist first (a set to look at); then NSWP-05 and the
  kit by names given; BitPortal's "Your look".
- **State (2026-12-08):** live: the twelve hats signed and published with the official key (2026-12-03, NSWP 957),
  worn by the kit (the Bag's Wear, NSWP 715; "Your look"'s Hat row, NSWP 944 and 945), and offered in BitPortal's
  "Your look" (BitPortal 328, 2026-12-03).
  Earlier state: the six accessories and the twelve hats are **built** by the
  artist (bitportal-art 552b432). The twelve are our own items, ready to
  sign (`sites/items/hats.json`). The kit wears them (the Bag's Wear, the
  room word `wear:`), and "Your look" has a Hat row for the hats in a
  bag, which also offers our twelve to everyone: one press wears one and
  puts it in the bag (2026-12-03, slice 6 and its follow-up; the
  orchestrator's answer, since the owner wants the Bag tab to show only
  the dart blaster). Waiting: the owner's signing and publishing at a
  release, then BitPortal handing the twelve's coordinates to the row.

## What is already there

A look already has a part for this: `accessory`, one of `none`,
`antenna`, `halo`, `hat`, `crest`, `fins` (NSWP-05), chosen in "Your
look" and drawn on today's figure. So a topping is the look's accessory,
drawn on the Docent's head; the list grows, and nothing new is sent.

## The set to try (names proposed by the orchestrator; the owner picks)

The six there are, on the Docent: `none`, `antenna` (as it is now),
`halo`, `hat`, `crest`, `fins`.

New, from his words: `horns` (devil horns), `aerial` (a TV aerial, two
wires in a V), and `bubbles` ("maybe some bubbles from a hose. Like its
an underwater dive suit?": a diver's air hose with a few bubbles rising,
still under reduced motion), and `party` ("lets do a party hat option
as well": a cone hat with a pom, beside the plain `hat`). And of the one
it has: "we can make the old
antenna one of the options", so `antenna` stays in the list.

New, the orchestrator's: `propeller` (a beanie's, turning slowly),
`sprout` (two small leaves), `crown`, `ears` (pointed, a cat's), `spring`
(a coil with a ball that bobs as they walk), `bulb` (a lamp that glows in
their glow colour), `dish` (a small satellite dish), `flame` (a pilot
light in the glow colour).

## Must

- One socket on the head, the same for all; a topping never covers the
  eye's screen or the mark's plate above the head.
- Small: a few hundred triangles each at most, in the look's own
  colours, glowing parts in the glow colour; nothing that needs a texture
  of its own.
- A part that moves (the propeller, the spring) is still under reduced
  motion.
- **The generated look must not change for anyone who has one:** NSWP-05
  picks a generated accessory by its place in the list, so new ones are
  added at the end and a generated look still picks among the first six.
- An agent's Docent keeps the antenna unless its maker chooses another.

## Hats are items (the owner, 2026-11-30)

The owner: "can we make these "hats" and have them be something that
users can, make, change and collect?", and, of how: "like an item".

So a hat is an item (NSWP-17), as a dart blaster is, worn on the head:

- **What it is:** an item whose `behavior` is `wearable` and which `fits`
  the `head`: both words are in NSWP-17 already, though the kit draws
  only what is held in a hand today. Its model is the item's own file,
  fetched by its hash under the item rules; its `tint` lets the wearer
  choose its colours.
- **Collect:** hats are carried in the Bag (kind 37308), the same in
  every world. The set the artist makes is ours, given to everyone to
  start with as the starter items are. Hats bought, given, won or scarce
  are the items' own open entries (`items-given-and-won`, `items-scarce`).
- **Change:** one hat worn at a time, chosen from the Bag ("Wear"); its
  tints; taking it off.
- **Make:** anyone can publish a hat today as any item is published (a
  small model within the limits, and a signed note). An in-world hat
  maker (parts and colours put together into an item) is a later ask of
  its own; not designed.
- **The look's `accessory` stays as it is,** six choices, for whoever
  wears no hat and for generated looks: its list does not grow. A hat
  worn takes the accessory's place on the head.

## For the build

- **The kit:** draw a worn head item at the Docent's head socket, for
  others and in the mirror; "Wear" and "Take off" in the Bag; what is
  worn said in a room as what is held is (a room word, to be given); far
  Docents draw no hat (`agents-at-scale`). After the Docent's first
  slices (`docent-as-the-player`).
- **NSWP-17:** limits for something worn by many at once, well under an
  item's general ones (2 MB, 20,000 triangles); proposed a few hundred
  triangles and under 100 KB for a hat.
- **The artist:** the six accessories built into the Docent's file; every
  other topping as an item's own small file on the same socket.
- **Our own hats are published with the project's publisher key,** which
  is the owner's step and word, as for every item of ours.
- **A world's items rule applies:** a world that draws no items draws no
  hats.

## Picked (the owner, 2026-11-30)

From the artist's first sheet of 18 (bitportal-art `head-toppings`; the
socket is the node `headTop`, name given). Offered the orchestrator's
list or his own choosing, the owner said: "Build your picks".

- **Built into the Docent, the look's six:** `none`, `antenna`, `halo`,
  `hat`, `crest` (reworked to read from the front; it can't be dropped,
  a generated look picks among the six), `fins`.
- **Hats, each an item's own file:** `horns`, `aerial`, `bubbles`,
  `party`, `propeller`, `sprout`, `crown`, `ears`, `bulb`, `dish`,
  `flame`, `unihorn` (the artist's). Twelve.
- **Dropped:** `spring` (the heaviest, busy on a walking body) and
  `beacon` (too like `bulb`).

The artist builds the final meshes; `bubbles` and `party` were asked
after the first sheet and are on the sheet of finished ones.

## Built (bitportal-art 552b432, 2026-11-30; names given)

- **The socket:** the node `headTop`, a child of `head`, -Z forward and
  +Y up. A hat's origin, the middle of its base, sits on it with no
  offset; everything stays within 0.22 m of it, under the name plate.
- **The six, in the Docent's file:** nodes `accessory-antenna`,
  `accessory-halo`, `accessory-hat`, `accessory-crest` (reworked: a comb
  that reads from the front) and `accessory-fins`; `none` shows no node.
  Painted by the body's own paint. `docent.glb` is 1.08 MB.
- **The twelve hats, a file each** (`assets/robot/docent/hats/`): `horns`
  570 triangles, `aerial` 374, `bubbles` 552, `party` 312, `propeller`
  450, `sprout` 328, `crown` 430, `ears` 48, `bulb` 224, `dish` 300,
  `flame` 272, `unihorn` 350; 5 to 24 KB each, 145 KB in all. Each is
  self-contained with no texture; its recolourable parts are materials
  named `tint:<part>` (the party hat's cone, stripes and pom), and the
  parts that glow are listed in the file. The propeller and the bubbles
  move by a clip named `idle`; the bubbles fade by shrinking.
- **Not yet:** publishing them as items (the owner's step with the
  project's publisher key).

## Built in the kit (2026-11-30)

A worn hat drawn on the Docent's `headTop` in place of the look's
accessory, its tints and its `idle` clip; none on a far Docent; the Bag's
"Wear" and "Take off" in one press; the room word `wear:` and the setting
`wearing` through a door; a hat's limits (`HAT_BUDGET`: 100 KB, 800
triangles, 8 parts, 4 materials, no picture, skeleton, morphs or script).
NSWP-17, "Worn things".

## 2026-12-01: wanted by the kit's plugin on Tessera

Part of "skinning users" in `kit-plugin-on-tessera`: the plugin can teach
hats once they are items in the kit and the twelve are published (the
owner's step, with the publisher key).

## 2026-12-02: the owner's answer

Asked with the orchestrator's recommendation and its reasons beside it, the
owner, 2026-12-02: "I agree to all. Yes".

**Order of the owner's own signing steps:** the six starter items again
first (the live ones still carry descriptions without grips, and the
blaster without its rounds and newer script), then the twelve hats.
Both are his, with the publisher key.
