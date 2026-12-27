# Forge: smoothing inside a cave touches only the cave

See the [new surface brush](forge-smooth-the-skin.md) for the follow-up implementation and remaining checks. The measurements below describe the original problem.

- **Reported:** 2026-12-24, by the owner: "smoothing out terrain inside of a cave does strange things to the surface
  above. It should only smooth the terrain inside the cave it's touching and not try to like collapse the cave by
  smoothing the upper and lower areas."
- **Who:** the Forge session.
- **State (2026-12-24):** the floor of a cave is built, with the table below as its test: only the floor changes, roof and
  hill stay as they were. A hill smoothed from above leaves the cave below it alone (`overCave` in
  `sites/forge/src/voxel/hollow.ts`): where a cave lies within the brush's reach the stroke is a ball that ends above its
  ceiling, also when it only comes there on the way. On walls and ceilings Smooth changes nothing for now and says so. Still
  open: walls and ceilings, and Level with less than its brush of ground over a cave.

## Why it happens

Smooth is made for open ground (`sites/forge/src/voxel/`):

1. **It aims at the wrong ground.** `smoothTarget` asks for the ground's height with `top`, which is the highest surface at
   that place. Inside a cave that is the hill above.
2. **It reaches too far up and down.** A smooth stroke works on an upright column, at least 4 m above and below the point
   (`smoothReach`, 7.5 m for the usual 2.5 m brush). Everything in the inner half is pulled towards "ground below, air
   above" one height.
3. **A ceiling is upside down.** There the ground is above and the air below, so the same rule fills the cave and opens the
   hill.

Repeated with a 4 m high tunnel through a 14 m hill, one touch with a 2.5 m brush at the strongest setting:

| Ground above the tunnel | Smoothing the floor | Smoothing the ceiling |
|---:|---|---|
| 2 m | the whole roof is gone | the tunnel is filled |
| 4 m | the ceiling goes up 1 m | the ceiling comes down 1.2 m, the hill above loses 0.1 m |
| 6 m | the ceiling goes up 1 m | the tunnel is filled, the hill above loses 2.1 m |

## The other direction: the hill over a cave

The same reach works downwards. One touch on top of the hill, over the same 4 m tunnel, brush 2.5 m, as it was before:

| Ground above the tunnel | Smooth, strength 3 | Level |
|---:|---|---|
| 2 m | the tunnel is filled | the ceiling comes down 0.2 m |
| 4 m | the ceiling comes down 1.2 m | nothing |
| 6 m | the ceiling comes down 0.4 m | nothing |

Level reaches only as far as its brush. On a cave's floor it did no harm here; on the ceiling it leaves a slab hanging in the
cave.

What counts as a cave from above: a hollow that goes on for two metres from the open sky, or has none near it. A lip or a
niche on a rough hillside doesn't, or the hill would be smoothed with tiny brushes only. Where less than about a metre of
ground lies over a cave, Smooth changes nothing and says so. Only strokes of the ball brush can leave a hollow, so a world
without them asks nothing more than before.

## Walls and ceilings (2026-12-24)

A smooth stroke of the ball brush may say for each of its points which way the surface faces there, from the ground into the
air (`along`, format 24). The ball then smooths along that way instead of upwards, and only within its radius. Straight up is
the floor's ball of before; strokes without it are read as they always were.

1. **Reading it** (built): `smoothAlong` in `sites/forge/src/voxel/field.ts`. Kept, drawn and undone like any stroke. No tool
   makes one yet, so that an older page isn't given a world it can't open.
2. **Making it**, at least one release later: the way the surface faces comes from the field around the point, a thin layer
   of ground behind it and the other side of the cave both limit the ball, and a stroke may go round from a wall to the
   ceiling.

## Done looks like

- Smoothing a cave's floor, wall or ceiling changes only the surface that is touched. The other side of the cave and the
  hill above stay as they were, to the millimetre.
- It works on a thin roof, and in VR as at a desk.
- Smoothing open ground is unchanged, and every world saved before looks exactly as it did: a stroke is replayed each time
  a world opens, so the old rule stays for old strokes.
- The table above is a test.
