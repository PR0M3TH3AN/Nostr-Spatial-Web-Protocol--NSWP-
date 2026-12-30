# Light finished ahead of time: the guard bunker

> 29 December 2026: which light a room gets no longer hangs on the page's address. `roomWay` in `room-light.ts` reads it off the material when its
> shader is made: a room with a finished light file has that one, every other room the live lamps with their shadows and the bounced light of
> [the probes](plans/forge-lighting-probes.md). The tour stop itself reads `light=old` and `extras=off` (`quest-stops.ts`), for trials.

28 December 2026. Branch `claude/project-thread-cfyxal`. Nothing here is merged or released, and it is open in one tour stop only: `?tour=guard`. The
light that was there before is still at `?tour=guard&light=old`, to compare with.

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
| The result, committed | `sites/forge/places/guard-built.light`, `guard-evening.light` |

- **Walls, floors, trim:** 2 cm a sample in the entrance, the guard room and the corridor, 4 cm further in. One read for a pixel.
- **Furniture at rest:** a block of 2 cm samples round each piece. One read.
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

- **Opening a door lets no light through.** Doors are worked out as they stand when one arrives (the outer door is ajar). A door that moves is lit, but the light on the walls stays.
- **The ceiling, posters and vents** take the light of the air before them: right in brightness, without small shadows.
- **A lamp that is moved, switched or recoloured** needs the light worked out again. There is no way yet to do that in the editor. The plan: while one builds, the live lamps as now; when one
  publishes, the light is worked out in the background and goes out with the world.
- **Only the main lamp of a room** can flicker, and only it gives a shine on metal. In other rooms its spill stays steady.
- **The ground outside** gets nothing from the lamp by the door.
- **Larger worlds:** one file for a place of up to 16 rooms. A town needs one for each building, loaded as one comes near.
- Not on: every other world and tour stop.
