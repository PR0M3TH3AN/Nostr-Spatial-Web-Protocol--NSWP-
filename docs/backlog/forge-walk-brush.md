# The Forge: a weaker brush far away in walk mode

- **Asked:** 2026-12-23, by the owner: "When in walk mode and editing the world lets limit the brush stregth as the brush moves further
  from the user so they can't destroy an entire level with a stray stroke"
- **Who:** the Forge session.
- **State (2026-12-23):** the first step is built (pull request 2283), not live, not tried on a Quest.

## Today

Standing in the world, a press works at full strength wherever the pointer meets the ground, up to 60 m away, and a drag may run on over
all of that. A stroke's height and strength are set once, at the press, for all of its points.

## First step, no new world format

- Within arm's work, about 12 m, the brush is as strong as you set it. Beyond that it gets weaker with the distance: half at 24 m, a
  fifth at 60 m. The size stays the one you set. Dig has no strength of its own, so its ball gets smaller instead.
- A stroke doesn't run on to where the brush should be less than half as strong as it was at the press. It waits there and goes on once
  you point nearer again. So a stray movement towards the horizon stays near you.
- The brush shows it before the press.
- The whole view from above stays as it is: there you see all that you change.

## Later

- One stroke that itself fades with the distance needs a strength for each point. That is a new world format, so a Forge that reads it
  has to be live one release before one that writes it.
- Painting ground and plants from afar: the same limit, if it is missed.
