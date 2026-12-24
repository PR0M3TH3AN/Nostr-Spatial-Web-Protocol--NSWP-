# Forge: smoothing inside a cave touches only the cave

- **Reported:** 2026-12-24, by the owner: "smoothing out terrain inside of a cave does strange things to the surface
  above. It should only smooth the terrain inside the cave it's touching and not try to like collapse the cave by
  smoothing the upper and lower areas."
- **Who:** the Forge session.
- **State (2026-12-24):** the cause is known and repeated in a test world. Nothing is built.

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

## Done looks like

- Smoothing a cave's floor, wall or ceiling changes only the surface that is touched. The other side of the cave and the
  hill above stay as they were, to the millimetre.
- It works on a thin roof, and in VR as at a desk.
- Smoothing open ground is unchanged, and every world saved before looks exactly as it did: a stroke is replayed each time
  a world opens, so the old rule stays for old strokes.
- The table above is a test.
