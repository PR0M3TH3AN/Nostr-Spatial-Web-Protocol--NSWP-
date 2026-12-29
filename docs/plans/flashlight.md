# A flashlight on a held thing, with real moving shadows

What counts is the look: hard shadows of everything in the cone, sliding over the walls as the hand turns. Which held
thing has a lamp, and whether it is on, comes from the kit (`packages/sdk/src/held-lamp.ts`).

## The Forge

**How its light gets to every material.** As one of three's own spotlights. Three writes its place, direction and
color for each eye and gives every lit material (walls, ground, plants, characters, items, hands) a program with one
spotlight more. So nothing is added to any material by hand, and a program without the flashlight has no line of it.
Three's spotlight code is not run for it: a mark on the light (`decay` below 0) sends it to ours.

**How the depth gets in without a new picture.** As proposed: a tile beside the sun's own depth picture, read by the
sun's own comparing sampler. Three's shadow pass can draw several views into one picture, so the flashlight is the
sun's second view: it takes along what casts, cut-out leaves, bones and instances as they are. The sun's part is not
drawn again: the pass is cut to the tile (scissor), and the sun keeps its cached picture. Where the sun throws no shadow
(at night, on a headset) the flashlight has the sampler to itself.

A wall at night has sixteen pictures already, without the sun's. One goes out of the lit program: the mirror picture of
the room somebody just left, which is only read for the moment in which one room's reflection takes over from another's.
With the light on, the new one comes up without the old one under it.

- The tile's place comes from the picture's size (`textureSize`), its axes from the lamp's direction. No uniform is
  added but the seven rows of a three spotlight, no uniform array of our own.
- 512 points on a headset (4 reads), 1024 on a computer (9 reads). One drawing for both eyes.

**The beam** in fog, rain and dust is worked out in the pixel of whatever stands behind it: how much of the cone lies
between the eye and that surface, with a few looks into the same tile, so that things throw shafts of shade in the air.
No shell, nothing laid over the picture, nothing read from the finished picture.

**Off** it costs nothing: the light is not in the scene, so the programs are the ones from before, and the sun has its
old picture back.

**The first press.** As soon as somebody takes a thing with a lamp, the second set of programs is made beside the one in
use, one in a picture, and the drawing of depths is made ready as well. Pressed earlier, the lens glows and the light
follows when it is ready.

**Other people's:** the nearest two, without shadows, as two more spotlights (a set of programs of its own, made only
when somebody else here has a lamp). Their reach ends behind the wall they point at.

**What isn't lit by three's lights** reads one set of numbers for this visitor's own lamp, with one question a pixel or
corner while it is off: the sky (the beam before it), water (glint, foam, beam), falling rain and snow, and the puddles,
where the round light on the wall ahead glows like any other lamp.

**Shared files touched:** `light-lod.ts` (one import), `forge.ts` (the calls once a picture), `atmosphere.ts`, `water.ts`,
`weather.ts`, `wet-floor.ts` (as above), `glazing.ts` (a wheel's own look at the first spotlight), `room-capture.ts` (the
picture that goes out), `main.ts` and `preview-main.ts` (the kit makes no light here). All else is in `flashlight.ts` and
`flashlight-shader.ts`.

## Kit worlds

The same light as a plain three spotlight with three's own shadow, and a small picture for the lens (bright middle, faint
ring, soft edge). Made ready when somebody takes a thing with a lamp, by the same rule: the programs first, then the light.

## Limits it is held to

224 fragment vectors, 256 vertex vectors, 16 pictures (`trials/forge-headset-limits.mjs`), at most 1.5 ms of graphics on a
Quest 3S while on. A computer can only give the share of a picture's time, measured on and off in one page.
