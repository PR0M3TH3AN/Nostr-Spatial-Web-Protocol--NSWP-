# Cyberspace: glowing walls, and a pass of subtle detail

- **Asked:** 2026-12-05, by the owner, word for word: "can we have the boundary walls of the cyberspace world have a
  glowing transparent blue gradient go from the floor up to fade out into nothing with some like animated digital
  traces. Shodan style. And lets take a pass at the entire level adding more subtle detail while keeping its current
  astetic."
- **Who:** BitPortal (Cyberspace is its own scene). If the glowing wall is a piece any world could use, it comes to the
  kit afterwards, as the doors did.
- **State:** live in Cyberspace (BitPortal 391, 2026-12-05). Seeing it, the owner said, word for word: "Keep the tint"
  (a wall seen at an angle tints the far doors, never covers them). Next: the kit's own `createGlowWalls`, below.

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
