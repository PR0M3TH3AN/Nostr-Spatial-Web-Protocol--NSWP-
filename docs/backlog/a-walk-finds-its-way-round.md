# A walk finds its own way round what stands in the way

- **Asked:** 2026-12-04, written down by the orchestrator from BitPortal's
  finding, for the owner's choice on Cyberspace's search box
  (`cyberspace-search-box-and-hall-titles`: "walked around, or through").
- **Who:** the NSWP builder (the kit's walk, so every world and every
  engine has it); BitPortal (Cyberspace's search box is the first place it
  would be seen).
- **State:** written down. Not briefed: it waits behind `close-the-loop`.

## What was found

BitPortal tried the search box both ways (BitPortal 348,
`LECTERN_WALKED_AROUND`), walking a visitor straight at it from where they
arrive, three presses of 4 m each:

- **Through (as built):** the walk passes through the box.
- **Around:** the walk stops at the box's edge, three times. Presses ahead
  go nowhere, and the visitor steps sideways by hand to pass.

The kit's walk goes straight towards where it was pressed and stops at the
first place nobody may stand. It doesn't plan a way round.

## Wanted

- A press on the floor beyond something that can't be stood in walks the
  visitor round it, by the shortest way that can be stood on, in every
  world: a box, a bench, a pit's fence, a pillar.
- Where there is no way, the walk goes as far as it can and says nothing
  false: no step that ends inside a wall.
- The same in a headset's step and on touch.
- It costs nothing while nothing is in the way, and little where the place
  is full of things (`agents-at-scale`: big worlds full of people).

## Until then

Cyberspace's search box stays walked through.

## 2026-12-24: it blocks the first door

On a phone, a tapped walk in Cyberspace stops at an edge nobody sees, and
every further tap halts at once (see [the audit](user-experience-audit.md)).
Sliding along an edge is briefed by itself, ahead of the way round.

Built (`packages/sdk/src/stroll.ts`): a tapped walk slides along an edge,
and where that brings it no nearer it looks once for a way round of at most
8 m along the edge, to either side. A headset's step slides too, with no
way round. Left for later: the shortest way through a place full of things,
and a way longer than that.

## A tap on a door, on a phone (BitPortal, 2026-12-25)

BitPortal has these three in Cyberspace (its `src/walk/round-corners.ts`, with tests) and offers them. Every world with
doors wants them, so they belong in `createStroll`, as one change after the walk along an edge is out:

1. A tap on a door out of reach walks the whole way to it. A tap on the floor still goes 6 m at most.
2. Another door tapped on the way takes the first one's place, at the pace they had. Floor taps go on adding.
3. A second tap at the same spot of the screen, within a second, still means that door: the view turns as they walk, so
   it would meet the floor beside it, or another door.

To try there first: Cyberspace with the kit's own way round and without BitPortal's corners. A door is about 12 m from the
arrival, and the kit looks 8 m along an edge at most.
