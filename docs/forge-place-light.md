# Light finished ahead of time

> 29 December 2026: which light a room gets no longer hangs on the page's address. `roomWay` in `room-light.ts` reads it off the material when its
> shader is made: a room with a finished light file has that one, every other room the live lamps with their shadows and the bounced light of
> [the probes](plans/forge-lighting-probes.md). The tour stop itself reads `light=old` and `extras=off` (`quest-stops.ts`), for trials.

It began in the guard quarters (28 December 2026) and is [the Forge's standard](forge-standard.md) for every world of ours with a room. At any stop
`light=old` shows the live lamps instead, to compare with.

## A new or a changed world of ours

    node --import tsx sites/forge/bake-place.ts --missing

It goes through the tour's own list of worlds (`place-levels.ts`), and works out only the rooms whose walls, lamps or furniture have changed. The build stops where a
file is missing or no longer fits, and `test/place-levels.test.ts` is red. A world may be without only by name and with a reason, in `withoutLight`. After a change to the way
light is worked out itself, name the worlds to make again: the keys can't know of that.

- **A room is its own part of the file**, with a key of what its light is made of: its walls and furniture, every lamp that gets into it, straight or by one turn at a door, and
  whatever stands in between (`place-keys.ts`). A moved lamp costs its own room and those it shines into. `gather` puts the rooms' parts together for the graphics chip, and
  `PlaceLight.leave(room)` gives one room back to the live lamps.
- **Every floor** of a building is a room, and so is **the air around it**: there the picture holds the lamps' light alone, so that a lamp by a door lights the wall it hangs on. Sun, sky and
  bounced light are the world's own out there. Rooms with free outlines take their light from finer air (12.5 cm), for the sheets are for straight walls.
- **Lamps go on shining on what isn't in the picture**: the ground, leaves and water outside, and a room that was left out. They carry `pictured` in place of their fall-off, and
  only what the picture lights skips them. The guard quarters alone have none left in the shaders.
- **Doors** are shut in the file, gates and sliding ones alike (`shutLeaves` in `place-job.ts`). How a door stands on the page never makes a file unfit.
- **Outer walls have the live sun, sky and bounced light.** `fgPlaceIn` says of every point: in a room, under the open sky (-1), or indoors without a picture (-2). `shade.ts` knows what is
  indoors only from a map seen from above, a meter or so to a sample, which spills over the walls. For a point under the open sky that map no longer counts. If somebody builds
  another roof, "under the open sky" isn't certain any more, and the map counts again.
- **A wall that goes on past its room takes each side's own light.** The room is found once for a whole face, by its middle. A wall of one house that runs on into the open from
  inside the next, or a door's leaf that stands back in its wall, belongs to two. The corners then send both rooms in the two whole numbers they send anyway (`fgPlacePast`), and each
  pixel asks the first room's box (`fgPlaceHere`, before any other chunk). No uniform, varying or picture more; every other face skips it with one comparison.
- **Beams along a stairway** are boxes that lie level in the list the live light uses. `leaning` in `place-job.ts` takes them out and has them block light as they really lean.
- **A file that takes longer than 8 s** still comes in: somebody enters with the live lamps, the walls' programs are made in the background, the lamps go down and the finished light comes up
  (`arrive`, `come` and `risen` in `place-light.ts`).
- **A lamp's strength is judged in finished light, beside the guard room.** There every lamp counts and the walls throw light back, so a lamp that was right as one of four is
  too strong. The strengths are in each world's own drawing.

## Why

The owner walked the bunker on his laptop and saw shadows that moved and were cut off, lamps that came on and went out as he passed under them, and a slow,
uneven picture. Three causes, all in how the live light works:

- **Four lamps at a time.** The bunker has 24 lamps and the shaders take four. The page picks the four nearest and fades one out to bring the next one in.
- **The old box shadows** stood in for as long as the new ones were baked on his laptop, 77 seconds.
- **Everything at once:** four live lamps, bounced light and the bake, all while he walked.

## What it does now

Every lamp that hangs still, the sun through the window and what the walls throw back are worked out once, on the machine that builds the tour. The page loads
the result before its first frame. No lamp is left for the shaders, no shadow is drawn or fetched later, and nothing takes the visitor's place into account, so
nothing about a fixed lamp can fade, jump or be cut off.

| Part | File |
| --- | --- |
| Works the light out: rays to every lamp from every wall and piece of furniture, by their real shapes | `sites/forge/src/place-bake.ts` |
| What to work it out from, read off the place: building, furniture, doors, lamps, sun, sky | `place-job.ts`, `place-moods.ts` |
| Puts it in one file and reads it back | `place-file.ts`, `place-load.ts` |
| Draws with it | `place-light.ts`, through the hooks that `shade.ts` already had |
| The command, and the scene without a screen | `sites/forge/bake-place.ts`, `bake-place-scene.ts` |
| Which worlds, and whether their light fits | `place-levels.ts`, `src/place-keys.ts` |
| Puts it into any other world as it opens | `src/place-open.ts` |
| The result, committed, with its size and time in `index.json` | `sites/forge/places/` |

- **Walls, floors, trim:** 2 cm a sample in the entrance, the guard room and the corridor, 4 cm further in. One read for a pixel.
- **Furniture at rest:** a block of 2 cm samples round each piece. One read. Every point of its surface, a centimeter apart, gives its light to the samples around it, and what lies inside a
  neighbor or a wall gives none. It is not counted as dark. **A small piece** (under 80 cm) has 3 cm samples from six sides, so that a thin thing isn't lit on one side by the light of the other.
- **What moves** (crates, doors, anything else): the air of the room, 25 cm a sample, from six sides. Crates and other loose things also cast a clean shadow from the room's main lamp, sharp
  where they stand and softer further off.
- **Flicker:** each sample keeps how much of its light is the room's main lamp. That part, direct and thrown back, can flicker at no cost.
- **A mood** (as built, evening) is a second file. Changing it is one step between two frames.
- **Relief:** grooves and planks still turn the light a little, by the main lamp's direction.

The one sharp live shadow near the visitor (`room-near.ts`) is off here. It had to pass from lamp to lamp as one walks, which shows. The 2 cm picture already has the lamps' true soft edges.

## In numbers

| | |
| --- | --- |
| To load | 3.0 MB for a mood |
| On the graphics chip | 36 MB for a mood (was 64 MB for three rooms), 72 MB once both have been shown |
| To work out, all 13 rooms, both moods | 57 s on a four-core cloud machine |
| Lamps in the shaders | 0 (was 4, and a spotlight) |

## The walking test

`trials/forge-place-page.mjs` walks a fixed route of 156 steps through three rooms and back, and looks at the same places on walls, floors and furniture again and again.
It fails if the light on any of them depends on where one stands. On software-drawn frames of the real shaders, 28 December 2026:

| | Places | Usual difference | Largest | Unsteady (over 5%) |
| --- | --- | --- | --- | --- |
| Finished light | 185 | 0.1% | 2.0% | 0 |
| Live lamps, as before | 185 | 21% | 133% | 153 |
| Finished light, with one lamp made to fade by distance on purpose | 185 | 0.1% | 105% | 20 |

What is left at 2% is a pixel that is a millimetre beside the last one, on a shadow's edge.

## On the laptop

    sh trials/forge-place-light.sh

Builds, measures for two or three minutes, and opens the room. Stopped halfway, it goes on after the last part it finished. It times the same view first and last, so that a
laptop that slows down shows. **No frame has been timed on a graphics chip yet, neither here nor on a Quest.** The aim is 16 ms at 2256 x 1504. The nearest measurement: 13.3 ms on that
laptop with lamps and bounced light left out of the shaders altogether (28 December, commit `593916123`); this adds one or two texture reads to that.

## Not done

- **Opening a door lets no light through.** Doors are shut in the file. A door that moves is lit, but the light on the walls stays. So the sun that fell in through an open front door is
  missing: in the cabin a patch of it lay on the side of the stairs while somebody stood by the door.
- **The ceiling, posters and vents** take the light of the air before them: right in brightness, without small shadows.
- **A lamp that is moved, switched or recoloured** needs the light worked out again. There is no way yet to do that in the editor. The plan: while one builds, the live lamps as now; when one
  publishes, the light is worked out in the background and goes out with the world.
- **Only the main lamp of a room** can flicker, and only it gives a shine on metal. In other rooms its spill stays steady.
- **The ground outside** gets nothing from the lamp by the door in the guard quarters. Elsewhere the live lamps light it, without the shadows of walls.
- **Larger worlds:** one file for a place of up to 16 rooms. A town needs one for each building, loaded as one comes near.
- **An hour that changes** (the stops for daylight and weather): the sun has to leave the file and shine live there.
- Still being made: the worlds in `withoutLight`.
