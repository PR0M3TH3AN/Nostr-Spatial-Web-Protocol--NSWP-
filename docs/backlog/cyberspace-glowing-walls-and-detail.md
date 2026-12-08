# Cyberspace: glowing walls, and a pass of subtle detail

- **Asked:** 2026-12-05, by the owner, word for word: "can we have the boundary walls of the cyberspace world have a
  glowing transparent blue gradient go from the floor up to fade out into nothing with some like animated digital
  traces. Shodan style. And lets take a pass at the entire level adding more subtle detail while keeping its current
  astetic."
- **Who:** BitPortal (Cyberspace is its own scene). If the glowing wall is a piece any world could use, it comes to the
  kit afterwards, as the doors did.
- **State (2026-12-08):** live in Cyberspace (BitPortal 391, 2026-12-05), and the kit's own `createGlowWalls` is live
  in kit 0.139.0 (NSWP 1272) and in the template (its PR 235). BitPortal moving Cyberspace onto the kit's walls is
  next; not done.
  Earlier state: live in Cyberspace (BitPortal 391, 2026-12-05). Seeing it, the owner said, word for word: "Keep the tint"
  (a wall seen at an angle tints the far doors, never covers them). The kit's own `createGlowWalls` is built
  (2026-12-07, below), and in the template (its PR 235): BitPortal takes it from the kit next and drops its own.

## What it is, from the visitor's side

1. **The walls.** Where Cyberspace ends, a wall of light: transparent blue, brightest at the floor and fading upward into
   nothing, with thin digital traces running along it, animated. "Shodan style" is the owner's word for the feel:
   cold, electric, a machine's space. A reference for the mood only; nothing copied from any game.
2. **A pass over the whole level.** More subtle detail everywhere, keeping its look as it is now (dark, neon lines,
   the blue grid floor, the arches).

## It must

- Keep the current look; add, don't replace.
- Run at a desk, on an upright phone and in a headset, with its frame cost measured against today on a phone-sized
  view, as the water doors' was.
- Under reduced motion, stand still (the traces stop; the glow stays).
- Never sit in front of a door, the search panel or a person, and never be mistaken for something to press.

## In the kit, for every world (asked of the builder, 2026-12-05)

`createGlowWalls`, from BitPortal's `src/walk/cyberspace-walls.ts` (452ff27): wall segments or runs (a length may be a
function, read a few times a second); a door hall's `walls: true` standing its own behind its doors and following its
end arch; the look as built (floor line fading up, traces in lanes, faint level lines, distance fade; colour, height and
density as options); traces still under reduced motion, the glow kept; light only (never pointed at, pressed or stood
on); its frame cost measured; its docs saying a wall seen at an angle tints what is beyond, never covers it. In the
builder's queue after the template's sitting catch-up. BitPortal then takes it from the kit and drops its own.

**Built** (2026-12-07): SDK `glow-walls.ts`, `createGlowWalls({ segments, runs, color, height, density, fade, motes,
moteColor, motion })` from `nswp-sdk/home`, the look as BitPortal built it. A run's length may be a function (read five
times a second), and a run may be closed. A door hall's `walls: true` (or `{ color, height, density, motes }`) stands
its own, `HALL_WALL_X` out, from its origin to `HALL_WALLS_PAST_END` past its end arch, following it; `info().walls`.
Our worlds' page: `kit.glowWalls(options)`. Light only (nothing a ray finds, drawn added); still under reduced motion,
the glow kept. Cyberspace's crossing pool is not part of it (a world's own detail). docs/controls-kit.md, "Glowing
walls". trials/glow-walls.mjs measures a hall with and without them on a phone-sized view. In the template since
its PR 235 (2026-12-07): `ctx.glowWalls(options)`, kept in time by its plumbing, and a hall's `walls: true` with the
kit it vendors. Still to come: BitPortal takes the kit's walls and drops its own.
