# The Forge: what wide doors still lack

- **Asked:** 2026-12-24, by the Forge session. Found while a room's entrance got a size of its own (up to 6 m wide), after the first
  agent that built for us failed at "Make the door wider, please."
- **Who:** the Forge session.
- **State (2026-12-24):** asked. Neither is new: both hold for today's doors, too. A wide door only makes them easier to notice.
- **Related:** [forge-building-designer](forge-building-designer.md), [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md).

## 1. Far away, a room with a roof has no openings

More than about 80 m away, a rectangular room with a roof is drawn as one closed box, which saves work. Its doors and windows are gone until
one comes back to about 68 m. With a door of 1.5 m hardly anybody sees that. An opening 6 m wide, such as a hangar's or a garage's, closes
and opens before one's eyes.

**Wanted:** a large opening can still be seen from far away, for instance as a dark area on the box. It must not cost another draw call, and
it is to be looked at on a Quest 3S. Walking and collisions are right already: they always use the real walls.

## 2. The ground under the stairs is checked only along their middle

"Reach entrance" in the Forge measures the ground in one line, straight out from the middle of the door. The stairs are 30 cm wider than the
door, so up to 6.3 m. On ground that falls or rises to the side, the outer ends of the steps can hang in the air or lie under the earth, and
the Forge says nothing.

**Wanted:** the check looks at both ends of the steps as well, and says "Level the approach first." where they don't meet the ground. A world
that is already saved still opens as it is.
