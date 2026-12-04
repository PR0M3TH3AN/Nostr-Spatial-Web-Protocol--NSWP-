# The dart blaster's grip needs a better mesh

- **Asked:** 2026-12-03, by the owner, with two pictures (the dart blaster
  in hand in The Gallery and in Cyberspace): "maybe its just the location
  on the screen and the issue with the guns grip mesh. It needs better 3d
  mesh for grip. Consistency is a big priority for me."
- **Who:** the 3D artist (the mesh); the NSWP builder (the item's model
  file, its grips and the generator, `scripts/blaster-model.mjs` and
  `scripts/make-items.mjs`); the orchestrator (signing the item's note
  again as the official key, and publishing it).
- **Approved by the owner, 2026-12-04:** "yes dart blaster looks good" (the 3D artist's new grip, bitportal-art
  branch `dart-blaster-grip`). With the NSWP builder: the model made by the artist's script into `sites/items/`,
  its description made again unsigned, as one PR; then one new note signed and published by the orchestrator with
  the official key, once the release carrying the file is live.
- **State:** live 2026-12-04, in kit 0.126.0 on all ten sites. The artist's `blaster-model.mjs` (bitportal-art PR 6,
  merged) taken whole; the model it makes, `330892dd…`, in `sites/items/models/` and served from
  `grove.bitblocks.network/items/`; only the note's `model` line changed. One new note signed by the orchestrator with
  the official key (same coordinate, id `6aabc38d…`) and published: nos.lol, relay.primal.net and relay.snort.social
  took it; nostr.mom refused the connection three times (it answers this machine 429, too many requests) and is still to be sent. The orchestrator's read-only look at the
  live Gallery as a fresh guest: the offered tile, the once-only ask before its script runs, a second press, then in
  hand with the new grip and the count over the sight; the page fetched `330892dd….glb` with 200.
- **Not seen:** in a real headset or on a real phone (the owner's checks 21 and 35).

## What the pictures show

In The Gallery the whole grip is in view: a flat slanted slab with a thin
spike at its foot, plainly a stand-in for a grip. In Cyberspace the grip
is below the edge of the view, so the same model looks like a different,
better gun. The model is the same in both (`one-dart-gun-everywhere`).

## Wanted

- **A grip that reads as a grip** from the visitor's own view and from
  across a room: a rounded handle a hand closes round, a trigger and its
  guard, no stray spike or flat slab, and no open or inside-out faces
  seen from any side.
- **The whole blaster looked over while it is open,** grip first: anything
  else that only looked right because it was out of view.
- **Everything that reads it keeps working:** its size, its tint slots by
  name, its sight (`aim`), its muzzle, and both grips' points and how a
  hand closes on them (`how-things-are-held`). Where the new grip moves a
  point, the item's note says the new one.
- **Pictures to the owner** before it is signed: in the visitor's own
  view, in a Docent's hand, and lying on a table, old beside new.
- **Then one new signed note,** published to every relay the kit asks, so
  every world draws the new one from the same place.

## It must not

Change how it fires, its size in the hand by more than the grip needs, or
be swapped in one world before the others: it changes in the note, once.
